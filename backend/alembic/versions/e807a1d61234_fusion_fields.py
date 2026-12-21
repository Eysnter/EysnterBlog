"""Bring existing and partially upgraded MySQL installations to the fusion schema."""
from alembic import op
import sqlalchemy as sa

revision = "e807a1d61234"
down_revision = "d7c4a91e2f60"
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    additions = {
        "diaries": [
            sa.Column("location", sa.String(120)),
            sa.Column("pinned", sa.Boolean(), server_default=sa.false()),
            sa.Column("gallery_images", sa.JSON()),
        ],
        "md_files": [
            sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        ],
        "site_configs": [sa.Column("appearance_settings", sa.JSON())],
    }
    existing = {
        table: {col["name"]: col for col in inspector.get_columns(table)}
        for table in additions
    }
    mood = existing["diaries"]["mood"]
    if getattr(mood["type"], "length", None) and mood["type"].length < 100:
        op.alter_column("diaries", "mood", type_=sa.String(100),
                        existing_type=mood["type"], existing_nullable=mood["nullable"],
                        existing_server_default=mood.get("default"))
    for table, columns in additions.items():
        for column in columns:
            if column.name not in existing[table]:
                op.add_column(table, column)


def downgrade():
    # These fields may have existed before this revision. Never drop live user data.
    raise RuntimeError("Restore the pre-upgrade database backup to undo this revision.")
