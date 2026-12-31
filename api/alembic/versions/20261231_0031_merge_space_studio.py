"""merge space gitlab and studio heads

Revision ID: 20261231_0031
Revises: 20261225_0030, 20261230_0022
Create Date: 2026-12-31

"""

from typing import Sequence, Union

revision: str = "20261231_0031"
down_revision: Union[str, Sequence[str], None] = ("20261225_0030", "20261230_0022")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
