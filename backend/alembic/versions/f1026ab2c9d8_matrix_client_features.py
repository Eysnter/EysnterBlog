"""Complete Matrix account/actor/relations/queued action compatibility."""
from alembic import op
from app.services.chat_matrix import ensure_chat_matrix_schema
revision="f1026ab2c9d8"
down_revision="f1026ab2c9d7"
branch_labels=None
depends_on=None

def upgrade():
    ensure_chat_matrix_schema(op.get_bind())

def downgrade():
    # Preserve account bindings, message mappings and idempotency during rollback.
    pass
