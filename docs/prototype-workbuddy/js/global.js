/* ===== 交互总线：动作分发、页面绑定、搜索、飞书侧入口 ===== */
let diagKind = 'flow';

/* ---------- 搜索：索引从现有数据实时生成，新建的需求/对话马上能搜到 ---------- */
function liveSearchIndex() {
  const out = [];
  DB.deliverables.forEach((d) => out.push({
    g: '需求', t: d.name, d: '需求 · ' + DB.STAGES[stageOf(d.id)], go: '#/make/' + d.id,
  }));
  DB.threadOrder.forEach((id) => {
    const t = DB.threads[id];
    if (!t) return;
    out.push({ g: '对话', t: t.title, d: modeName(t.mode) + ' · ' + t.updated, go: '#/think/' + id });
  });
  Object.keys(DB.decisions).forEach((k) => {
    const dc = DB.decisions[k];
    const need = DB.deliverables.find((x) => x.chat === k);
    out.push({
      g: '结论', t: dc.title || '结论',
      d: dc.decided.length + ' 条已定 · ' + dc.pending.length + ' 条待定',
      go: '#/make/' + ((need && need.id) || 'd1') + '?tab=decision',
    });
  });
  (DB.doc.clauses || []).forEach((c) => out.push({
    g: '文档条款', t: c.no + ' ' + c.title, d: '需求文档 · 登录改版', go: '#/make/d1?tab=doc',
  }));
  DB.library.items.forEach((i) => out.push({
    g: '资料', t: i.title, d: i.src + ' · 被引用 ' + i.refs + ' 次', go: '#/library',
  }));
  INBOX.forEach((i) => out.push({ g: '收集箱', t: i.t, d: i.tag, go: '#/inbox' }));
  return out;
}
function openSearch() {
  $('#searchOverlay').hidden = false;
  $('#searchInput').value = '';
  paintSearch(liveSearchIndex().slice(0, 8));
  setTimeout(() => $('#searchInput').focus(), 30);
}
function closeSearch() { $('#searchOverlay').hidden = true; }
function paintSearch(list) {
  const res = $('#searchResults');
  if (!list.length) {
    res.innerHTML = `<div class="sr-group">没有命中</div><div class="sr-item" style="color:var(--text-3)">试试「登录」「验证码」「退款」</div>`;
    return;
  }
  const g = {};
  list.forEach((x) => { (g[x.g] = g[x.g] || []).push(x); });
  res.innerHTML = Object.keys(g).map((k) => `
    <div class="sr-group">${k}</div>
    ${g[k].map((x) => `<div class="sr-item" data-sr-go="${x.go}"><span>${x.t}</span><small>${x.d}</small></div>`).join('')}`).join('');
  res.querySelectorAll('[data-sr-go]').forEach((el) => el.onclick = () => { closeSearch(); nav(el.dataset.srGo); });
}
function bindFeishu() {
  $('#feishuFab').onclick = () => { const s = $('#feishuSheet'); s.hidden = !s.hidden; };
}

/* ---------- 画布局部刷新 ---------- */
function paintMock() {
  const m = $('#mock');
  if (!m) return;
  m.innerHTML = mockBody();
  m.classList.toggle('lofi', cv.fidelity === 'L1');
  $$('.mock [data-el]').forEach((x) => {
    x.classList.toggle('sel', x.dataset.el === cv.el);
    x.classList.toggle('edited', !!cv.ov[x.dataset.el]);
  });
}
function paintRt() {
  const b = $('#rtBody');
  if (b) b.innerHTML = renderRtBody();
  $$('.rt-tab').forEach((t) => t.classList.toggle('active', t.dataset.act === 'cv-rt-' + cv.rt));
  $$('.el-item').forEach((x) => x.classList.toggle('active', x.dataset.act === 'cv-el-' + cv.el));
  bindSliders();
}
function bindSliders() {
  if ($('#rRadius')) $('#rRadius').oninput = (e) => {
    cv.radius = +e.target.value;
    e.target.parentElement.querySelector('.val').textContent = cv.radius + 'px';
    paintMock();
  };
  if ($('#rFont')) $('#rFont').oninput = (e) => {
    cv.fontsize = +e.target.value;
    e.target.parentElement.querySelector('.val').textContent = cv.fontsize + 'px';
    paintMock();
  };
  /* 松手才记变更：拖动的每一帧都写一条会把变更记录灌满 */
  const logIt = (label, v) => {
    const s = NS(needFromHash());
    s.changes.unshift({
      id: 'c' + Date.now(), t: label + ' → ' + v, kind: '视觉',
      scope: DB.proto.pages[cv.page], time: '刚刚', by: '你',
    });
  };
  if ($('#rRadius')) $('#rRadius').onchange = (e) => logIt('圆角改为', cv.radius + 'px');
  if ($('#rFont')) $('#rFont').onchange = (e) => logIt('标题字号改为', cv.fontsize + 'px');
}

/* ---------- 设置局部刷新（避免整页重渲染导致改动回滚） ---------- */
function refreshSet() {
  $$('.set-item').forEach((x) => x.classList.toggle('active', x.dataset.act === 'set-' + setSec));
  const b = $('#setBody');
  if (b) { b.innerHTML = setBody(); }
}

/* ---------- 生成需求文档：点一下就走，不再先确认再演出 2.5 秒 ---------- */
function openGenDoc() {
  const nid = needFromHash();
  const s = NS(nid);
  if (!s.protoFinal) { toast('需要先定稿原型，才能生成文档'); return; }
  const dc = needDecisions(nid);
  const gaps = DB.proto.elements.filter((e) => !e.doc).length;
  const nCh = DB.changeSeed.length;
  openSheet(`<h3>正在生成需求文档</h3>
    <p>输入：原型（定稿）${DB.proto.pages.length} 屏 · 结论 ${dc ? dc.decided.length + ' 条已定' : '—'} · 变更 ${nCh} 项</p>
    <div class="gen-step on" style="margin-top:4px">
      <span class="mark"><span class="spinner"></span></span>
      <span>按原型结构排章节，每条都标来源</span></div>`);
  setTimeout(() => {
    NS(nid).docReady = true;
    if ($('#sheetBody')) {
      $('#sheetBody').innerHTML = `<button class="link sheet-x" data-act="sheet-close">✕</button>
        <h3>生成完成</h3><p>${DB.doc.clauses.length} 章 · 21 条条款 · ${gaps} 处缺口</p>
        <div class="rt-warn amber" style="margin-bottom:10px">${gaps} 处缺口：<br>
          · 「有效期 60s」提示未描述<br>· 账号锁定流程未定义（结论里仍是「还没定」）</div>
        <div style="display:flex;gap:8px">
          <button class="btn btn-primary btn-sm" data-act="gen-doc-open">打开文档</button>
          <button class="btn btn-sm" data-act="sheet-close">稍后</button>
        </div>`;
    }
  }, 520);
}

