"""Identity-owned radio collections."""
from alembic import op
from app.models.chat_radio import ChatRadioLibrary
revision="f1026ab2c9d5"
down_revision="f1026ab2c9d4"
branch_labels=None
depends_on=None
def upgrade():
    ChatRadioLibrary.__table__.create(op.get_bind(),checkfirst=True)
def downgrade():
    pass
