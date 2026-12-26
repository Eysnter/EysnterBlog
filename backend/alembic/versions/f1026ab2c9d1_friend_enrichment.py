"""Add friend recommendation, availability, safe latency snapshots and click aggregates."""
from alembic import op
from sqlalchemy import Column, DateTime, String, inspect
from app.models.link import FriendHealthSample, FriendClick

revision = "f1026ab2c9d1"
down_revision = "e020f5b7c923"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    columns = {c["name"] for c in inspect(bind).get_columns("links")}
    additions = [
        Column("recommendation_tier", String(20), nullable=True),
        Column("recommendation_reason", String(300), nullable=True),
        Column("visibility_status", String(30), nullable=True),
        Column("unavailable_since", DateTime, nullable=True),
    ]
    for col in additions:
        if col.name not in columns:
            op.add_column("links", col)
    FriendHealthSample.__table__.create(bind, checkfirst=True)
    FriendClick.__table__.create(bind, checkfirst=True)


def downgrade():
    # Keep historical statistics and preferences during code rollback.
    # Explicitly destructive reversal must be handled via a verified backup.
    pass