/* ---------- 动作分发 ---------- */
function handleAct(name, el) {
  if (!isRegistered(name)) { unknownAction(name, el); return; }
  /* 通用 */
  if (name === 'search-open') { openSearch(); return; }
  if (name === 'go-back') { if (history.length > 1) history.back(); else nav('#/today'); return; }
  if (name === 'confirm-yes') {
    const fn = PENDING_OK;
    PENDING_OK = null;
    closeSheet();
    if (fn) fn();
    return;
  }
  if (name === 'help') {
    openSheet(`<h3>帮助</h3><p>可交互原型，数据均为模拟</p>
      <div class="inv-item" data-go="#/think/t1">
        <div style="flex:1"><b>聊需求</b><div class="inv-d">四种模式：单模型 / 多模型 / 辩论 / 专家团；聊透了点「生成需求」</div></div>
        <span class="link">去</span></div>
      <div class="inv-item" data-go="#/make">
        <div style="flex:1"><b>需求流水线</b><div class="inv-d">聊需求 → 出原型 → 改原型 → 出文档 → 交付，一条需求一条线</div></div>
        <span class="link">去</span></div>
      <div class="inv-item" data-act="search-open">
        <div style="flex:1"><b>搜索</b><div class="inv-d">⌘K 搜需求、对话、结论、条款、资料</div></div>
        <span class="link">搜</span></div>
      <div class="hint" style="margin-top:10px">交互自检：地址栏加 <code>?audit=1</code>，右上角会列出「看起来能点但没动作」的元素。</div>
      <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">知道了</button></div>`);
    return;
  }
  if (name === 'user') {
    openMenu(el, [
      { key: 'p', label: '个人资料', run: () => toast('个人资料（原型演示）') },
      { key: 'pref', label: '偏好设置', run: () => nav('#/settings') },
      '-',
      {
        key: 'out', label: '退出登录', run: () => confirmSheet({
          title: '退出登录？', desc: '演示环境里没有真实登录态，退出后仍可继续浏览。',
          ok: '退出', onOk: () => toast('已退出（原型演示）', { force: true }),
        }),
      },
    ]);
    return;
  }
  if (name === 'sheet-close') { closeSheet(); return; }
  if (name === 'feishu-connect') { nav('#/settings'); toast('进入连接器设置，可重连飞书', { force: true }); return; }
  if (name === 'feishu-close') { $('#feishuSheet').hidden = true; return; }
  if (name === 'feishu-convert') {
    $('#fsResult').innerHTML = `<div class="fs-card">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">
        <span class="chip chip-green">已落地</span><span style="font-size:11px;color:var(--text-3)">需求条目 #218</span></div>
      <b style="font-size:12.3px">退款按钮可重复提交（防重）</b>
      <div style="font-size:11.5px;color:var(--text-2);margin-top:4px">来源：产品-需求群 · 张研发<br>建议：R 9 · I 8 · C 4 · E 2</div>
      <button class="btn btn-sm" style="margin-top:8px" data-go="#/inbox">在工作台打开</button></div>`;
    toast('已转成需求条目，可在收件箱打标');
    return;
  }
  if (name === 'feishu-ask') {
    $('#fsResult').innerHTML = `<div class="fs-card">
      <div style="font-size:11px;color:var(--text-3);margin-bottom:5px">知识库命中 1 条（L2）</div>
      <b style="font-size:12.3px">支付流程 PRD v4 · 3.2</b>
      <div style="font-size:11.8px;color:var(--text-2);margin-top:4px;line-height:1.7">
        「同一订单 24 小时内重复退款请求应被拦截」——已有规则，但退款页没有防重实现。</div>
      <div style="margin-top:8px;display:flex;gap:6px">
        <button class="btn btn-sm" data-act="lib-jump">跳原文</button>
        <button class="btn btn-sm" data-go="#/library">在知识库展开</button></div></div>`;
    return;
  }

  /* 阶段跳转（跟着当前这条需求走） */
  if (name.startsWith('stage-')) {
    const i = +name.split('-')[1];
    const nid = (el && el.dataset.need) || needFromHash();
    const need = DB.deliverables.find((x) => x.id === nid) || {};
    if (i === 0) {
      if (need.chat) nav('#/think/' + need.chat);
      else { toast('这条需求还没有对话，先开一个'); openChatForNeed(nid); }
    }
    /* 出原型 / 改原型是同一处：画布。没生成过就在画布里给空态 */
    else if (i === 1 || i === 2) nav('#/design/' + nid);
    else if (i === 3) nav('#/make/' + nid + '?tab=doc');
    else nav('#/make/' + nid + '?tab=pkg');
    return;
  }

  /* 今日 */
  /* 聊需求 · 会话与圆桌 */
  /* 新建对话不再先弹层选模式：直接给一个空对话并聚焦输入框，模式在输入框上方随时能换 */
  if (name === 'chat-new') {
    const id = createChatDirect();
    nav('#/think/' + id);
    setTimeout(() => { const i = $('#composerInput'); if (i) i.focus(); }, 60);
    return;
  }
  if (name === 'chat-aside') { thinkAside = !thinkAside; route(); return; }
  if (name === 'chat-members') { openMembers(); return; }
  if (name === 'members-invite-toggle') {
    const p = $('#membersInvite');
    if (p) p.hidden = !p.hidden;
    if (el) el.textContent = $('#membersInvite') && !$('#membersInvite').hidden ? '收起专家名单' : '＋ 邀请专家';
    return;
  }
  if (name === 'chat-more') {
    const t = threadById(thinkId);
    openMenu(el, [
      { key: 'note', label: t.noted ? '已存为笔记' : '存为笔记', run: () => handleAct('chat-note', el) },
    ]);
    return;
  }
  if (name === 'chat-mode') {
    const t = threadById(thinkId);
    t.mode = el.dataset.m;
    const md = MODES.find((x) => x.k === t.mode) || MODES[0];
    route();
    toast('已切到「' + md.t + '」· ' + md.d);
    return;
  }
  if (name === 'chat-invite') { openInvite(); return; }
  if (name === 'chat-invite-add') { addExpert(el.dataset.who, el.dataset.color, el.dataset.tag); return; }
  if (name === 'chat-open') { const i = $('#composerInput'); if (i) { i.value = el.dataset.t; i.focus(); } return; }
  if (name === 'chat-note' || name === 'note') {
    const t = threadById(thinkId);
    t.noted = true;
    route();
    toast('已存为笔记，可在知识库检索');
    return;
  }
  if (name === 'chat-toneed' || name === 'to-decision') { openNeedFromChat(thinkId); return; }
  if (name === 'need-create') { createNeedFromChat(); return; }
  if (name === 'chat-mkdc') { makeDecision(el.dataset.t); return; }
  if (name === 'pick') { togglePick(el.dataset.k, el.dataset.src); return; }
  if (name === 'pick-clear') {
    const t = threadById(thinkId);
    const prev = (t.picked || []).slice();
    if (!prev.length) return;
    confirmSheet({
      title: '清空已挑的点？', desc: `已经挑了 ${prev.length} 个点，清空后要重新挑。`,
      ok: '清空', onOk: () => {
        t.picked = [];
        route();
        toast('已清空挑选', { force: true, undo: () => { t.picked = prev; route(); } });
      },
    });
    return;
  }
  if (name === 'go-chat') { openChatForNeed(el.dataset.need || needFromHash()); return; }
  if (name === 'go-ws') { nav('#/make/' + (el.dataset.need || needFromHash())); return; }
  if (name === 'need-chat') { openChatForNeed(el.dataset.id); return; }
  if (name === 'need-copy') { copyNeed(el.dataset.id); return; }

  /* 需求工作区：对话即工作面 */
  if (name === 'need-ws') { wsAside = !wsAside; route(); return; }
  if (name === 'need-send') { sendNeedMsg(el.dataset.need || needFromHash()); return; }
  if (name === 'need-cmd') {
    const ta = $('#needInput');
    if (ta) {
      ta.value = (/[:：]$/.test(el.dataset.c) ? el.dataset.c : el.dataset.c + '：');
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    return;
  }
  if (name === 'proto-open') { nav('#/design/' + el.dataset.need); return; }
  if (name === 'nchat-goto') {
    const area = $('#needChatArea');
    if (!area) return;
    const t = area.querySelector('[data-mi="' + el.dataset.i + '"]');
    if (t) {
      t.scrollIntoView({ block: 'center' });
      t.classList.remove('msg-focus');
      void t.offsetWidth;
      t.classList.add('msg-focus');
    }
    $$('.tr-item').forEach((x) => x.classList.toggle('on', x === el));
    return;
  }
  if (name === 'dc-accept') {
    const nid = el.dataset.need;
    const nc = needChatOf(nid);
    const m = nc.msgs[+el.dataset.i];
    if (!m || m.accepted) return;
    m.accepted = true;
    let dc = needDecisions(nid);
    /* 第一次收结论时，这条需求还没有结论对象——就地建一个 */
    if (!dc) {
      const need = DB.deliverables.find((x) => x.id === nid);
      if (need && need.chat) {
        DB.decisions[need.chat] = {
          id: 'dc-' + need.chat, title: need.name + ' · 结论', version: 'v1',
          from: need.chat, updated: '刚刚',
          decided: [], rejected: [], pending: [], sources: ['对话 · 刚刚'],
        };
        dc = DB.decisions[need.chat];
      }
    }
    if (dc) {
      (m.decided || []).forEach((x) => dc.decided.push({ t: x.t, basis: x.basis || '对话 · 刚刚', from: '对话 · 增量' }));
      (m.pending || []).forEach((x) => dc.pending.push({ t: x.t, owner: '你', due: '评审前' }));
    }
    paintNeedChat(nid);
    paintNeedArt(nid);
    toast('已收进结论 · 原型会按新结论重画');
    return;
  }
  if (name === 'dc-reject') {
    const nid = el.dataset.need;
    const m = needChatOf(nid).msgs[+el.dataset.i];
    if (!m) return;
    m.rejected = true;
    paintNeedChat(nid);
    toast('先不收 · 结论不变');
    return;
  }
  if (name === 'impact-toggle') {
    const t = threadById(thinkId);
    t.impactOpen = !t.impactOpen;
    const a = $('#chatArea');
    if (a) a.innerHTML = renderThreadBody(t);
    return;
  }
  if (name === 'impact-recheck') {
    const t = threadById(thinkId);
    if (!t.impact) return;
    t.impact.at = '刚刚';
    t.impactOpen = true;
    const a = $('#chatArea');
    if (a) a.innerHTML = renderThreadBody(t);
    toast('已重新扫描：' + t.impact.items.length + ' 处需要确认');
    return;
  }
  if (name === 'impact-todo') {
    const t = threadById(thinkId);
    const it = t.impact.items[+el.dataset.i];
    const dc = DB.decisions[t.id];
    if (!it) return;
    if (!dc) { toast('这段对话还没有结论，先聊出「已定 / 还没定」再收'); return; }
    if (dc.pending.some((p) => p.t === it.t)) { toast('已经在「还没定」里了'); return; }
    dc.pending.push({ t: it.t, owner: '你', due: '评审前' });
    toast('已收进结论的「还没定」· 评审前要处理');
    return;
  }
  if (name === 'impact-use') {
    const t = threadById(thinkId);
    const it = t.impact.items[+el.dataset.i];
    const dc = DB.decisions[t.id];
    if (!it) return;
    if (!dc) { toast('先聊出结论，才能往里纳入'); return; }
    if (dc.decided.some((x) => x.t === it.t)) { toast('这条已经纳入了'); return; }
    dc.decided.push({ t: it.t, basis: '历史条款可直接沿用：' + it.fix, from: '影响面检查 · ' + it.who });
    it.acked = true;
    const a = $('#chatArea');
    if (a) a.innerHTML = renderThreadBody(t);
    toast('已纳入结论 · 沿用了历史条款');
    return;
  }
  if (name === 'impact-ok') {
    const t = threadById(thinkId);
    const it = t.impact.items[+el.dataset.i];
    if (!it) return;
    it.acked = true;
    const dc = DB.decisions[t.id];
    if (dc && !dc.rejected.some((r) => r.t === it.t)) {
      dc.rejected.push({ t: it.t, why: '已知风险，本期不改：' + it.fix });
    }
    const a = $('#chatArea');
    if (a) a.innerHTML = renderThreadBody(t);
    toast('已标记为已知 · 写进结论的「否了什么」');
    return;
  }
  /* UI 定稿 */
  if (name === 'ui-link') { openUiLink(el.dataset.need || needFromHash()); return; }
  if (name === 'ui-save') { saveUiLink(el.dataset.need || needFromHash()); return; }
  if (name === 'ui-tab') { uiTab = el.dataset.t; route(); return; }
  if (name === 'ui-zoom') {
    const dz = DB.deliverables.find((x) => x.id === needFromHash());
    if (!dz || !dz.ui) return;
    openSheet(`<h3>${esc(dz.ui.project)}</h3><p>${esc(dz.ui.ver)} · 第 ${+el.dataset.i + 1} 张画板（只读）</p>
      <div style="display:flex;justify-content:center">${uiShotSvg(null, true)}</div>
      <div style="margin-top:12px;text-align:center">
        <a class="btn btn-sm btn-primary" href="${esc(dz.ui.link)}" target="_blank" rel="noopener">在蓝湖打开</a>
      </div>`);
    return;
  }
  if (name === 'trk-pick') { uiPoint = +el.dataset.i; route(); return; }
  if (name === 'trk-gen') {
    const nid = el.dataset.need || needFromHash();
    const dn = DB.deliverables.find((x) => x.id === nid);
    if (!dn) return;
    if (!dn.ui) { toast('先关联 UI 定稿，再标埋点'); return; }
    dn.tracking = dn.tracking || { points: [] };
    dn.tracking.ready = true;
    dn.tracking.ver = dn.tracking.ver || 'v1';
    uiTab = 'trk';
    const target = '#/make/' + nid + '?tab=ui';
    if (location.hash === target) route(); else nav(target);
    toast('已生成埋点需求 ' + dn.tracking.ver + ' · ' + dn.tracking.points.length + ' 个事件');
    return;
  }
  if (name === 'trk-topkg') {
    const nid = el.dataset.need || needFromHash();
    const dp = DB.deliverables.find((x) => x.id === nid);
    if (!dp || !dp.tracking || !dp.tracking.ready) { toast('先生成埋点需求'); return; }
    nav('#/make/' + nid + '?tab=pkg');
    toast('埋点需求表已在交付包里 · 研发对着 UI 稿埋点');
    return;
  }
  /* 设计系统 */
  if (name === 'ds-open') { libGroup = 'design'; nav('#/library'); return; }
  if (name === 'ds-sync') { toast('已从蓝湖同步：v3.2 无新增规范，5 个组件有更新待确认', { force: true }); return; }
  if (name === 'ds-apply') { toast('已设为当前原型使用的设计系统', { force: true }); return; }
  if (name === 'chat-rename') { openRename(); return; }
  if (name === 'chat-rename-save') { saveRename(); return; }
  if (name === 'chat-rename-ai') { renameByAi(); return; }
  if (name === 'ref-pick') { openRefPick(el.dataset.need || needFromHash()); return; }
  if (name === 'ref-add') { addRef(el.dataset.need, el.dataset.from); return; }
  if (name === 'ref-adopt') { adoptRef(el.dataset.need, el.dataset.from, +el.dataset.i); return; }
  if (name === 'attr' || name === 'synth') {
    if (name === 'attr') { threadExtra.attribution = true; toast('裁判归因：分歧来自统计口径不同'); }
    else { threadExtra.synth = true; toast('已合成第三稿，2 处无共识留作待决策'); }
    const t = threadById(thinkId);
    const area = $('#chatArea');
    if (area) area.innerHTML = renderThreadBody(t);
    return;
  }
  if (name === 'adopt-part') {
    const t = threadById(thinkId);
    t.picked = (t.picked || []).concat(['错误提示细分 4 类（共识）', '验证码框置灰联动（来源 A+B）']);
    route();
    toast('已采纳 2 条，其余留作待决策');
    return;
  }
  if (name === 'send') { sendMsg(); return; }
  if (name.startsWith('src-')) {
    const t = threadById(thinkId);
    const s = t.drawer.sources[+name.split('-')[1]];
    if (!s) return;
    openSheet(`<h3>${esc(s.t)}</h3><p>来源 · ${s.lv} 级 · 被引用 3 次</p>
      <div style="background:#fbfbfc;border:1px solid var(--line);border-radius:8px;padding:12px;font-size:12.3px;line-height:1.8;color:var(--text-2)">
      「首屏手机号填写完成率 62%，验证码平均填写时长 18s，重复获取率 18%。」</div>
      <div style="margin-top:12px;display:flex;gap:8px">
        <button class="btn btn-sm" data-act="lib-jump">跳原文</button>
        <button class="btn btn-sm" data-act="sheet-go" data-go="#/library">在知识库展开</button></div>`);
    return;
  }
  if (name === 'branch') { toast('已切到方案一分支（另一分支保留）'); return; }

  /* 结论（长在需求里，不再是独立页面） */
  if (name === 'dc-edit') { toast('结论可编辑：文案与依据都能改，改完会影响原型抽取'); return; }
  if (name === 'dc-more') {
    openMenu(el, [
      { key: 'exp', label: '导出为 Markdown', run: () => toast('已导出 结论.md') },
      { key: 'ver', label: '查看历史版本（v1 / v2）', run: () => toast('v1 → v2：补了 2 条依据、改判 1 条') },
      { key: 'chat', label: '回到出处对话', run: () => { const d = DB.deliverables.find((x) => x.id === needFromHash()); nav('#/think/' + ((d && d.chat) || 't1')); } },
    ]);
    return;
  }
  if (name === 'sheet-go') { const g = el.dataset.go; closeSheet(); nav(g); return; }
  if (name === 'gen-proto') {
    /* 生成不再跳全屏生成页：就在需求会话里流式产出原型卡 */
    genInChat((el && el.dataset.need) || needFromHash());
    return;
  }

  /* 原型 → 定稿 / 打包（状态都记在当前这条需求上，不串台） */
  if (name === 'finalize') {
    const nid = (el && el.dataset.need) || needFromHash();
    const s = NS(nid);
    if (!s.protoReady) { toast('先生成原型'); return; }
    const gaps = DB.proto.elements.filter((e) => !e.doc).length;
    openSheet(`<h3>定稿</h3><p>定稿后原型才可生成文档、进入交付包</p>
      <div style="font-size:12.3px;line-height:1.9;color:var(--text-2)">
      · ${gaps} 处待确认仍未处理（账号锁定 / 60s 文案 / 协议文案）<br>
      · 仍可继续修改，但每次修改会记为变更项</div>
      <div style="margin-top:14px;display:flex;gap:8px">
        <button class="btn btn-primary btn-sm" data-act="finalize-ok" data-need="${nid}">确认定稿</button>
        <button class="btn btn-sm" data-act="sheet-close">再改改</button>
      </div>`);
    return;
  }
  if (name === 'finalize-ok') {
    const nid = (el && el.dataset.need) || needFromHash();
    closeSheet();
    NS(nid).protoFinal = true;
    route();
    return;
  }
  if (name === 'gen-doc') { openGenDoc(); return; }
  if (name === 'gen-doc-open') {
    closeSheet();
    NS(needFromHash()).docReady = true;
    nav('#/make/' + needFromHash() + '?tab=doc');
    return;
  }
  if (name === 'doc-check') {
    toast('查漏完成：原型有、文档没有的 2 处已列在顶部', { force: true });
    return;
  }
  if (name === 'doc-fix') { toast('已定位到缺口位置，请补充条款', { force: true }); return; }
  if (name === 'pack') {
    const nid = (el && el.dataset.need) || needFromHash();
    const s = NS(nid);
    if (!s.docReady) { toast('还需要先生成需求文档'); return; }
    s.pkgReady = true;
    route();
    return;
  }
  /* 需求详情右上角只留「归档」——导出/分享/看结论页面上已有入口，不再在菜单里重复一遍 */
  if (name === 'need-archive') {
    const nid = (el && el.dataset.need) || needFromHash();
    const d0 = DB.deliverables.find((x) => x.id === nid) || {};
    confirmSheet({
      title: '归档这条需求？',
      desc: `「${esc(d0.name || '')}」会进入只读归档，仍可在「全部」里找到，也能被别的需求引用。`,
      ok: '归档', onOk: () => {
        const d = DB.deliverables.find((x) => x.id === nid);
        if (d) { d.archived = true; d.stage = 4; }
        route();
        toast('已归档（可在「全部」里找回）', {
          force: true,
          undo: () => { const x = DB.deliverables.find((y) => y.id === nid); if (x) { x.archived = false; x.stage = 1; } route(); },
        });
      },
    });
    return;
  }

  /* 收件箱 */
  if (name === 'inbox-tochat') {
    const item = INBOX[+el.dataset.i];
    if (!item) return;
    const id = createNeed(item.t, null);
    openChatForNeed(id);
    toast('已把这条线索拉成需求 · 先聊清楚');
    return;
  }
  if (name === 'inbox-rice') { toast('已按最新公式重算 4 条 RICE'); return; }
  if (name === 'inbox-new') { openInboxNew(); return; }
  if (name === 'inbox-save') {
    const v = $('#newTitle').value.trim();
    if (!v) { toast('先写个标题'); return; }
    INBOX.unshift({ t: v, s: '手动录入', tag: '待打标', rice: 'R - · I - · C - · E -' });
    closeSheet();
    route();
    toast('已录入收件箱');
    return;
  }
  if (name.startsWith('tag-')) {
    INBOX[+name.split('-')[1]].tag = '已打标';
    route();
    toast('已打标，并给出 RICE 建议');
    return;
  }

  /* 需求列表 */
  if (name === 'make-new') { openMakeNew(); return; }
  if (name === 'make-save') {
    const v = ($('#newProj').value || '').trim() || '未命名需求';
    const id = createNeed(v, null);
    closeSheet();
    nav('#/make/' + id + '?tab=decision');
    toast('已创建 · 先开一个对话，把问题聊清楚');
    return;
  }
  if (name === 'make-save-chat') {
    const v = ($('#newProj').value || '').trim() || '登录改版（新）';
    const id = createNeed(v, 't1');
    closeSheet();
    nav('#/make/' + id + '?tab=decision');
    toast('已创建并带入「登录该不该拆成两步」的结论');
    return;
  }
  if (name.startsWith('tab-')) {
    const p = name.split('-');
    nav(`#/make/${p[1]}?tab=${p[2]}`);
    return;
  }
  if (name.startsWith('ol-')) {
    $$('.ol-item').forEach((x) => x.classList.toggle('active', x === el));
    const t = $('#cl-' + name.slice(3));
    if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (name.startsWith('diag-')) {
    const k = name.slice(5);
    if (k === 'check') {
      const cfg = DB.diagrams[diagKind];
      $('#diagHost').innerHTML = diagramSvg(diagKind);
      if (!cfg.issues.length) {
        $('#diagLegend').innerHTML = '<span style="color:var(--green)">✓ 未发现结构性缺陷</span>';
        toast('未发现结构性缺陷');
      } else {
        $('#diagLegend').innerHTML = cfg.issues.map((i) =>
          `<span style="display:flex;gap:6px;align-items:flex-start;width:100%">
            <span class="chip ${i.level === 'red' ? 'chip-red' : 'chip-amber'}">${i.level === 'red' ? '阻断' : '提醒'}</span>
            <span style="flex:1">${i.text}</span></span>`).join('')
          + `<button class="btn btn-sm" data-act="tab-d1-doc">去文档补</button>`;
        toast(`检出 ${cfg.issues.length} 处结构性缺陷`);
      }
      return;
    }
    if (k === 'export') {
      openSheet(`<h3>导出 Mermaid</h3><p>研发可直接粘进文档</p>
        <pre style="font-family:var(--mono);font-size:11.5px;background:#fbfbfc;border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;line-height:1.7">flowchart TD
  A[开始] --> B[输入手机号]
  B --> C{校验格式}
  C -->|格式正确| D[获取验证码]
  C -->|格式错误| B
  D --> E[输入验证码]
  E --> F{校验验证码}
  F -->|通过| G[登录成功]
  F -->|不通过| H[登录失败]
  H --> E</pre>
        <div style="margin-top:12px"><button class="btn btn-primary btn-sm" data-act="sheet-close">复制</button></div>`);
      return;
    }
    diagKind = k;
    $$('#diagType button').forEach((b) => b.classList.toggle('active', b.dataset.act === 'diag-' + k));
    $('#diagHost').innerHTML = diagramSvg(k);
    $('#diagLegend').innerHTML = '<span>与原型同源 · 改图即改原型</span><span style="color:var(--text-3)">点击「逻辑校验」检查不可达状态 / 无终止路径 / 缺异常分支</span>';
    return;
  }

  /* 画布 */
  if (name === 'cv-ai-open') {
    cv.aiOpen = true;
    if (cv.el) {
      const nm = (DB.proto.elements.find((e) => e.id === cv.el) || {}).name || '元素';
      CVCHAT.push({ role: 'ai', text: '正在修改「' + esc(nm) + '」，说吧。' });
    }
    paintDock(); bindAiInputs();
    return;
  }
  if (name === 'cv-ai-close') { cv.aiOpen = false; paintDock(); return; }
  if (name === 'cv-ai-chip') { const i = $('#cvAi'); if (i) { i.value = el.dataset.t; i.focus(); } return; }
  if (name === 'cv-ai-send') { cvAiSend(); return; }
  if (name.startsWith('fid-')) {
    cv.fidelity = name.slice(4);
    route();
    toast('切换到 ' + cv.fidelity + (cv.fidelity === 'L1' ? '（仅内部讨论）' : cv.fidelity === 'L3' ? '（可点击验证）' : '（默认，可交付）'));
    return;
  }
  /* 画布「···」：把演示型能力和低频动作收进来，主工具栏只留每天要用的 */
  if (name === 'cv-more') {
    const hasB = !!cv.branch;
    openMenu(el, [
      { key: 'regen', label: '重新生成原型', run: () => genInChat(needFromHash()) },
      { key: 'export', label: '导出交付物', run: () => handleAct('cv-export', el) },
      { key: 'log', label: '变更记录', run: () => handleAct('cv-log', el) },
      '-',
      { key: 'test', label: '测一测（实验）', run: () => handleAct('cv-test', el) },
      hasB
        ? { key: 'merge', label: cv.onBranch ? '合并分支 B 进主稿' : '切到分支 B', run: () => handleAct(cv.onBranch ? 'cv-branch-merge' : 'cv-branch-toggle', el) }
        : { key: 'branch', label: '开分支试稿（实验）', run: () => handleAct('cv-branch-new', el) },
      hasB ? { key: 'drop', label: '丢弃分支 B', run: () => handleAct('cv-branch-drop', el) } : '-',
      { key: 'sketch', label: '手绘转正（实验）', run: () => handleAct('cv-sketch', el) },
    ]);
    return;
  }
  if (name === 'cv-regen') { genInChat(needFromHash()); return; }
  if (name === 'cv-export') {
    openMenu(el, [
      { key: 'dsl', label: '设计 DSL (JSON)', run: () => toast('已导出 design.json') },
      { key: 'html', label: '可运行 HTML', run: () => toast('已导出（标注「参考实现」）') },
      { key: 'png', label: 'PNG / PDF (2x)', run: () => toast('已导出 2x 截图') },
      { key: 'figma', label: 'Figma（可用时）', run: () => toast('Figma 不可用，已降级为 HTML') },
    ]);
    return;
  }
  if (name === 'cv-view-gap') { cv.rt = 'map'; paintRt(); toast('右栏已列出 3 个未描述元素'); return; }
  if (name === 'cv-log') {
    const list = DB.state.changes.length ? DB.state.changes : DB.changeSeed;
    openSheet(`<h3>变更记录</h3><p>共 ${list.length} 项 · 生成文档时会全量带入</p>
      ${list.map((c) => `<div class="log-item"><span class="log-kind k${c.kind}">${c.kind}</span>
        <div class="log-main"><div>${esc(c.t)}</div><div class="log-meta">${c.scope} · ${c.by} · ${c.time}</div></div></div>`).join('')}`);
    return;
  }
  if (name.startsWith('cv-page-')) { cv.page = +name.slice(8); cv.el = null; route(); return; }
  if (name.startsWith('cv-el-')) {
    const prev = cv.el;
    cv.el = name.slice(6);
    cv.rt = 'map';
    if (cv.page !== 0) toast('该元素在第 1 屏（登录页），右栏已显示它的文档对照');
    paintRt(); paintMock();
    if (cv.el && cv.el !== prev) {
      const nm = (DB.proto.elements.find((e) => e.id === cv.el) || {}).name || '元素';
      cv.aiOpen = true;
      CVCHAT.push({ role: 'ai', text: '选中了「' + esc(nm) + '」，想怎么改？可以直接说颜色、圆角、文案或状态。' });
    }
    paintDock(); bindAiInputs();
    return;
  }
  if (name.startsWith('cv-state-')) { cv.state = name.slice(9); route(); return; }
  if (name.startsWith('cv-rt-')) { cv.rt = name.slice(6); paintRt(); return; }
  if (name.startsWith('cv-color-')) {
    const c = '#' + name.slice(9);
    if (cv.branch && cv.onBranch) {
      cv.branch.color = c;
      paintMock();
      toast('分支 B 已改主色（主稿未动）');
    } else {
      cv.color = c;
      DB.state.changes.unshift({
        id: 'c' + Date.now(), t: '主色改为 ' + cv.color, kind: '视觉', scope: DB.proto.pages[cv.page], time: '刚刚', by: '你',
      });
      paintMock(); paintRt();
      toast('已改主色，并记一条变更');
    }
    return;
  }

  /* ① 测一测 · 可用性测试（Quant-UX 式） */
  if (name === 'cv-test') {
    const u = DB.usertest;
    openSheet(`<h3>测一测 · 可用性测试</h3>
      <p>把原型链接发出去就行——点击热力图、完成率、卡点路径自动回收。<b>原型好不好用，数据说了算。</b></p>
      <div class="ut-grid">
        <div>
          <div class="rt-h">任务完成情况</div>
          <div style="font-size:12.3px;color:var(--text-2);margin:6px 0 10px">任务：「${u.task}」· ${u.users} 名用户 · 平均 ${u.avgTime}</div>
          <div class="ut-bar"><i style="width:${u.done / u.users * 100}%"></i></div>
          <div style="font-size:12.5px;margin-top:6px">完成率 <b style="color:var(--green)">${u.done}/${u.users}</b>（80%）</div>
          <div class="rt-h" style="margin-top:14px">A/B（用的是画布上的分支 B）</div>
          ${[u.ab.b, u.ab.a].map((x) => `
            <div style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:12px">
              <span style="width:118px;color:var(--text-2)">${x.name}</span>
              <div class="ut-bar" style="flex:1"><i style="width:${x.rate}%"></i></div>
              <b>${x.rate}%</b></div>`).join('')}
          <div style="font-size:11px;color:var(--text-3);margin-top:6px">分支 B 完成率高 5pt——合并前先让数据说话</div>
        </div>
        <div>
          <div class="rt-h">点击热力图（登录页）</div>
          <div class="ut-phone">
            <div style="height:8px;width:34px;background:#e4e7e9;border-radius:3px;margin-bottom:9px"></div>
            <div style="height:15px;background:#f2f4f5;border-radius:4px;margin-bottom:7px"></div>
            <div style="height:15px;background:#f2f4f5;border-radius:4px;margin-bottom:16px"></div>
            <div style="height:17px;background:#f7f8f9;border-radius:4px;margin-bottom:10px"></div>
            <div style="height:17px;background:#f7f8f9;border-radius:4px;margin-bottom:18px"></div>
            <div style="height:19px;background:#5b5bea;border-radius:5px"></div>
            ${u.heats.map((h) => `<span class="heat" style="left:calc(${h.x}% - ${h.r}px);top:calc(${h.y}% - ${h.r}px);width:${h.r * 2}px;height:${h.r * 2}px;background:rgba(224,82,82,${h.o})"></span>`).join('')}
          </div>
          <div style="font-size:11px;color:var(--text-3);margin-top:6px">越红 = 点得越集中 · 没被点到的地方要想想为什么</div>
        </div>
      </div>
      <div class="rt-h">卡点（自动从行为里挖出来）</div>
      ${u.stuck.map((s) => `
        <div class="pkg-issue"><span class="chip ${s.lv === 'red' ? 'chip-red' : 'chip-amber'}">${s.lv === 'red' ? '卡点' : '提醒'}</span>
          <span style="flex:1">${s.t}<br><span style="color:var(--text-3);font-size:11.5px">建议：${s.fix}</span></span></div>`).join('')}
      <div style="margin-top:14px;display:flex;gap:8px">
        <button class="btn btn-primary btn-sm" data-act="ut-tochange">把卡点转成变更项</button>
        <button class="btn btn-sm" data-act="sheet-close">关闭</button>
      </div>`);
    return;
  }
  if (name === 'ut-tochange') {
    DB.usertest.stuck.forEach((s) => DB.state.changes.unshift({
      id: 'c' + Date.now() + s.lv, t: '可用性测试：' + s.fix, kind: '交互',
      scope: '来自可用性测试', time: '刚刚', by: '测试',
    }));
    closeSheet();
    route();
    toast('已转成 ' + DB.usertest.stuck.length + ' 条变更项，可在变更记录里看到');
    return;
  }

  /* ② 开分支试稿（Onlook 式平行宇宙） */
  if (name === 'cv-branch-new') {
    cv.branch = { color: '#25a97a', radius: 15 };
    cv.onBranch = true;
    route();
    toast('已开分支「试稿 B」：主稿不会被动，随便改');
    return;
  }
  if (name === 'cv-branch-toggle') {
    cv.onBranch = !cv.onBranch;
    route();
    toast(cv.onBranch ? '切到分支 B（青绿 · 大圆角试稿）' : '切回主稿——分支 B 仍然保留');
    return;
  }
  if (name === 'cv-branch-merge') {
    if (!cv.onBranch) { toast('先切到分支 B，确认效果后再合并'); return; }
    cv.color = cv.branch.color;
    cv.radius = cv.branch.radius;
    DB.state.changes.unshift({
      id: 'c' + Date.now(), t: '合并分支 B：主色青绿 · 圆角 15px', kind: '视觉',
      scope: '登录页 · 全局', time: '刚刚', by: '你',
    });
    cv.branch = null; cv.onBranch = false;
    route();
    toast('分支 B 已合并进主稿，并记一条变更');
    return;
  }
  if (name === 'cv-branch-drop') {
    if (!cv.branch) return;
    confirmSheet({
      title: '丢弃分支 B？', desc: '分支里的改动会全部丢掉，主稿从头到尾没被动过。',
      ok: '丢弃', onOk: () => {
        const prev = cv.branch;
        cv.branch = null; cv.onBranch = false;
        route();
        toast('已丢弃分支 B', { force: true, undo: () => { cv.branch = prev; route(); } });
      },
    });
    return;
  }

  /* ③ 手绘转正（tldraw Make Real 式） */
  if (name === 'cv-sketch') {
    cv.sketchOn = !cv.sketchOn;
    route();
    if (cv.sketchOn) toast('手绘模式：画一笔，点「转正」交给 AI');
    return;
  }
  if (name === 'cv-sketch-cancel') { cv.sketchOn = false; route(); return; }
  if (name === 'cv-sketch-ok') {
    cv.sketchOn = false; cv.sketchDone = true;
    if (!DB.proto.elements.find((e) => e.id === 'el-sketch')) {
      DB.proto.elements.push({ id: 'el-sketch', name: '游客登录（手绘转正）', doc: null, note: '手绘转正，文档未描述' });
    }
    DB.state.changes.unshift({
      id: 'c' + Date.now(), t: '手绘转正：新增「游客登录」组件', kind: '功能',
      scope: '登录页', time: '刚刚', by: '你',
    });
    route();
    toast('✦ 已转正「游客登录」——它暂无文档来源，已自动记为文档缺口');
    return;
  }

  /* ④ 交付包 MCP 直读（Penpot 式开放设计稿） */
  if (name === 'pkg-mcp') {
    openSheet(`<h3>研发 Agent 接入配置</h3><p>研发的 AI 助手加这段配置，即可直读交付包里的原型 DSL 与状态清单</p>
      <pre style="font-family:var(--mono);font-size:11.5px;background:#fbfbfc;border:1px solid var(--line);border-radius:8px;padding:12px;overflow:auto;line-height:1.7">{
  "mcpServers": {
    "pm-workbench": {
      "url": "http://内网网关:7456/mcp",
      "auth": "用户身份代理（沿用药仓权限）"
    }
  }
}</pre>
      <div style="font-size:11.5px;color:var(--text-3);margin-top:8px">
        权限跟随研发本人在工作台的可见范围；agent 只读，写操作需 PM 授权。</div>
      <div style="margin-top:12px"><button class="btn btn-primary btn-sm" data-act="sheet-close">已复制</button></div>`);
    return;
  }

  /* 资料 */
  if (name.startsWith('lib-group-')) { libGroup = name.slice(10); route(); return; }
  if (name === 'lib-type-all') { libType = ''; route(); return; }
  if (name.startsWith('lib-type-')) {
    const t = name.slice(9);
    libType = libType === t ? '' : t;
    route();
    return;
  }
  if (name === 'lib-newkb') {
    openSheet(`<h3>新建知识库</h3>
      <p>一个业务线一个库：资料按库归属，检索、授权、引用都按库走</p>
      <input class="input-t" id="kbName" style="max-width:100%;margin-bottom:8px" placeholder="知识库名称，例如「两融业务」">
      <input class="input-t" id="kbOwner" style="max-width:100%;margin-bottom:8px" placeholder="负责人（默认你自己）">
      <input class="input-t" id="kbDesc" style="max-width:100%;margin-bottom:10px" placeholder="一句话说明这个库放什么">
      <div style="font-size:11.5px;color:var(--text-3);margin-bottom:12px">
        默认密级 L2 · 库里再按「业务条款 / 指标口径 / 竞品事实 / 用户证据」分类</div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-primary btn-sm" data-act="lib-kb-create">创建知识库</button>
        <button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
    return;
  }
  if (name === 'lib-kb-create') {
    const nm = (($('#kbName') || {}).value || '').trim() || '未命名业务线';
    const ow = (($('#kbOwner') || {}).value || '').trim() || '小江';
    const ds = (($('#kbDesc') || {}).value || '').trim() || '新建，还没有说明';
    const k = 'kb' + String(Date.now()).slice(-6);
    DB.library.biz.push({ k, t: nm, owner: ow, desc: ds });
    closeSheet();
    libGroup = k; libType = '';
    route();
    toast(`已创建「${nm}」，还没有资料——接入飞书空间或上传即可`, { force: true });
    return;
  }
  if (name === 'lib-jump') { toast('已打开飞书原文对应段落（内网网关）'); return; }
  if (name === 'lib-refs') {
    openSheet(`<h3>引用关系</h3><p>这条资料被 3 处引用</p>
      <div style="font-size:12.3px;line-height:2;color:var(--text-2)">
      · 结论 #1（62% 首屏填完手机号）<br>
      · 原型 · 验证码 60s<br>
      · 需求文档 · 3.2 验证码</div>
      <div style="margin-top:12px"><button class="btn btn-sm" data-go="#/make/d1?tab=decision">打开结论</button></div>`);
    return;
  }
  if (name === 'lib-recalc') {
    const id = el.dataset.lid;
    const it = DB.library.items.find((x) => x.id === id);
    if (it) it.stale = false;
    route();
    toast('已重算依赖该来源的 2 条结论，1 条有变化', { force: true });
    return;
  }
  if (name === 'lib-upload') {
    openSheet(`<h3>上传文件</h3><p>支持 PDF / Word / Excel / PPT / Markdown，单文件 ≤50MB</p>
      <div style="border:1px dashed var(--line);border-radius:10px;padding:26px;text-align:center;color:var(--text-3);font-size:12.3px">
        把文件拖到这里，或点击选择</div>
      <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">完成</button></div>`);
    return;
  }
  if (name === 'lib-connect') {
    openSheet(`<h3>接入数据源</h3><p>已接入 1 个连接器</p>
      <div class="pkg-item" style="margin-bottom:8px"><h4>✓ 飞书（私有化部署）</h4><p>轮询 3 分钟 · 产品空间 820 份 · 用户身份代理</p></div>
      <div class="pkg-item" style="margin-bottom:8px"><h4>○ 多维表格</h4><p>可作为需求池载体（单向发布）</p></div>
      <div class="pkg-item"><h4>○ MCP 连接器</h4><p>画图 / 数据查询等，按 manifest 配置</p></div>
      <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">关闭</button></div>`);
    return;
  }

  /* 工具台 */
  if (name === 'tool-manage') { openToolManage(); return; }
  if (name.startsWith('tool-install-')) {
    const k = name.slice(13);
    const t = MORE_TOOLS.find((x) => x.k === k);
    closeSheet();
    toast(`「${t ? t.n : '插件'}」已加入工具台（演示版只实现流程图与思维导图）`, { force: true });
    return;
  }
  if (name.startsWith('tool-add-')) { fcAddNode(name.slice(9)); return; }
  if (name === 'tool-layout') { fcLayout(); toast('已按连线分层整理'); return; }
  if (name === 'tool-fit') { if (MM) mmDraw(); return; }
  if (name === 'tool-clear') {
    if (location.hash.includes('/tool/mind')) {
      MM = { root: { id: 'm1', text: '中心主题', open: true, children: [] }, sel: 'm1', seq: 2 };
      mmDraw();
      toast('已清空 · 双击节点改文案，Tab 加子节点');
    } else {
      FC = { nodes: [], edges: [], sel: null, seq: 1 };
      fcDraw();
      toast('已清空 · 从左侧拖一种节点进来');
    }
    return;
  }
  if (name === 'tool-save') {
    toast('已保存为「登录改版 · 流程图 v1」，研发可直接打开', { force: true });
    return;
  }

  /* 设置 */
  if (name.startsWith('set-')) { setSec = name.slice(4); refreshSet(); return; }
  if (name === 'st-ping') { toast('连接正常 · 延迟 42ms'); return; }
  if (name === 'st-add-provider') {
    openSheet(`<h3>添加供应商</h3><p>走 OpenAI 兼容协议</p>
      <input class="input-t" style="max-width:100%;margin-bottom:8px" placeholder="Base URL">
      <input class="input-t" style="max-width:100%;margin-bottom:12px" placeholder="API Key">
      <button class="btn btn-primary btn-sm" data-act="sheet-close">保存并测试</button>`);
    return;
  }
  if (name === 'st-words') {
    openSheet(`<h3>红线词表</h3><p>42 条 · 命中即阻断云端发送</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${['身份证', '银行卡', '合同金额', '客户名单', '手机号', '未公开财报'].map((w) => `<span class="chip chip-red">${w}</span>`).join('')}
      </div>
      <div style="margin-top:14px"><button class="btn btn-sm" data-act="sheet-close">关闭</button></div>`);
    return;
  }
  if (name === 'st-audit') {
    openSheet(`<h3>审计流水</h3><p>今日 18 条跨级使用</p>
      <div style="font-size:12px;font-family:var(--mono);line-height:2;color:var(--text-2)">
      14:02 · L3 · 支付流程 PRD → 私有模型（已降级）<br>
      11:40 · L2 · 登录改版 → 云端模型<br>
      09:12 · L4 · 客服工单（脱敏后）→ 云端模型</div>
      <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">导出 CSV</button></div>`);
    return;
  }
  if (name === 'st-retry') {
    el.disabled = true;
    el.textContent = '重连中…';
    setTimeout(() => { el.textContent = '已连接'; toast('飞书已重连，下次同步 3 分钟后', { force: true }); }, 1200);
    return;
  }
  if (name === 'st-export') { toast('已开始打包，完成后可下载（MD + JSON）', { force: true }); return; }
  if (name === 'st-delete') {
    confirmSheet({
      title: '清理 30 天前的归档？',
      desc: '共 12 项。执行后进入软删队列，30 天内仍可恢复。',
      ok: '清理', onOk: () => toast('已清理 12 项归档（不物理删除，30 天内可恢复）', { force: true }),
    });
    return;
  }

  /* 分享 */
  if (name === 'share-download') {
    if (!NS(needFromHash()).pkgReady) { toast('当前是探索稿快照，不能下载交付包'); return; }
    toast('已下载交付包 zip', { force: true });
    return;
  }
  if (name === 'share-annotate') { toast('点击稿子任意位置即可留言（原型演示）'); return; }
  if (name === 'share-comment') {
    openSheet(`<h3>写留言</h3><p>研发留言可直接转为变更项，回到原型继续改</p>
      <input class="input-t" id="cmtInput" style="max-width:100%" placeholder="例如：没写清验证码过期后怎么返回">
      <div style="margin-top:12px;display:flex;gap:8px">
        <button class="btn btn-primary btn-sm" data-act="share-cmt-save">提交并转变更项</button>
        <button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
    return;
  }
  if (name === 'share-cmt-save') {
    const v = $('#cmtInput').value.trim() || '研发留言';
    DB.state.changes.unshift({ id: 'c' + Date.now(), t: '研发留言：' + v, kind: '交互', scope: '来自评审链接', time: '刚刚', by: '研发' });
    closeSheet();
    route();
    toast('已转为变更项，可在原型的「变更记录」里看到');
    return;
  }

  console.warn('[动作已注册但没有 return]', name);
}

/* ---------- 弹层表单 ---------- */
function openInboxNew() {
  openSheet(`<h3>录入需求</h3><p>一句话也行，系统会补全字段</p>
    <input class="input-t" id="newTitle" style="max-width:100%" placeholder="例如：退款按钮重复提交">
    <div style="margin-top:12px;display:flex;gap:8px">
      <button class="btn btn-primary btn-sm" data-act="inbox-save">保存</button>
      <button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
}
function openMakeNew() {
  openSheet(`<h3>新建需求</h3><p>需求是这里唯一的实体：结论、原型、文档、交付包都挂在它下面。选一种开始 ↓</p>
    <input class="input-t" id="newProj" style="max-width:100%;margin-bottom:10px" placeholder="需求标题，例如：登录验证码收不到">
    <div class="src-pick">
      <div class="sp-item act" data-act="make-save">
        <span class="sp-go">创建 →</span>
        <b>① 空白需求 · 从聊需求开始</b>
        <span>进去先开一个对话，把「要解决什么、不做什么」聊清楚，再生成结论和原型——避免拿一段模糊想法直接画页面</span>
      </div>
      <div class="sp-item act" data-act="make-save-chat">
        <span class="sp-go">创建 →</span>
        <b>② 带入已有结论 · 马上能出原型</b>
        <span>把对话「登录该不该拆成两步」的 5 条结论一起带过来，创建后直接点「生成原型」走完整条流水线</span>
      </div>
    </div>
    <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
}

/* ---------- 需求 / 会话：新建与串联 ---------- */
function createNeed(title, chat) {
  let n = 4;
  while (DB.deliverables.find((x) => x.id === 'd' + n)) n++;
  const id = 'd' + n;
  DB.deliverables.unshift({
    id, name: title, stage: 0, owner: '小江', updated: '刚刚',
    decision: null, chat: chat || null, protoPages: 0, gapCount: 0,
  });
  NS(id);
  if (chat && DB.threads[chat]) {
    DB.threads[chat].needId = id;
    DB.threads[chat].status = 'done';
  }
  return id;
}

function newChatFor(need) {
  let n = 1;
  while (DB.threads['tn' + n]) n++;
  const id = 'tn' + n;
  DB.threads[id] = JSON.parse(JSON.stringify(DB.threads.t0));
  Object.assign(DB.threads[id], {
    id,
    title: need ? need.name : '新对话',
    needId: need ? need.id : null,
    updated: '刚刚',
    group: '今天',
    status: 'open',
    fresh: true,
  });
  DB.threadOrder.unshift(id);
  return id;
}

/* 新建对话：直接给一个空对话，模式在输入框上方随时能换——不用先过一层弹层 */
function createChatDirect() {
  const id = newChatFor(null);
  DB.threads[id].mode = 'solo';
  return id;
}

/* 专家池：弹层里内联展开，不再用「弹层里开弹层」的方式覆盖掉参与者列表 */
const EXPERT_POOL = [
  { who: '用户研究', tag: '研', color: '#3370ff', d: '从访谈与行为数据里挑证据' },
  { who: '交互设计', tag: '设', color: '#6b6b6b', d: '管流程、状态与可用性' },
  { who: '研发', tag: '研', color: '#25a97a', d: '算成本、说能不能做' },
  { who: '数据', tag: '数', color: '#0f8f8f', d: '拿口径与指标说话' },
  { who: '安全合规', tag: '合', color: '#c47c07', d: '盯风险、锁定与脱敏' },
  { who: '客服', tag: '客', color: '#e05252', d: '真实客诉长什么样' },
];
function expertPoolHtml() {
  return EXPERT_POOL.map((p) => `<div class="inv-item">
    <span class="part-av" style="background:${p.color}1a;color:${p.color}">${p.tag}</span>
    <div style="flex:1"><b>${p.who}</b><div class="inv-d">${p.d}</div></div>
    <button class="btn btn-sm" data-act="chat-invite-add" data-who="${p.who}" data-tag="${p.tag}" data-color="${p.color}">加入</button>
  </div>`).join('');
}

function openMembers() {
  const t = threadById(thinkId);
  const ps = participantList(t);
  openSheet(`<h3>参与者 <span class="chip chip-gray">${ps.length} 位</span></h3>
    <p>${modeName(t.mode)} · 谁来说话由模式决定，换模式就换人</p>
    ${ps.map((p) => `<div class="part-item">
      <span class="part-av" style="background:${p.color}1a;color:${p.color}">${esc(String(p.who).slice(0, 1))}</span>
      <div class="part-main"><b>${esc(p.who)}</b><span>${esc(p.tag)}</span></div></div>`).join('')}
    <div class="part-cost">本轮 ${ps.length} 个参与者 · 已用 ¥1.4 · 预算 42%</div>
    <div id="membersInvite" hidden style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
      <div class="hint" style="margin-bottom:6px">每位专家只从自己的专业说话，主持人负责收敛</div>
      ${expertPoolHtml()}
    </div>
    <div style="margin-top:12px;display:flex;gap:8px">
      <button class="btn btn-sm btn-primary" data-act="members-invite-toggle">＋ 邀请专家</button>
      <button class="btn btn-sm" data-act="sheet-close">关闭</button></div>`);
}

function openChatForNeed(nid) {
  const need = DB.deliverables.find((x) => x.id === nid);
  if (!need) return;
  if (need.chat && DB.threads[need.chat]) { nav('#/think/' + need.chat); return; }
  const id = newChatFor(need);
  need.chat = id;
  nav('#/think/' + id);
  toast('已开一个挂在「' + need.name + '」上的对话');
}

function copyNeed(id) {
  const src = DB.deliverables.find((x) => x.id === id);
  if (!src) return;
  const nid = createNeed(src.name + '（复刻）', src.chat || null);
  nav('#/make/' + nid + '?tab=decision');
  toast('已复刻成新需求 · 从结论往下重新走一遍');
}

function openInvite() {
  openSheet(`<h3>邀请谁进群</h3><p>每位专家只从自己的专业说话，不重复别人的话；主持人负责收敛</p>
    ${expertPoolHtml()}
    <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">关闭</button></div>`);
}

function addExpert(who, color, tag) {
  const t = threadById(thinkId);
  t.participants = t.participants || [];
  t.invited = t.invited || [];
  if (t.invited.some((p) => p.who === who) || (t.panel || []).some((m) => m.who === who)) {
    toast(who + ' 已经在群里了');
    return;
  }
  t.invited.push({ who, tag, color });
  t.panel = t.panel || [];
  t.panel.push({
    role: 'ai', who, tag, color,
    text: '（刚进群，先看了你们的结论）我这边只补一句：这件事真正的约束不在界面，而在<b>上线后的可验证性</b>——建议先定一个能观测的指标，再决定做多重。',
    suggest: '为本期定一个可观测指标，作为验收依据',
  });
  t.mode = 'panel';
  closeSheet();
  route();
  toast(who + ' 已加入，并从一个新角度补了一句');
}

function makeDecision(tid) {
  const tpl = DB.decisionTemplates[tid];
  if (!tpl) { toast('这轮对话还没形成结论，继续聊或换「辩论」压一轮'); return; }
  DB.decisions[tid] = JSON.parse(JSON.stringify(tpl));
  const t = threadById(tid);
  t.status = 'done';
  const need = DB.deliverables.find((x) => x.chat === tid);
  if (need) { need.decision = tid; need.stage = Math.max(need.stage, 1); }
  route();
  toast('已生成结论：' + tpl.decided.length + ' 条已定 / ' + tpl.pending.length + ' 条待定');
}

function togglePick(k, src) {
  if (!k) return;
  const t = threadById(thinkId);
  t.picked = t.picked || [];
  const i = t.picked.indexOf(k);
  if (i >= 0) t.picked.splice(i, 1); else t.picked.push(k);
  const area = $('#chatArea');
  if (area) area.innerHTML = renderThreadBody(t);
  const ph = $('#pickedHost');
  if (ph) ph.innerHTML = (t.mode === 'compare' || t.picked.length) ? pickedBar(t) : '';
  toast(i >= 0 ? '已取消这个点' : '已收进 · 共 ' + t.picked.length + ' 个点（来自 ' + (src || '对话') + '）');
}

let pendingChat = 't1';
function openNeedFromChat(tid) {
  const t = threadById(tid);
  const dc = DB.decisions[tid];
  const picked = t.picked || [];
  if (!dc && !picked.length) {
    toast('这段对话还没有结论——先聊出「已定 / 否掉 / 还没定」再生成');
    return;
  }
  pendingChat = tid;
  const exist = DB.deliverables.find((x) => x.chat === tid);
  openSheet(`<h3>生成需求</h3>
    <p>会新建一条需求记录，「结论」跟着需求走——不再是一个单独的门和一张单独的卡</p>
    <input class="input-t" id="needTitle" style="max-width:100%;margin-bottom:10px" value="${esc(t.title.replace(/？|\?$/, ''))}">
    <div class="need-src">
      <div class="ns-row"><span>来源对话</span><b>${esc(t.title)}</b></div>
      <div class="ns-row"><span>已定结论</span><b>${dc ? dc.decided.length : 0} 条</b></div>
      <div class="ns-row"><span>否掉</span><b>${dc ? dc.rejected.length : 0} 条</b></div>
      <div class="ns-row"><span>还没定</span><b>${dc ? dc.pending.length : 0} 条（会带进原型标待决策）</b></div>
      ${picked.length ? `<div class="ns-row"><span>你挑中的点</span><b>${picked.length} 个</b></div>` : ''}
    </div>
    ${exist ? `<div class="rt-warn amber" style="margin-top:10px">这个对话已经生成过需求「${esc(exist.name)}」，再生成会多一条并列的需求。</div>` : ''}
    <div style="margin-top:14px;display:flex;gap:8px">
      <button class="btn btn-primary btn-sm" data-act="need-create">创建需求</button>
      <button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
}

function createNeedFromChat() {
  const title = ($('#needTitle').value || '').trim() || '未命名需求';
  const t = threadById(pendingChat);
  const id = createNeed(title, pendingChat);
  t.needId = id;
  t.status = 'done';
  closeSheet();
  nav('#/make/' + id + '?tab=decision');
  toast('已生成需求 · 结论就在这条需求里，下一步：生成原型');
}

/* ---------- UI 定稿：关联蓝湖链接 ---------- */
function openUiLink(nid) {
  const need = DB.deliverables.find((x) => x.id === nid);
  if (!need) return;
  const ui = need.ui || {
    link: 'https://lanhuapp.com/link/#/invite?sid=',
    project: need.name, owner: '杨烨宇', team: '🏆华西证券开发设计的团队',
    from: '20261029', to: '20261112', shots: 3,
  };
  openSheet(`<h3>关联 UI 定稿</h3><p>把蓝湖分享信息贴进来：链接、有效期、分享人会记在这条需求上，过期前提醒你</p>
    <div class="fld"><span>蓝湖链接</span>
      <input class="input-t" id="uiUrl" style="max-width:100%" value="${esc(ui.link)}" placeholder="https://lanhuapp.com/link/#/invite?sid=..."></div>
    <div class="fld"><span>所属项目</span>
      <input class="input-t" id="uiProject" style="max-width:100%" value="${esc(ui.project)}"></div>
    <div class="fld-2">
      <div class="fld"><span>分享人</span><input class="input-t" id="uiOwner" value="${esc(ui.owner || '')}"></div>
      <div class="fld"><span>画板数</span><input class="input-t" id="uiShots" value="${ui.shots || 3}"></div>
    </div>
    <div class="fld-2">
      <div class="fld"><span>有效期起</span><input class="input-t" id="uiFrom" value="${esc(ui.from)}"></div>
      <div class="fld"><span>有效期止</span><input class="input-t" id="uiTo" value="${esc(ui.to)}"></div>
    </div>
    <div class="rt-warn amber" style="margin-top:10px">你贴的是<b>团队邀请链接</b>（含 sid）：过期后整个团队都打不开。正式交付建议换成本项目画板的直链。</div>
    <div style="margin-top:12px;display:flex;gap:8px">
      <button class="btn btn-primary btn-sm" data-act="ui-save" data-need="${nid}">保存并关联</button>
      <button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
}
function saveUiLink(nid) {
  const need = DB.deliverables.find((x) => x.id === nid);
  if (!need) return;
  const url = (($('#uiUrl') || {}).value || '').trim();
  if (!url) { toast('链接不能为空'); return; }
  const sid = (url.match(/sid=([\w-]+)/) || [])[1] || '';
  const oldVer = need.ui && need.ui.ver ? +(need.ui.ver.replace(/\D/g, '') || 1) : 0;
  need.ui = {
    link: url,
    sid,
    project: (($('#uiProject') || {}).value || '').trim() || need.name,
    owner: (($('#uiOwner') || {}).value || '').trim(),
    team: (need.ui && need.ui.team) || '🏆华西证券开发设计的团队',
    from: (($('#uiFrom') || {}).value || '').trim(),
    to: (($('#uiTo') || {}).value || '').trim(),
    ver: 'UI 定稿 v' + (oldVer + 1),
    at: '刚刚',
    shots: +(($('#uiShots') || {}).value || 3),
    note: '这是团队邀请链接；正式交付建议换成本项目画板的直链，避免过期后打不开。',
  };
  closeSheet();
  uiTab = 'shots';
  const target = '#/make/' + nid + '?tab=ui';
  if (location.hash === target) route(); else nav(target);
  toast('已关联 ' + need.ui.ver + (sid ? ' · sid ' + sid : ''));
}

/* ---------- 会话命名 ---------- */
function paintTitleInPlace(t) {
  const h1 = $('#app .page-title');
  if (h1 && h1.childNodes[0]) h1.childNodes[0].nodeValue = t.title;
  if (h1) {
    const chip = h1.querySelector('.ai-name');
    const pencil = h1.querySelector('.icon-btn');
    if (t.named && !chip) {
      const s = document.createElement('span');
      s.className = 'ai-name';
      s.title = '这个标题是 AI 起的，可以改';
      s.textContent = '✦ AI 命名';
      h1.insertBefore(s, pencil);
    } else if (!t.named && chip) chip.remove();
  }
  const cb = $('#app .crumb b');
  if (cb) cb.textContent = t.title;
}
function openRename() {
  const t = threadById(thinkId);
  openSheet(`<h3>重命名对话</h3><p>标题会出现在左侧列表和标签页上，8~14 字最好认</p>
    <input class="input-t" id="chatTitle" style="max-width:100%;margin-bottom:8px" value="${esc(t.title)}">
    <div class="hint" style="margin-bottom:12px">${t.named ? '当前标题是 <b>AI 起的</b>（✎ 随时可改）' : '当前标题是手动命名'}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary btn-sm" data-act="chat-rename-save">保存</button>
      <button class="btn btn-sm" data-act="chat-rename-ai">✦ 让 AI 重新起名</button>
      <button class="btn btn-sm" data-act="sheet-close">取消</button></div>`);
}
function saveRename() {
  const t = threadById(thinkId);
  const v = ($('#chatTitle').value || '').trim();
  if (!v) { toast('标题不能为空'); return; }
  t.title = v;
  t.named = false;
  closeSheet();
  route();
  toast('已重命名');
}
function renameByAi() {
  const t = threadById(thinkId);
  t.title = aiTitle(lastUserText(t) || t.question || t.title, t.title);
  t.named = true;
  closeSheet();
  route();
  toast('AI 重新起名：' + t.title);
}

/* ---------- 历史需求引用 ---------- */
function openRefPick(nid) {
  const need = DB.deliverables.find((x) => x.id === nid);
  if (!need) return;
  const cands = DB.deliverables.filter((x) => x.archived && x.id !== nid && !(need.refs || []).includes(x.id));
  openSheet(`<h3>引用历史需求</h3><p>引用后可以逐条沿用它的结论；它会出现在这条需求的「历史参考」里，归档需求那边也能反查到「被谁引用」</p>
    ${cands.length ? cands.map((c) => {
      const a = c.archive || {};
      return `<div class="inv-item">
        <div style="flex:1"><b>${esc(c.name)}</b>
          <div class="inv-d">${esc(a.at || '')} 交付 · ${a.pages || 0} 屏 · ${(a.decided || []).length} 条可沿用结论</div></div>
        <button class="btn btn-sm" data-act="ref-add" data-need="${nid}" data-from="${c.id}">引用</button></div>`;
    }).join('') : '<div class="ref-empty" style="padding:8px 0">没有可引用的归档需求了</div>'}
    <div style="margin-top:12px"><button class="btn btn-sm" data-act="sheet-close">关闭</button></div>`);
}
function addRef(nid, fromId) {
  const need = DB.deliverables.find((x) => x.id === nid);
  if (!need) return;
  need.refs = need.refs || [];
  if (need.refs.includes(fromId)) { toast('已经引用过了'); return; }
  need.refs.push(fromId);
  closeSheet();
  route();
  toast('已引用「' + needName(fromId) + '」· 可逐条沿用结论');
}
function adoptRef(nid, fromId, i) {
  const need = DB.deliverables.find((x) => x.id === nid);
  const src = DB.deliverables.find((x) => x.id === fromId);
  if (!need || !src) return;
  const dc = need.chat ? DB.decisions[need.chat] : null;
  if (!dc) { toast('先聊出结论，才能往里沿用'); return; }
  if (dc.decided.some((x) => x.from && x.from.indexOf(src.name) >= 0 && x.t === ((src.archive.decided || [])[i] || {}).t)) {
    toast('这条已经沿用了');
    return;
  }
  const pt = ((src.archive || {}).decided || [])[i];
  if (!pt) return;
  dc.decided.push({ t: pt.t, basis: '历史依据：' + pt.why, from: '引自 ' + src.name });
  route();
  toast('已沿用：' + pt.t.slice(0, 12));
}

/* ---------- AI 对话式修改：画布元素 ---------- */
function cvAiSend() {
  const inp = $('#cvAi');
  const text = (inp.value || '').trim();
  if (!cv.el) { toast('先在画布上点一个元素'); return; }
  if (!text) { toast('说一句想怎么改'); return; }
  CVCHAT.push({ role: 'me', text: esc(text) });
  CVCHAT.push({ role: 'ai', text: cvCmd(text, cv.el) });
  inp.value = '';
  paintMock(); paintDock(); bindAiInputs();
  setTimeout(() => { const m = $('#cvMsgs'); if (m) m.scrollTop = m.scrollHeight; }, 30);
}

function cvCmd(text, elId) {
  const name = (DB.proto.elements.find((e) => e.id === elId) || {}).name || '元素';
  const o = cv.ov[elId] || (cv.ov[elId] = {});
  const done = [];
  const colMap = { 绿: '#25a97a', 蓝: '#5b5bea', 红: '#e05252', 紫: '#7b5cf0', 橙: '#c47c07' };
  Object.keys(colMap).forEach((k) => {
    if (text.includes(k + '色') || (text.includes(k) && /改|换|变/.test(text))) {
      o.color = colMap[k]; done.push('颜色改为' + k);
    }
  });
  if (/圆角.*(大|多|增)/.test(text)) {
    o.radius = Math.min(24, (o.radius != null ? o.radius : cv.radius) + 6);
    done.push('圆角 ' + o.radius + 'px');
  }
  if (/圆角.*(小|少|减)/.test(text)) {
    o.radius = Math.max(0, (o.radius != null ? o.radius : cv.radius) - 6);
    done.push('圆角 ' + o.radius + 'px');
  }
  if (/(字号|字|标题).*(大|粗)/.test(text) && !/圆角/.test(text)) {
    o.fontsize = Math.min(28, (o.fontsize || cv.fontsize) + 2);
    done.push('字号 ' + o.fontsize + 'px');
  }
  if (elId === 'el-btn' && /(按钮.*(高|大)|高一点|更高)/.test(text) && !/圆角|字号/.test(text)) {
    o.height = 46; done.push('按钮高度 46px');
  }
  const wantDisable = /禁用|不可点|不可点击|置灰/.test(text);
  const wantEnable = !wantDisable && /可点|启用|恢复/.test(text);
  if (wantDisable) { o.disabled = true; done.push('置为禁用态'); }
  if (wantEnable) { o.disabled = false; done.push('恢复可点'); }
  if (!done.length) {
    const m = text.match(/(?:改成|改为|换成)\s*[「"']?([^」"'\n]{1,20})[」"']?\s*$/);
    if (m) { o.text = m[1].trim(); done.push('文案改为「' + esc(o.text) + '」'); }
  }
  if (!done.length) {
    return '我理解你想调整「' + esc(name) + '」，但没提取到具体参数。可以直接说：<b>改成绿色</b> / <b>圆角大一点</b> / <b>文案改成"立即登录"</b> / <b>置灰不可点</b>。';
  }
  DB.state.changes.unshift({
    id: 'c' + Date.now(), t: 'AI 修改「' + name + '」：' + done.join('、'),
    kind: '交互', scope: DB.proto.pages[cv.page], time: '刚刚', by: 'AI',
  });
  return '<span class="ok">已改</span>：' + done.join('、')
    + '<br><span style="color:var(--text-3)">画布已更新，并记入变更记录（生成文档时会带上）。</span>';
}

function bindAiInputs() {
  const c = $('#cvAi');
  if (c) c.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); cvAiSend(); } };
}

/* ---------- 页面绑定 ---------- */
function bindPage(root, parts) {
  if (root === 'tool') { bindTool(parts[1] || 'flow'); return; }
  if (root === 'design') {
    bindSliders();
    bindAiInputs();
    const mock = $('#mock');
    if (mock) {
      mock.addEventListener('click', (e) => {
        const el = e.target.closest('[data-el]');
        if (!el) return;
        const prev = cv.el;
        cv.el = el.dataset.el;
        cv.rt = 'map';
        paintRt(); paintMock();
        if (cv.el !== prev) {
          const nm = (DB.proto.elements.find((x) => x.id === cv.el) || {}).name || '元素';
          cv.aiOpen = true;
          CVCHAT.push({ role: 'ai', text: '选中了「' + esc(nm) + '」，想怎么改？' });
        }
        paintDock(); bindAiInputs();
      });
    }
  }
  if (root === 'library') {
    const inp = $('#libSearch');
    if (inp) inp.oninput = (e) => { $('#libList').innerHTML = libItems(filterLib(e.target.value.trim())); };
  }
  if (root === 'think') {
    const ta = $('#composerInput');
    if (ta) ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg(); } };
    const cs = $('#chatSearch');
    if (cs) cs.oninput = (e) => { chatQ = e.target.value.trim(); paintChatRail(); };
    const area = $('#chatArea');
    if (area) area.scrollTop = area.scrollHeight;
  }
  /* 需求工作区：Enter 发送，进页面滚到底 */
  const needTa = $('#needInput');
  if (needTa) {
    needTa.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendNeedMsg(needFromHash()); }
    };
    const area = $('#needChatArea');
    if (area) area.scrollTop = area.scrollHeight;
    needTa.focus();
  }
}

