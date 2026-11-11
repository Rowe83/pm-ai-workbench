from app.knowledge.rrf import reciprocal_rank_fusion


def test_reciprocal_rank_fusion_prefers_shared_top() -> None:
    fused = reciprocal_rank_fusion(
        [
            ["b", "a", "c"],
            ["b", "d", "a"],
        ],
        k=60,
    )
    assert fused[0] == "b"
    assert set(fused) == {"a", "b", "c", "d"}
