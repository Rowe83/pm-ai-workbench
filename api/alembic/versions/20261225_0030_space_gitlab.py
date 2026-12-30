"""space gitlab tables and needs.space_project_id

Revision ID: 20261225_0030
Revises: 20261203_0020
Create Date: 2026-12-25

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "20261225_0030"
down_revision: Union[str, None] = "20261203_0020"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "space_projects",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=256), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("current_snapshot_id", sa.String(length=64), nullable=True),
        sa.Column("published_snapshot_id", sa.String(length=64), nullable=True),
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
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_space_projects_current_snapshot_id",
        "space_projects",
        ["current_snapshot_id"],
    )
    op.create_index(
        "ix_space_projects_published_snapshot_id",
        "space_projects",
        ["published_snapshot_id"],
    )

    op.create_table(
        "space_repos",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("project_id", sa.String(length=64), nullable=False),
        sa.Column("gitlab_path", sa.String(length=512), nullable=False),
        sa.Column("default_branch", sa.String(length=128), nullable=False),
        sa.Column("master_sha", sa.String(length=64), nullable=False),
        sa.Column("read_status", sa.String(length=32), nullable=False),
        sa.Column("breakpoint_reason", sa.Text(), nullable=True),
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
            ["project_id"], ["space_projects.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_space_repos_project_id", "space_repos", ["project_id"])

    op.create_table(
        "space_snapshots",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("project_id", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column(
            "repo_shas",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column(
            "repo_commits",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column("error_detail", sa.Text(), nullable=True),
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
            ["project_id"], ["space_projects.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_space_snapshots_project_id", "space_snapshots", ["project_id"])

    op.create_foreign_key(
        "fk_space_projects_current_snapshot_id",
        "space_projects",
        "space_snapshots",
        ["current_snapshot_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "fk_space_projects_published_snapshot_id",
        "space_projects",
        "space_snapshots",
        ["published_snapshot_id"],
        ["id"],
        ondelete="SET NULL",
    )

    op.create_table(
        "space_files",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("snapshot_id", sa.String(length=64), nullable=False),
        sa.Column("repo_id", sa.String(length=64), nullable=False),
        sa.Column("path", sa.String(length=1024), nullable=False),
        sa.Column("excerpt", sa.Text(), nullable=False),
        sa.Column("truncated", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["repo_id"], ["space_repos.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["snapshot_id"], ["space_snapshots.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_space_files_snapshot_id", "space_files", ["snapshot_id"])
    op.create_index("ix_space_files_repo_id", "space_files", ["repo_id"])

    op.create_table(
        "space_graph_nodes",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("snapshot_id", sa.String(length=64), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=256), nullable=False),
        sa.Column("fact", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("layout_x", sa.Float(), nullable=True),
        sa.Column("layout_y", sa.Float(), nullable=True),
        sa.ForeignKeyConstraint(
            ["snapshot_id"], ["space_snapshots.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_space_graph_nodes_snapshot_id", "space_graph_nodes", ["snapshot_id"]
    )

    op.create_table(
        "space_graph_edges",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("snapshot_id", sa.String(length=64), nullable=False),
        sa.Column("from_node_id", sa.String(length=64), nullable=False),
        sa.Column("to_node_id", sa.String(length=64), nullable=False),
        sa.Column("label", sa.String(length=256), nullable=False),
        sa.ForeignKeyConstraint(
            ["from_node_id"], ["space_graph_nodes.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["snapshot_id"], ["space_snapshots.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["to_node_id"], ["space_graph_nodes.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_space_graph_edges_snapshot_id", "space_graph_edges", ["snapshot_id"]
    )
    op.create_index(
        "ix_space_graph_edges_from_node_id", "space_graph_edges", ["from_node_id"]
    )
    op.create_index(
        "ix_space_graph_edges_to_node_id", "space_graph_edges", ["to_node_id"]
    )

    op.create_table(
        "space_evidence",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("snapshot_id", sa.String(length=64), nullable=False),
        sa.Column("node_id", sa.String(length=64), nullable=False),
        sa.Column("repo_id", sa.String(length=64), nullable=False),
        sa.Column("path", sa.String(length=1024), nullable=False),
        sa.Column("excerpt", sa.Text(), nullable=False),
        sa.ForeignKeyConstraint(
            ["node_id"], ["space_graph_nodes.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["repo_id"], ["space_repos.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["snapshot_id"], ["space_snapshots.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_space_evidence_snapshot_id", "space_evidence", ["snapshot_id"])
    op.create_index("ix_space_evidence_node_id", "space_evidence", ["node_id"])
    op.create_index("ix_space_evidence_repo_id", "space_evidence", ["repo_id"])

    op.create_table(
        "space_asks",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("project_id", sa.String(length=64), nullable=False),
        sa.Column("snapshot_id", sa.String(length=64), nullable=False),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("conclusion", sa.Text(), nullable=False),
        sa.Column("scope", sa.Text(), nullable=False),
        sa.Column(
            "cites",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
        sa.Column(
            "gaps",
            sa.JSON(),
            nullable=False,
            server_default=sa.text("'[]'"),
        ),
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
            ["project_id"], ["space_projects.id"], ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["snapshot_id"], ["space_snapshots.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_space_asks_project_id", "space_asks", ["project_id"])
    op.create_index("ix_space_asks_snapshot_id", "space_asks", ["snapshot_id"])

    op.create_table(
        "inbox_items",
        sa.Column("id", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=256), nullable=False),
        sa.Column("source", sa.String(length=256), nullable=False),
        sa.Column("tag", sa.String(length=64), nullable=False),
        sa.Column("rice", sa.String(length=128), nullable=False),
        sa.Column("detail", sa.Text(), nullable=True),
        sa.Column("need_id", sa.String(length=64), nullable=True),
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
        sa.ForeignKeyConstraint(["need_id"], ["needs.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_inbox_items_need_id", "inbox_items", ["need_id"])

    op.add_column(
        "needs",
        sa.Column("space_project_id", sa.String(length=64), nullable=True),
    )
    op.create_foreign_key(
        "fk_needs_space_project_id",
        "needs",
        "space_projects",
        ["space_project_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_needs_space_project_id", "needs", ["space_project_id"])


def downgrade() -> None:
    op.drop_index("ix_needs_space_project_id", table_name="needs")
    op.drop_constraint("fk_needs_space_project_id", "needs", type_="foreignkey")
    op.drop_column("needs", "space_project_id")

    op.drop_index("ix_inbox_items_need_id", table_name="inbox_items")
    op.drop_table("inbox_items")

    op.drop_index("ix_space_asks_snapshot_id", table_name="space_asks")
    op.drop_index("ix_space_asks_project_id", table_name="space_asks")
    op.drop_table("space_asks")

    op.drop_index("ix_space_evidence_repo_id", table_name="space_evidence")
    op.drop_index("ix_space_evidence_node_id", table_name="space_evidence")
    op.drop_index("ix_space_evidence_snapshot_id", table_name="space_evidence")
    op.drop_table("space_evidence")

    op.drop_index("ix_space_graph_edges_to_node_id", table_name="space_graph_edges")
    op.drop_index("ix_space_graph_edges_from_node_id", table_name="space_graph_edges")
    op.drop_index("ix_space_graph_edges_snapshot_id", table_name="space_graph_edges")
    op.drop_table("space_graph_edges")

    op.drop_index("ix_space_graph_nodes_snapshot_id", table_name="space_graph_nodes")
    op.drop_table("space_graph_nodes")

    op.drop_index("ix_space_files_repo_id", table_name="space_files")
    op.drop_index("ix_space_files_snapshot_id", table_name="space_files")
    op.drop_table("space_files")

    op.drop_constraint(
        "fk_space_projects_published_snapshot_id",
        "space_projects",
        type_="foreignkey",
    )
    op.drop_constraint(
        "fk_space_projects_current_snapshot_id",
        "space_projects",
        type_="foreignkey",
    )

    op.drop_index("ix_space_snapshots_project_id", table_name="space_snapshots")
    op.drop_table("space_snapshots")

    op.drop_index("ix_space_repos_project_id", table_name="space_repos")
    op.drop_table("space_repos")

    op.drop_index(
        "ix_space_projects_published_snapshot_id", table_name="space_projects"
    )
    op.drop_index("ix_space_projects_current_snapshot_id", table_name="space_projects")
    op.drop_table("space_projects")