/* ---------- 发送 ---------- */
function sendMsg() {
  const ta = $('#composerInput');
  if (!ta) return;
  const val = ta.value.trim();
  if (!val) { toast('先写点什么'); return; }
  const t = threadById(thinkId);
  const wasFresh = !!t.fresh;
  t.messages = t.messages || [];
  t.messages.push({ role: 'me', text: val });
  t.fresh = false;
  t.updated = '刚刚';
  ta.value = '';
  $('#chatArea').innerHTML = renderThreadBody(t);
  paintChatRail();
  const area = $('#chatArea');
  const tip = document.createElement('div');
  tip.className = 'msg';
  tip.innerHTML = `<div class="msg-av">AI</div><div class="msg-body"><div class="msg-name">助手</div>
    <div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div></div>`;
  area.appendChild(tip);
  area.scrollTop = area.scrollHeight;

  const reply = wasFresh
    ? '先确认三件事：<b>现在最痛的是哪一环</b>（是谁在什么场景下卡住）、<b>不改会怎样</b>、<b>这期一定要解决到什么程度</b>。<br>答完这三条，我给你收敛成「已定 / 否掉 / 还没定」，再点右上角「生成需求」。'
    : t.mode === 'debate'
      ? '记下了。你这条会改变判定：<b>把「' + esc(val.slice(0, 14)) + '」当作前提</b>后，反方关于成本的主张需要重新算。要不要让裁判就这一点再判一次？'
      : t.mode === 'panel'
        ? '（主持人）收到。这条超出单个专业的范围，我把它拆给两位：<b>研发</b>看实现代价、<b>数据</b>看怎么验证。'
        : '按现有数据：首屏手机号填写完成率 62%，重复获取验证码 18%。所以拆成两步的收益主要在「错误定位」而不是「降低认知负荷」——建议先做错误提示分类，观察两周再决定是否拆分。';

  setTimeout(() => {
    tip.remove();
    t.messages.push({ role: 'ai', text: reply });
    $('#chatArea').innerHTML = renderThreadBody(t);
    /* 聊完第一轮再让 AI 起名：比截第一句话准 */
    if (!t.named && (!t.title || t.title === '新对话')) {
      t.title = aiTitle(val, null);
      t.named = true;
      paintTitleInPlace(t);
      paintChatRail();
    } else {
      paintChatRail();
    }
  }, 380);
}

