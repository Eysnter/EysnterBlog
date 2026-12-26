"""Temporary integration-only API for running the real Astro chat/browser smoke.

Run this file with a dedicated temporary absolute directory and loopback port.
It never imports the production application/lifespan, uses SQLite, and has no
Matrix token, upstream services, or existing blog data. Do not expose publicly.
"""
import argparse
import os
from pathlib import Path


def build_app(root: Path, frontend_origin: str):
    if not root.is_absolute() or not root.is_dir() or any(root.iterdir()):
        raise RuntimeError("Use a dedicated empty absolute fixture directory")
    os.environ.update({
        "ENV_FILE": str(root / "nonexistent.env"),
        "ENVIRONMENT": "development",
        "DATABASE_URL": "sqlite:///" + (root / "chat-fixture.sqlite3").as_posix(),
        "SECRET_KEY": "chat-isolated-test-only-immutable-not-production-credential",
        "MINIO_ENDPOINT": "127.0.0.1:19000",
        "MINIO_ACCESS_KEY": "fixture-only",
        "MINIO_SECRET_KEY": "fixture-only-secret",
        "MINIO_BUCKET_NAME": "chat-fixture-no-live-storage",
        "MINIO_SECURE": "false",
        "BLOG_CHAT_UPLOAD_DIR": str(root / "uploads"),
        "BLOG_CHAT_ALLOWED_ORIGINS": frontend_origin,
        "CHAT_MATRIX_ACCESS_TOKEN": "",
        "CHAT_MATRIX_ALLOWED_HOST": "",
        "CHAT_RADIO_TRACKS": "[]",
        "CHAT_PUSH_ENABLED":"0",
        "BLOG_CHAT_PUSH_ENABLED":"0",
        "BLOG_CHAT_PUSH_PUBLIC_KEY":"",
        "BLOG_CHAT_PUSH_PRIVATE_KEY":"",
        "GLM_API_KEY":"",
        "DEEPSEEK_API_KEY":"",
        "KIMI_API_KEY":"",
        "CHAT_VAPID_PRIVATE_KEY":"",
        "CHAT_MATRIX_ACCOUNT_KEY":"",
    })
    from fastapi import FastAPI
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from app.core import database
    # All public endpoints and the WS handler share this one test-only factory.
    isolated_engine = create_engine(
        os.environ["DATABASE_URL"], connect_args={"check_same_thread": False},
    )
    database.engine = isolated_engine
    database.SessionLocal = sessionmaker(bind=isolated_engine, autoflush=False, autocommit=False)
    from app.api.v1 import chat_public, chat_radio, chat_admin, chat_matrix, chat_profile, chat_assistant, chat_push
    from app.models.chat_profile import ChatProfile
    from app.models.chat_assistant import ensure_chat_assistant_schema
    from app.models.chat_push import ChatPushSubscription
    from app.services.chat_service import ensure_chat_schema
    from app.models.chat_radio import ensure_chat_radio_schema
    from app.services.chat_matrix import ensure_chat_matrix_schema
    ensure_chat_schema(isolated_engine)
    ensure_chat_radio_schema(isolated_engine)
    ensure_chat_matrix_schema(isolated_engine)
    ChatProfile.__table__.create(isolated_engine, checkfirst=True)
    ChatPushSubscription.__table__.create(isolated_engine, checkfirst=True)
    ensure_chat_assistant_schema(isolated_engine)
    # No worker, scheduler, external network, or production initialization.
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.include_router(chat_public.router)
    app.include_router(chat_radio.router, prefix="/public/chat")
    app.include_router(chat_admin.router, prefix="/api/v1/chat-admin")
    app.include_router(chat_radio.admin_router, prefix="/api/v1/chat")
    app.include_router(chat_matrix.public_router)
    app.include_router(chat_matrix.router, prefix="/api/v1")
    app.include_router(chat_profile.router)
    app.include_router(chat_profile.admin_router,prefix="/api/v1/chat-admin")
    app.include_router(chat_push.router)
    app.include_router(chat_assistant.router)
    app.include_router(chat_assistant.admin_router,prefix="/api/v1/chat-admin")

    @app.get("/api/v1/site-config/public")
    def config():
        return {"site_name": "Chat browser fixture", "site_signature": "Isolated", "appearance_settings": {}}

    @app.get("/articles")
    def articles():
        return []

    @app.get("/public/dashboard")
    def dashboard():
        return {"article_count": 0, "total_requests": 0, "total_visitors": 0}

    @app.get("/ready")
    def ready():
        return {"ok": True, "fixture": True}

    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--frontend-origin", required=True)
    args = parser.parse_args()
    if not 1024 < args.port < 65536 or args.port in {13471, 15173, 18001, 15316, 19001}:
        raise SystemExit("Select a separate fixture port")
    if not args.frontend_origin.startswith(("http://127.0.0.1:", "http://localhost:")):
        raise SystemExit("Fixture accepts loopback frontend only")
    import uvicorn
    uvicorn.run(build_app(args.root, args.frontend_origin), host="127.0.0.1", port=args.port, workers=1, access_log=False)

