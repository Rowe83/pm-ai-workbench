from app.models.biz_line import BizLine, UserBizLineGrant
from app.models.decision import Decision
from app.models.inbox import InboxItem
from app.models.library import Citation, LibraryChunk, LibraryItem, RetrievalLog
from app.models.need import Need
from app.models.need_biz_line import NeedBizLine
from app.models.need_message import NeedMessage
from app.models.proto import Proto, ProtoStatus
from app.models.space import (
    SpaceAsk,
    SpaceEvidence,
    SpaceFile,
    SpaceGraphEdge,
    SpaceGraphNode,
    SpaceGraphNodeKind,
    SpaceProject,
    SpaceRepo,
    SpaceRepoReadStatus,
    SpaceSnapshot,
    SpaceSnapshotStatus,
)
from app.models.thread import Thread, ThreadMessage

__all__ = [
    "BizLine",
    "UserBizLineGrant",
    "LibraryItem",
    "LibraryChunk",
    "Citation",
    "RetrievalLog",
    "Need",
    "NeedBizLine",
    "Decision",
    "NeedMessage",
    "Proto",
    "ProtoStatus",
    "Thread",
    "ThreadMessage",
    "InboxItem",
    "SpaceProject",
    "SpaceRepo",
    "SpaceRepoReadStatus",
    "SpaceSnapshot",
    "SpaceSnapshotStatus",
    "SpaceFile",
    "SpaceGraphNode",
    "SpaceGraphNodeKind",
    "SpaceGraphEdge",
    "SpaceEvidence",
    "SpaceAsk",
]

# Register studio tables for Alembic and isolated test metadata.
from app.models import studio