function paintChatRail() {
  const el = $('#crList');
  if (el) el.innerHTML = chatListHtml();
}

/* ---------- 交互自检（?audit=1 开启） ---------- */
const AUDIT = location.search.includes('audit');
const BOUND_IDS = ['searchBtn', 'newTab', 'libSearch', 'composerInput', 'cvAi',
  'sConcurrent', 'sBudget', 'rRadius', 'rFont', 'fsClose', 'feishuFab'];

function elLabel(el) {
  if (!el) return 'null';
  const cls = (el.className || '').toString().split(' ').filter(Boolean)[0] || '';
  const tx = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 12);
  return el.tagName.toLowerCase() + (cls ? '.' + cls : '') + (tx ? '「' + tx + '」' : '');
}

function runAudit() {
  const res = { unregistered: [], dead: [], covered: [] };
  const looksClickable = (el) => {
    if (el.closest('.mock')) return false;                 // 稿子里的元素由画布统一接管
    if (el.tagName === 'LABEL' && el.querySelector('input')) return false; // 原生 radio/checkbox
    const cs = getComputedStyle(el);
    if (cs.cursor === 'pointer') return true;
    return el.matches('button, a, [role=button], .link, .tab2, .step, .set-item, .f-item, .el-item, .pg-item, .thumb, .quick-item, .cont-item, .todo-item, .make-row, .res-t, .ai-chip, .side-user');
  };
  const scope = Array.from(document.querySelectorAll('#app *, #sidenav a, .side-bottom a, .side-bottom .side-user, .tabbar-btn'));
  scope.forEach((el) => {
    if (!looksClickable(el)) return;
    const actEl = el.closest('[data-act]');
    const hasAct = !!actEl;
    const hasGo = !!(el.closest('[data-go]') || el.dataset.go);
    const hasNav = !!el.closest('[data-nav-go]');
    const isAnchor = el.tagName === 'A' && el.getAttribute('href') && el.getAttribute('href') !== '#';
    const idBound = el.id && BOUND_IDS.includes(el.id);
    if (!(hasAct || hasGo || hasNav || isAnchor || idBound)) res.dead.push(elLabel(el));
    if (hasAct && actEl.dataset.act && !isRegistered(actEl.dataset.act)) {
      res.unregistered.push(actEl.dataset.act + ' @ ' + elLabel(actEl));
    }
  });
  // 遮挡检测：可点元素的中心点是否被别的元素盖住
  Array.from(document.querySelectorAll('#app [data-act], #app [data-go], #sidenav a')).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return;
    const x = r.left + Math.min(r.width / 2, 24);
    const y = r.top + r.height / 2;
    if (y < 0 || y > innerHeight - 2 || x < 0 || x > innerWidth - 2) return;
    const hit = document.elementFromPoint(x, y);
    if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !hit.closest('#floatMenu')) {
      res.covered.push(elLabel(el) + ' ← ' + elLabel(hit));
    }
  });
  paintAudit(res);
  window.__AUDIT = res;
}

