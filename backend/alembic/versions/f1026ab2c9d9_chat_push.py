"""Optional chat push subscriptions; disabled until configured by the operator."""
from alembic import op
from app.models.chat_push import ChatPushSubscription
revision="f1026ab2c9d9"
down_revision="f1026ab2c9d8"
branch_labels=None
depends_on=None

def upgrade():
    ChatPushSubscription.__table__.create(op.get_bind(),checkfirst=True)

def downgrade():
    # Preserve explicit subscriptions; do not silently wipe personal preferences.
    pass
