from datetime import datetime
from typing import Optional

from sqlalchemy.exc import IntegrityError

from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenException, ResourceConflictException, UnauthorizedException, ValidationException
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_password_hash,
    is_current_password_hash,
    verify_password,
)
from app.core.unified_logging import get_logger
from app.models.refresh_session import RefreshSession
from app.models.user import User
from app.schemas.user import UserCreate

logger = get_logger(__name__)


class AuthService:
    """认证服务"""

    @staticmethod
    def get_valid_refresh_session(
        db: Session, jti: Optional[str], user_id: int
    ) -> Optional[RefreshSession]:
        """取未吊销、未过期且属于该用户的有效刷新会话（行锁防并发轮换）。"""
        from datetime import datetime

        if not jti:
            return None
        return (
            db.query(RefreshSession)
            .filter(
                RefreshSession.jti == jti,
                RefreshSession.user_id == user_id,
                RefreshSession.revoked_at.is_(None),
                RefreshSession.expires_at > datetime.utcnow(),
            )
            .with_for_update()
            .first()
        )

    @staticmethod
    def revoke_refresh_session_by_jti(db: Session, jti: str) -> None:
        """按 jti 吊销刷新会话（登出用）；不存在或已吊销时静默返回。"""
        from datetime import datetime

        refresh_session = (
            db.query(RefreshSession).filter(RefreshSession.jti == jti).first()
        )
        if refresh_session is not None and refresh_session.revoked_at is None:
            refresh_session.revoked_at = datetime.utcnow()
            db.commit()

    @staticmethod
    def authenticate(
        db: Session, username: str, password: str, *, lock_for_login: bool = False
    ) -> Optional[User]:
        """Authenticate and upgrade legacy hashes only; login holds the user lock until issuing tokens."""
        query = db.query(User).filter(User.username == username)
        user = query.populate_existing().with_for_update().first() if lock_for_login else query.first()
        if not user:
            return None
        if is_current_password_hash(password, user.hashed_password):
            return user
        if not verify_password(password, user.hashed_password):
            return None
        user.hashed_password = get_password_hash(password)
        if not lock_for_login:
            db.commit()
        # Don't log the submitted identity or credentials.
        logger.info("已升级旧格式密码哈希")
        return user

    @staticmethod
    def revoke_all_sessions(db: Session, user_id: int) -> None:
        """Called in the same transaction as a credential change, while holding the user row lock."""
        db.query(RefreshSession).filter(
            RefreshSession.user_id == user_id, RefreshSession.revoked_at.is_(None)
        ).update({"revoked_at": datetime.utcnow()}, synchronize_session=False)

    @staticmethod
    def change_credentials(
        db: Session, user_id: int, session_jti: Optional[str], current_password: str,
        username: Optional[str], new_password: Optional[str],
    ) -> None:
        # Same lock order as login and refresh: User → RefreshSession.
        user = db.query(User).filter(User.id == user_id).populate_existing().with_for_update().first()
        if user is None or not user.is_active:
            raise UnauthorizedException("账号已失效")
        if AuthService.get_valid_refresh_session(db, session_jti, user_id) is None:
            raise UnauthorizedException("登录会话已失效")
        if not verify_password(current_password, user.hashed_password):
            raise ForbiddenException("当前密码错误")
        changing_name = username is not None and username != user.username
        if changing_name and db.query(User.id).filter(
            User.username == username, User.id != user.id
        ).first():
            raise ResourceConflictException("用户名已被使用")
        if new_password is not None and verify_password(new_password, user.hashed_password):
            raise ValidationException("新密码不能与当前密码相同")
        if not changing_name and new_password is None:
            raise ValidationException("没有需要修改的内容")
        if changing_name:
            user.username = username
        if new_password is not None:
            user.hashed_password = get_password_hash(new_password)
        try:
            AuthService.revoke_all_sessions(db, user.id)
            db.commit()
        except IntegrityError:
            db.rollback()
            raise ResourceConflictException("用户名已被使用") from None

    @staticmethod
    def issue_access_token(user: User, refresh_token: str) -> str:
        payload = decode_token(refresh_token)
        if not payload or not payload.get("jti"):
            raise RuntimeError("Invalid server-generated refresh session")
        return create_access_token(subject=user.username, user_id=user.id, refresh_jti=payload["jti"])

    @staticmethod
    def create_user(db: Session, user: UserCreate) -> User:
        """创建用户"""
        hashed_password = get_password_hash(user.password)
        db_user = User(
            username=user.username,
            email=user.email,
            full_name=user.full_name,
            hashed_password=hashed_password,
            is_active=user.is_active,
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return db_user

    @staticmethod
    def login_user(
        db: Session, username: str, password: str, persistent: bool = False
    ) -> dict:
        """用户登录"""
        user = AuthService.authenticate(db, username, password, lock_for_login=True)
        if not user:
            raise UnauthorizedException("用户名或密码错误")

        if not user.is_active:
            raise UnauthorizedException("用户账户已被禁用")

        refresh_token = AuthService.issue_refresh_token(db, user, persistent=persistent)
        access_token = AuthService.issue_access_token(user, refresh_token)

        # 更新最后登录时间
        from datetime import datetime

        user.last_login = datetime.utcnow()
        db.commit()

        return {
            "access_token": access_token,
            "token_type": "bearer",
            "refresh_token": refresh_token,
            "user": user,
        }

    @staticmethod
    def issue_refresh_token(db: Session, user: User, persistent: bool = False) -> str:
        """Issue and persist a refresh token so it can be rotated or revoked."""
        from datetime import datetime

        token = create_refresh_token(subject=user.username, persistent=persistent)
        payload = decode_token(token)
        if payload is None or not payload.get("jti") or not payload.get("exp"):
            raise RuntimeError("Failed to create refresh token claims")
        db.add(
            RefreshSession(
                jti=payload["jti"],
                user_id=user.id,
                expires_at=datetime.utcfromtimestamp(payload["exp"]),
            )
        )
        return token

    @staticmethod
    def get_current_user(db: Session, token: str) -> User:
        """Access tokens must belong to a live session and stable user ID.

        Older unbound access JWTs expire immediately at rollout; their existing
        server-side refresh session can safely rotate into the new format.
        """
        payload = decode_token(token)
        if payload is None or payload.get("type") != "access":
            raise UnauthorizedException("无效的令牌")
        username, uid, sid = payload.get("sub"), payload.get("uid"), payload.get("sid")
        if not isinstance(username, str) or type(uid) is not int or not isinstance(sid, str) or not sid:
            raise UnauthorizedException("无效的令牌")
        # One database query, not a second per-request session lookup.
        user = db.query(User).join(RefreshSession, RefreshSession.user_id == User.id).filter(
            User.id == uid,
            User.username == username,
            User.is_active.is_(True),
            RefreshSession.jti == sid,
            RefreshSession.revoked_at.is_(None),
            RefreshSession.expires_at > datetime.utcnow(),
        ).first()
        if user is None:
            raise UnauthorizedException("无效的令牌")
        return user

    @staticmethod
    def get_user_by_email(db: Session, email: str) -> Optional[User]:
        """通过邮箱获取用户"""
        return db.query(User).filter(User.email == email).first()

    @staticmethod
    def get_user_by_username(db: Session, username: str, *, lock: bool = False) -> Optional[User]:
        """通过用户名获取用户；刷新时锁定用户避免与凭据变更竞争。"""
        query = db.query(User).filter(User.username == username)
        return query.populate_existing().with_for_update().first() if lock else query.first()