function paintAudit(res) {
  let bar = document.getElementById('auditBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'auditBar';
    bar.style.cssText = 'position:fixed;right:14px;top:52px;z-index:400;max-width:380px;background:#fff;'
      + 'border:1px solid #e8ebec;border-radius:10px;box-shadow:0 10px 30px rgba(20,26,32,.14);'
      + 'font:12px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:#22272b;overflow:hidden';
    document.body.appendChild(bar);
    bar.onclick = () => { const d = bar.querySelector('.audit-detail'); if (d) d.hidden = !d.hidden; };
  }
  const n = res.unregistered.length + res.dead.length + res.covered.length;
  const head = n === 0
    ? '<span style="color:#25a97a">✓ 交互自检通过</span>　未注册 0 · 死元素 0 · 被遮挡 0'
    : '<span style="color:#e05252">⚠ 交互自检 ' + n + ' 处问题</span>　未注册 ' + res.unregistered.length
      + ' · 死元素 ' + res.dead.length + ' · 被遮挡 ' + res.covered.length;
  bar.innerHTML = '<div style="padding:8px 12px;font-weight:600">' + head + '</div>'
    + '<div class="audit-detail" hidden style="border-top:1px solid #f1f3f4;padding:8px 12px;max-height:40vh;overflow:auto">'
    + (n === 0 ? '' : [
      res.unregistered.length ? '<b>未注册动作</b><br>' + res.unregistered.map((x) => '· ' + x).join('<br>') : '',
      res.dead.length ? '<b>看起来可点但没动作</b><br>' + res.dead.map((x) => '· ' + x).join('<br>') : '',
      res.covered.length ? '<b>被遮挡</b><br>' + res.covered.slice(0, 20).map((x) => '· ' + x).join('<br>') : '',
    ].filter(Boolean).join('<div style="height:8px"></div>'))
    + '</div>';
}

