"""Extract only synthetic identifiers and transition metadata from the temporary DB."""
import json
from pathlib import Path
import sqlite3
import sys

queries = {
    "needs": "select id from needs",
    "threads": "select id, need_id from threads",
    "bindings": "select need_id from design_projects",
    "jobs": "select id, status, error_code, latest_seq from studio_jobs order by rowid",
    "artifacts": """select id, kind, version, parent_id, source_proto_id, snapshot_id
                    from studio_artifacts order by kind, version""",
    "reviews": "select number, proto_id, doc_id from studio_reviews order by number",
    "events": "select job_id, seq, attempt, type from studio_events order by rowid",
}
with sqlite3.connect(Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True) as db:
    db.row_factory = sqlite3.Row
    print(json.dumps({key: [dict(row) for row in db.execute(sql)] for key, sql in queries.items()}))
