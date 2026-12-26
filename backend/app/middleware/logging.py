import time

from anyio import EndOfStream
from app.middleware.chat_privacy import is_chat_private_path
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.unified_logging import get_logger

logger = get_logger("middleware")


class LoggingMiddleware(BaseHTTPMiddleware):
    """请求日志中间件"""

    async def dispatch(self, request: Request, call_next):
        if request.url.path.rstrip("/") == "/api/v1/visit-analytics/collect" or is_chat_private_path(request.url.path):
            return await call_next(request)
        start_time = time.time()
        client_ip = request.client.host if request.client else "unknown"

        is_log_poll = request.url.path.startswith("/api/v1/system-logs/tail")
        if not is_log_poll:
            logger.info(
                f"Request: {request.method} {request.url} - Client: {client_ip}"
            )

        # 处理请求，捕获客户端断开等异常
        try:
            response = await call_next(request)
        except EndOfStream:
            # 客户端提前断开连接，这是正常情况，不需要记录为错误
            logger.debug(f"客户端断开连接: {client_ip} -> {request.url.path}")
            return Response(status_code=200, content="")  # 返回200状态避免记录错误
        except Exception as e:
            # 其他异常继续抛出
            logger.error(f"请求处理异常: {type(e).__name__}: {e}")
            raise

        # 计算处理时间
        process_time = time.time() - start_time

        # 按 HTTP 状态码分级记录，使实时日志中的 WARNING+ / ERROR 过滤可准确捕获异常响应
        msg = (
            f"Response: {response.status_code} - "
            f"Time: {process_time:.4f}s - "
            f"URL: {request.url}"
        )
        if response.status_code >= 500:
            logger.error(msg)
        elif response.status_code >= 400:
            logger.warning(msg)
        elif not is_log_poll:
            logger.info(msg)

        # 添加处理时间到响应头
        response.headers["X-Process-Time"] = str(process_time)

        return response

