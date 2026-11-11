from app.knowledge.chunking import chunk_markdown


def test_heading_tree_keeps_sections():
    text = "# 支付\n\n退款需二次确认。\n\n## 频控\n\n单号码 10 次/日。\n"
    chunks = chunk_markdown(text)
    assert len(chunks) >= 2
    assert any("频控" in c["heading_path"] for c in chunks)
    assert any("10 次" in c["content"] for c in chunks)


def test_does_not_split_mid_sentence_on_small_text():
    text = "验证码框在手机号校验通过后才可点击。"
    chunks = chunk_markdown(text)
    assert len(chunks) == 1
    assert chunks[0]["content"] == text
