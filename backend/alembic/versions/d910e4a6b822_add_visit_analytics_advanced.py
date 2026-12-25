"""Add site-scoped allowlisted event, funnel and vital aggregates."""
from alembic import op
from app.models.visit_analytics_advanced import VisitAnalyticsEventKey, VisitAnalyticsEvent, VisitAnalyticsVital, VisitAnalyticsFunnel
revision="d910e4a6b822"
down_revision="c910e4a6b821"
branch_labels=None
depends_on=None

def upgrade():
    for model in (VisitAnalyticsEventKey,VisitAnalyticsEvent,VisitAnalyticsVital,VisitAnalyticsFunnel):
        model.__table__.create(op.get_bind(),checkfirst=True)

def downgrade():
    for model in (VisitAnalyticsFunnel,VisitAnalyticsVital,VisitAnalyticsEvent,VisitAnalyticsEventKey):
        model.__table__.drop(op.get_bind(),checkfirst=True)
