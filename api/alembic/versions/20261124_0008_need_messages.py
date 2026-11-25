"""need_messages for NeedChat persistence

Revision ID: 20261124_0008
Revises: 20261113_0007
Create Date: 2026-11-24

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261124_0008"
down_revision: Union[str, None] = "20261113_0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "need_messages",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("need_id", sa.String(length=64), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("meta", sa.JSON(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["need_id"], ["needs.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_need_messages_need_id", "need_messages", ["need_id"])
    op.create_index(
        "ix_need_messages_need_created",
        "need_messages",
        ["need_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_need_messages_need_created", table_name="need_messages"
    )
    op.drop_index("ix_need_messages_need_id", table_name="need_messages")
    op.drop_table("need_messages")