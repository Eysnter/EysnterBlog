"""Add private, bounded article revision history."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.mysql import LONGTEXT

revision = "a810d2e4f621"
down_revision = "e807a1d61234"
branch_labels = None
depends_on = None


def upgrade():
    if sa.inspect(op.get_bind()).has_table("md_file_revisions"):
        return
    op.create_table(
        "md_file_revisions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("file_id", sa.Integer(), sa.ForeignKey("md_files.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("content", sa.Text().with_variant(LONGTEXT(), "mysql"), nullable=False),
        sa.Column("source_updated_at", sa.DateTime(), nullable=False),
        sa.Column("source_etag", sa.String(100)),
    )
    op.create_index("ix_md_file_revisions_id", "md_file_revisions", ["id"])
    op.create_index("ix_md_revision_file_id_id", "md_file_revisions", ["file_id", "id"])


def downgrade():
    raise RuntimeError("Downgrade would remove article revision history. Restore a database backup instead.")
