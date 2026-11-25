"""protos table for ProtoDocument persistence

Revision ID: 20261125_0009
Revises: 20261124_0008
Create Date: 2026-11-25

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261125_0009"
down_revision: Union[str, None] = "20261124_0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "protos",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("need_id", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("document", sa.JSON(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["need_id"], ["needs.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("need_id"),
    )
    op.create_index("ix_protos_need_id", "protos", ["need_id"])


def downgrade() -> None:
    op.drop_index("ix_protos_need_id", table_name="protos")
    op.drop_table("protos")