from sqlalchemy import inspect
from sqlalchemy.orm import Session


def test_space_and_inbox_tables_exist(db_session: Session) -> None:
    names = set(inspect(db_session.get_bind()).get_table_names())
    for table in (
        "space_projects",
        "space_repos",
        "space_snapshots",
        "space_files",
        "space_graph_nodes",
        "space_graph_edges",
        "space_evidence",
        "space_asks",
        "inbox_items",
    ):
        assert table in names
    columns = {col["name"] for col in inspect(db_session.get_bind()).get_columns("needs")}
    assert "space_project_id" in columns
