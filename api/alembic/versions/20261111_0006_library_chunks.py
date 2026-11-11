"""library_chunks table and library_items index fields

Embeddings are stored as JSON in this migration (SQLite CI + PostgreSQL).
On PostgreSQL, vector extension is enabled for future native vector columns;
production ANN index (e.g. HNSW) can be added when embed dim is stable.

Revision ID: 20261111_0006
Revises: 20261110_0005
Create Date: 2026-11-11

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261111_0006"
down_revision: Union[str, None] = "20261110_0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        has_vector = bind.execute(
            sa.text(
                "SELECT 1 FROM pg_available_extensions WHERE name = 'vector' LIMIT 1"
            )
        ).scalar()
        if has_vector:
            op.execute(sa.text("CREATE EXTENSION IF NOT EXISTS vector"))

    op.add_column(
        "library_items",
        sa.Column("index_status", sa.String(length=32), nullable=False, server_default="pending"),
    )
    op.add_column(
        "library_items",
        sa.Column("index_error", sa.Text(), nullable=True),
    )
    op.add_column(
        "library_items",
        sa.Column("indexed_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "library_chunks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("library_item_id", sa.Uuid(), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("token_estimate", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("metadata", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("embedding", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
        sa.ForeignKeyConstraint(
            ["library_item_id"], ["library_items.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "library_item_id", "chunk_index", name="uq_library_chunk_item_index"
        ),
    )
    op.create_index(
        "ix_library_chunks_library_item_id", "library_chunks", ["library_item_id"]
    )


def downgrade() -> None:
    op.drop_index("ix_library_chunks_library_item_id", table_name="library_chunks")
    op.drop_table("library_chunks")
    op.drop_column("library_items", "indexed_at")
    op.drop_column("library_items", "index_error")
    op.drop_column("library_items", "index_status")