/* ---------- 启动 ---------- */
document.addEventListener('DOMContentLoaded', () => {
  bindFeishu();
  route();

  document.addEventListener('click', (e) => {
    // 1) 侧栏等显式导航（同页也给反馈）
    const navEl = e.target.closest('[data-nav-go]');
    if (navEl) {
      e.preventDefault();
      navSmart(navEl.dataset.navGo, (navEl.textContent || '').trim().split('\n')[0]);
      return;
    }
    // 2) 动作优先于容器跳转
    const act = e.target.closest('[data-act]');
    if (act) { e.preventDefault(); handleAct(act.dataset.act, act); return; }
    const go = e.target.closest('[data-go]');
    if (go) { nav(go.dataset.go); return; }
    if (!e.target.closest('#floatMenu') && !e.target.closest('#newTab')) closeMenu();
  });

  $('#searchOverlay').onclick = (e) => { if (e.target.id === 'searchOverlay') closeSearch(); };
  $('#sheetOverlay').onclick = (e) => { if (e.target.id === 'sheetOverlay') closeSheet(); };
  $('#searchInput').oninput = (e) => {
    const v = e.target.value.trim();
    const all = liveSearchIndex();
    if (!v) { paintSearch(all.slice(0, 8)); return; }
    paintSearch(all.filter((x) => (x.t + x.d).includes(v)));
  };

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
    if (e.key === 'Escape') { closeSearch(); closeSheet(); closeMenu(); $('#feishuSheet').hidden = true; }
    if (!$('#searchOverlay').hidden && e.key === 'Enter') {
      const first = $('#searchResults').querySelector('[data-sr-go]');
      if (first) first.click();
    }
  });

  if (AUDIT) {
    setTimeout(runAudit, 120);
    window.addEventListener('hashchange', () => setTimeout(runAudit, 160));
  }
});

