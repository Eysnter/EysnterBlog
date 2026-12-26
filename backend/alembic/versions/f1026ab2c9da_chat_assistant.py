"""Optional explicitly-invoked chat assistant and usage ledger."""
from alembic import op
from app.models.chat_assistant import ChatAssistantConfig, ChatAssistantTask
revision="f1026ab2c9da"
down_revision="f1026ab2c9d9"
branch_labels=None
depends_on=None


def upgrade():
    for model in (ChatAssistantConfig, ChatAssistantTask):
        model.__table__.create(op.get_bind(), checkfirst=True)


def downgrade():
    # Preserve settings and usage records on rollback.
    pass

