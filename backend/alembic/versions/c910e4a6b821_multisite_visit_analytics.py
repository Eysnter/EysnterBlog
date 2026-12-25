"""Multisite analytics: preserve every existing row in site 1."""
from alembic import op
from app.services.visit_analytics_migration import upgrade_core_schema
revision = "c910e4a6b821"
down_revision = "b820c3f5d732"
branch_labels = None
depends_on = None
def upgrade():
    upgrade_core_schema(op.get_bind())
def downgrade():
    raise RuntimeError("Multisite rollback requires a verified backup; no analytics data is discarded automatically.")