/* =========================================================
   需求工作区 · 会话内动作
   改需求 / 生成原型 / 改原型 / 出文档：都在一条消息流里完成
   ========================================================= */
function paintNeedChat(id, toBottom) {
  const a = $('#needChatArea');
  if (!a) return;
  a.innerHTML = ncHtml(id);
  if (toBottom !== false) a.scrollTop = a.scrollHeight;
}
function paintNeedRail(id) {
  const el = $('#needRail');
  if (!el) return;
  const d = DB.deliverables.find((x) => x.id === id) || {};
  el.outerHTML = turnRail(d);
}
function paintNeedArt(id) {
  const el = $('#needArt');
  if (el) el.outerHTML = artifactCol(id);
  const p = $('#needPrimary');
  if (p) p.innerHTML = primaryBtnHtml(id);
  paintNeedRail(id);
}

function sendNeedMsg(id) {
  const ta = $('#needInput');
  if (!ta) return;
  const val = ta.value.trim();
  if (!val) { toast('先写点什么'); return; }
  const nc = needChatOf(id);
  nc.msgs.push({ role: 'me', text: val, at: nowHM() });
  ta.value = '';
  paintNeedChat(id);
  paintNeedRail(id);

  const area = $('#needChatArea');
  if (area) {
    const tip = document.createElement('div');
    tip.className = 'msg';
    tip.id = 'needTyping';
    tip.innerHTML = `<div class="msg-av">AI</div><div class="msg-body"><div class="msg-name">助手</div>
      <div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div></div>`;
    area.appendChild(tip);
    area.scrollTop = area.scrollHeight;
  }

  setTimeout(() => {
    const t = $('#needTyping');
    if (t) t.remove();
    if (/生成原型|出原型|画一版|做一版原型|生成个原型/.test(val)) { genInChat(id, true); return; }
    if (/出文档|需求文档|PRD|prd/.test(val)) { startDocGen(id); return; }
    if (/改成|改一下|换成|调整|加一个|去掉|删掉|换成/.test(val)) { patchProto(id, val); return; }
    const core = val.replace(/[，。！？、；,.!?;：:\s]+/g, ' ').trim().slice(0, 24);
    nc.msgs.push({ role: 'ai', text: '记下了。这句会改变结论，我提一条增量给你——<b>点 ✓ 才进结论</b>，不点不影响原型。' });
    nc.msgs.push({
      kind: 'delta', accepted: false,
      decided: [{ t: core || '（按你刚才的说法）', basis: '对话 · 刚刚' }],
      pending: [],
    });
    paintNeedChat(id);
  }, 320);
}

