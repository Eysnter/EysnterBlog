"""Add independent opt-in visit analytics tables."""
from alembic import op
from app.models.visit_analytics import VisitAnalyticsSettings, VisitAnalyticsSession, VisitAnalyticsView
revision = "b820c3f5d732"
down_revision = "a810d2e4f621"
branch_labels = None
depends_on = None
def upgrade():
    for table in (VisitAnalyticsSettings.__table__, VisitAnalyticsSession.__table__, VisitAnalyticsView.__table__):
        table.create(op.get_bind(),checkfirst=True)
def downgrade():
    for table in (VisitAnalyticsView.__table__, VisitAnalyticsSession.__table__, VisitAnalyticsSettings.__table__):
        table.drop(op.get_bind(),checkfirst=True)
