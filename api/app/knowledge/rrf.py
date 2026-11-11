from __future__ import annotations

from typing import Dict, List, Sequence


def reciprocal_rank_fusion(
    rank_lists: Sequence[Sequence[str]],
    *,
    k: int = 60,
) -> List[str]:
    scores: Dict[str, float] = {}
    for ranks in rank_lists:
        for index, key in enumerate(ranks):
            scores[key] = scores.get(key, 0.0) + 1.0 / (k + index + 1)
    return [
        key
        for key, _ in sorted(scores.items(), key=lambda item: (-item[1], item[0]))
    ]