/* 在会话里生成原型：一条 500ms 的整体进度，不再逐步演出 2 秒 */
function genInChat(nid, skipEcho) {
  const here = (location.hash || '').split('?')[0] === '#/make/' + nid;
  const run = () => {
    const nc = needChatOf(nid);
    if (!skipEcho) nc.msgs.push({ role: 'me', text: '生成原型' });
    paintNeedChat(nid);
    const msg = { kind: 'proto', streaming: true };
    nc.msgs.push(msg);
    paintNeedChat(nid, true);

    setTimeout(() => {
      if (!$('#needChatArea')) return;   /* 用户已经切走，别再往后台写 */
      nc.ver = (nc.ver || 0) + 1;
      const dc = needDecisions(nid);
      msg.streaming = false;
      msg.ver = nc.ver;
      msg.at = nowHM();
      msg.gaps = 2;
      msg.changes = nc.ver === 1
        ? ['按结论生成 ' + DB.proto.pages.length + ' 屏：' + DB.proto.pages.join(' / '), 'L2 高保真，套设计系统', '待决策项在原型里标黄，不假装已定']
        : ['按最新结论重画 ' + DB.proto.pages.length + ' 屏', '已定 ' + (dc ? dc.decided.length : 0) + ' 条全部落到页面', '待决策项仍标黄'];
      NS(nid).protoReady = true;
      NS(nid).changes.push({
        id: 'g' + Date.now(),
        t: nc.ver === 1 ? '生成第一版原型（探索稿）' : '重画原型 v' + nc.ver,
        kind: '生成', scope: '原型 · ' + DB.proto.pages.length + ' 屏', time: '刚刚',
        by: nc.ver === 1 ? '系统' : '你',
      });
      paintNeedChat(nid, true);
      paintNeedArt(nid);
    }, 520);
  };
  if (!here) { nav('#/make/' + nid); setTimeout(run, 90); } else run();
}

/* 在会话里改原型：回一句 diff + 升一版 */
function patchProto(id, val) {
  const nc = needChatOf(id);
  if (!nc.ver) { genInChat(id, true); return; }
  nc.ver += 1;
  NS(id).changes.push({
    id: 'c' + Date.now(), t: '原型 v' + nc.ver + ' · ' + val.slice(0, 22),
    kind: '交互', scope: '原型 · 登录流程', time: '刚刚', by: '你',
  });
  nc.msgs.push({ role: 'ai', text: '按你说的改了，只动这一处，其他没碰：<b>' + esc(val.slice(0, 26)) + '</b>' });
  nc.msgs.push({ kind: 'proto', ver: nc.ver, at: nowHM(), changes: [val.slice(0, 40)], gaps: 1 });
  paintNeedChat(id, true);
  paintNeedArt(id);
}

/* 在会话里出文档 */
function startDocGen(id) {
  const nc = needChatOf(id);
  nc.msgs.push({ kind: 'doc', ver: 'v1', at: nowHM(), chapters: 6, clauses: 21 });
  nc.docReady = true;
  NS(id).docReady = true;
  paintNeedChat(id, true);
  paintNeedArt(id);
}
