"""need pipeline stage flags

Revision ID: 20261110_0004
Revises: 20261110_0003
Create Date: 2026-11-10

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261110_0004"
down_revision: Union[str, None] = "20261110_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "needs",
        sa.Column(
            "owner_id",
            sa.String(length=64),
            nullable=False,
            server_default="dev-user",
        ),
    )
    op.add_column(
        "needs",
        sa.Column(
            "has_decision",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "needs",
        sa.Column(
            "proto_ready",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "needs",
        sa.Column(
            "proto_final",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "needs",
        sa.Column(
            "doc_ready",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "needs",
        sa.Column(
            "pkg_ready",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column(
        "needs",
        sa.Column(
            "tracking_ready",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
    )
    op.add_column("needs", sa.Column("ui_link", sa.String(length=512), nullable=True))


def downgrade() -> None:
    op.drop_column("needs", "ui_link")
    op.drop_column("needs", "tracking_ready")
    op.drop_column("needs", "pkg_ready")
    op.drop_column("needs", "doc_ready")
    op.drop_column("needs", "proto_final")
    op.drop_column("needs", "proto_ready")
    op.drop_column("needs", "has_decision")
    op.drop_column("needs", "owner_id")
