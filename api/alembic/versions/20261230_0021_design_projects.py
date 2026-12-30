"""design_projects binding table

Revision ID: 20261230_0021
Revises: 20261203_0020
Create Date: 2026-12-30

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261230_0021"
down_revision: Union[str, None] = "20261203_0020"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "design_projects",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("need_id", sa.String(length=64), nullable=False),
        sa.Column("od_project_id", sa.String(length=128), nullable=False),
        sa.Column("od_conversation_id", sa.String(length=128), nullable=False),
        sa.Column("context_hash", sa.String(length=64), nullable=False),
        sa.Column("context_text", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("last_error", sa.String(length=64), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["need_id"], ["needs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("need_id", name="uq_design_projects_need_id"),
        sa.UniqueConstraint("od_project_id", name="uq_design_projects_od_project_id"),
    )
    op.create_index("ix_design_projects_need_id", "design_projects", ["need_id"])
    op.create_index("ix_design_projects_od_project_id", "design_projects", ["od_project_id"])


def downgrade() -> None:
    op.drop_index("ix_design_projects_od_project_id", table_name="design_projects")
    op.drop_index("ix_design_projects_need_id", table_name="design_projects")
    op.drop_table("design_projects")
