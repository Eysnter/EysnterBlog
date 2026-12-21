"""Production entry point. The schema, administrators and object bucket must already exist."""
import os
from sqlalchemy import text

if os.environ.get("ENVIRONMENT") != "production":
    raise RuntimeError("Production configuration required")
for name in ("DATABASE_URL", "SECRET_KEY", "MINIO_ENDPOINT", "MINIO_ACCESS_KEY",
             "MINIO_SECRET_KEY", "MINIO_BUCKET_NAME", "BLOG_LINK_MAP"):
    if not os.environ.get(name):
        raise RuntimeError(f"Missing {name}")
if len(os.environ["SECRET_KEY"]) < 32:
    raise RuntimeError("SECRET_KEY is too short")

from blog_api import app, engine

@app.get("/ready")
def ready():
    with engine.connect() as conn:
        conn.execute(text("SELECT id FROM md_files LIMIT 1"))
    return {"ready": True}
