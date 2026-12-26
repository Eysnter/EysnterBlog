"""Chat personal profile metadata."""
from alembic import op
from app.models.chat_profile import ChatProfile
revision = "f1026ab2c9d7"
down_revision = "f1026ab2c9d6"
branch_labels = None
depends_on = None

def upgrade():
    ChatProfile.__table__.create(op.get_bind(),checkfirst=True)

def downgrade():
    # Preserve participant profiles on code rollback.
    pass
