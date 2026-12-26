"""Independent chat tables and safe startup seed; no existing content changes."""
from alembic import op
from app.services.chat_service import ensure_chat_schema

revision="f1026ab2c9d2"
down_revision="f1026ab2c9d1"
branch_labels=None
depends_on=None

def upgrade():
    ensure_chat_schema(op.get_bind())

def downgrade():
    # Retain conversations and settings for a non-destructive application rollback.
    pass
