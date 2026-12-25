"""Opt-in public aggregate dashboard, preserving existing settings."""
from alembic import op
from sqlalchemy import inspect, text

revision = "e020f5b7c923"
down_revision = "d910e4a6b822"
branch_labels = None
depends_on = None

def upgrade():
    conn = op.get_bind()
    if "dashboard_enabled" not in {c["name"] for c in inspect(conn).get_columns("visit_analytics_settings")}:
        conn.execute(text("ALTER TABLE visit_analytics_settings ADD COLUMN dashboard_enabled BOOLEAN NOT NULL DEFAULT 0"))

def downgrade():
    conn = op.get_bind()
    if "dashboard_enabled" in {c["name"] for c in inspect(conn).get_columns("visit_analytics_settings")}:
        op.drop_column("visit_analytics_settings", "dashboard_enabled")
