"""need_biz_lines junction table

Revision ID: 20261203_0020
Revises: 20261203_0010
Create Date: 2026-12-03

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261203_0020"
down_revision: Union[str, None] = "20261203_0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "need_biz_lines",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("need_id", sa.String(length=64), nullable=False),
        sa.Column("biz_line_id", sa.Uuid(), nullable=False),
        sa.Column("is_primary", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["biz_line_id"], ["biz_lines.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["need_id"], ["needs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("need_id", "biz_line_id", name="uq_need_biz_line"),
    )
    op.create_index("ix_need_biz_lines_need_id", "need_biz_lines", ["need_id"])
    op.create_index("ix_need_biz_lines_biz_line_id", "need_biz_lines", ["biz_line_id"])

    op.execute(
        """
        INSERT INTO need_biz_lines (id, need_id, biz_line_id, is_primary, created_at)
        SELECT gen_random_uuid(), id, biz_line_id, true, now()
        FROM needs
        WHERE biz_line_id IS NOT NULL
        """
    )


def downgrade() -> None:
    op.drop_index("ix_need_biz_lines_biz_line_id", table_name="need_biz_lines")
    op.drop_index("ix_need_biz_lines_need_id", table_name="need_biz_lines")
    op.drop_table("need_biz_lines")
