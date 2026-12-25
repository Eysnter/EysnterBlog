"""Idempotent additive migration for the native MySQL preview and Alembic."""
from sqlalchemy import inspect, text
from app.models.visit_analytics import VisitAnalyticsSite, VisitAnalyticsSettings, VisitAnalyticsSession, VisitAnalyticsView

def upgrade_core_schema(conn):
    # New installs use current ORM tables. Existing installs are extended in
    # place; MySQL changes each primary key in a single atomic ALTER.
    for model in (VisitAnalyticsSite,VisitAnalyticsSettings,VisitAnalyticsSession,VisitAnalyticsView):
        model.__table__.create(conn,checkfirst=True)
    additions={
        "visit_analytics_settings":{"performance_enabled":"BOOLEAN NOT NULL DEFAULT 0","article_public_enabled":"BOOLEAN NOT NULL DEFAULT 0","dashboard_enabled":"BOOLEAN NOT NULL DEFAULT 0"},
        "visit_analytics_sessions":{"site_id":"INTEGER NOT NULL DEFAULT 1"},
        "visit_analytics_views":{"site_id":"INTEGER NOT NULL DEFAULT 1","last_active_at":"DATETIME NULL",
            "country":"VARCHAR(64) NOT NULL DEFAULT '未知'","province":"VARCHAR(64) NOT NULL DEFAULT '未知'"},
    }
    for table,cols in additions.items():
        have={c["name"] for c in inspect(conn).get_columns(table)}
        for col,definition in cols.items():
            if col not in have:conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {definition}"))
    for table,key in (("visit_analytics_views","id"),("visit_analytics_sessions","visitor")):
        pk=inspect(conn).get_pk_constraint(table)["constrained_columns"]
        if set(pk)!={"site_id",key}:
            if pk!=[key]:raise RuntimeError("Unexpected analytics primary key")
            if conn.dialect.name!="mysql":raise RuntimeError("Legacy analytics migration requires MySQL")
            conn.execute(text(f"ALTER TABLE {table} DROP PRIMARY KEY, ADD PRIMARY KEY (site_id,{key})"))
    indexes={"ix_visit_site_created":("site_id","created_at"),"ix_visit_site_session":("site_id","session","created_at"),"ix_visit_site_activity":("site_id","last_active_at")}
    current={i["name"] for i in inspect(conn).get_indexes("visit_analytics_views")}
    for name,cols in indexes.items():
        if name not in current:conn.execute(text(f"CREATE INDEX {name} ON visit_analytics_views ({','.join(cols)})"))

