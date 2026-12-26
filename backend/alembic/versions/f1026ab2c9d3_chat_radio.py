"""Persistent room radio state."""
from alembic import op
from app.models.chat_radio import ChatRadioRoom

revision = "f1026ab2c9d3"
down_revision = "f1026ab2c9d2"
branch_labels = None
depends_on = None

def upgrade():
    ChatRadioRoom.__table__.create(op.get_bind(),checkfirst=True)

def downgrade():
    # Keep requests and room state through code rollback.
    pass

