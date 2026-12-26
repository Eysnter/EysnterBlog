"""Add optional chat Matrix bridge state, idempotency and persistent relay queue."""
from alembic import op
from app.models.chat_matrix import ChatMatrixState, ChatMatrixEventMap, ChatMatrixOutbox
revision = "f1026ab2c9d4"
down_revision = "f1026ab2c9d3"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    for model in (ChatMatrixState, ChatMatrixEventMap, ChatMatrixOutbox):
        model.__table__.create(bind, checkfirst=True)


def downgrade():
    # Preserve bridge configuration and event idempotency on code rollback.
    pass
