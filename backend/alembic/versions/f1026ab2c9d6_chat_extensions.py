"""Add independent chat message extensions without changing or deleting core rows."""
from alembic import op
from app.services.chat_extensions import ensure_chat_extension_schema
revision="f1026ab2c9d6"
down_revision="f1026ab2c9d5"
branch_labels=None
depends_on=None
def upgrade():ensure_chat_extension_schema(op.get_bind())
def downgrade():
    # Keep conversations, favorites, read positions and polls during code rollback.
    pass
