/* ===== 核心：外壳、路由、今日、聊需求、结论、收件箱 ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- 反馈 ----------
   约定：只有「失败 / 被拦住 / 需要你做决定」才弹 toast。
   成功类确认（「已重命名」这种）不打扰——页面本身已经反映了结果。
   破坏性操作走 confirmSheet()，并尽量给一条「撤销」。 */
const ACK_TX = /^已|^「.+」已/;
function toast(msg, opt) {
  const force = !!(opt && opt.force);
  if (!force && ACK_TX.test(String(msg))) return;
  const w = $('#toastWrap');
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  if (opt && opt.undo) {
    const b = document.createElement('span');
    b.className = 'toast-undo';
    b.textContent = '撤销';
    b.onclick = () => { t.remove(); opt.undo(); };
    t.appendChild(b);
  }
  w.appendChild(t);
  /* 时长跟着字数走，长文案不至于没读完就消失 */
  const hold = Math.min(4200, 1500 + String(msg).length * 45) + (opt && opt.undo ? 1200 : 0);
  setTimeout(() => { t.style.transition = '.25s'; t.style.opacity = '0'; t.style.transform = 'translateY(6px)'; }, hold);
  setTimeout(() => t.remove(), hold + 350);
}
function openSheet(html) {
  $('#sheetBody').innerHTML = `<button class="link sheet-x" data-act="sheet-close">✕</button>${html}`;
  $('#sheetOverlay').hidden = false;
}
function closeSheet() { $('#sheetOverlay').hidden = true; }
/* 破坏性操作先问一句，确认后才真的做 */
let PENDING_OK = null;
function confirmSheet(opt) {
  PENDING_OK = opt.onOk || null;
  openSheet(`<h3>${esc(opt.title)}</h3><p>${opt.desc || ''}</p>
    <div style="display:flex;gap:8px">
      <button class="btn btn-primary btn-sm" data-act="confirm-yes">${esc(opt.ok || '确认')}</button>
      <button class="btn btn-sm" data-act="sheet-close">取消</button>
    </div>`);
}
function openMenu(anchor, items) {
  const m = $('#floatMenu');
  m.innerHTML = items.map((i) => i === '-' ? '<div class="menu-sep"></div>'
    : `<div class="menu-item" data-menu="${i.key}">${i.label}</div>`).join('');
  const r = anchor.getBoundingClientRect();
  m.hidden = false;
  m.style.left = Math.min(r.left, innerWidth - m.offsetWidth - 12) + 'px';
  m.style.top = Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 12) + 'px';
  m._items = items;
  m.onclick = (e) => {
    const it = e.target.closest('[data-menu]');
    if (!it) return;
    const item = (m._items || []).find((x) => x !== '-' && x.key === it.dataset.menu);
    closeMenu();
    if (item && item.run) item.run();
  };
}
function closeMenu() { $('#floatMenu').hidden = true; }
function nav(hash) { location.hash = String(hash).replace(/^#/, ''); }

/* ---------- 动作注册表（根治"点了没反应"） ---------- */
const ACT_EQ = new Set([
  'help', 'user', 'sheet-close', 'sheet-go', 'search-open', 'confirm-yes', 'go-back',
  'feishu-connect', 'feishu-close', 'feishu-convert', 'feishu-ask',
  'mode-toggle', 'note', 'to-decision', 'attr', 'synth', 'adopt-part', 'send', 'branch',
  'chat-new', 'chat-aside', 'chat-members', 'members-invite-toggle', 'chat-more',
  'impact-toggle', 'impact-recheck', 'impact-todo', 'impact-ok', 'impact-use',
  'ui-link', 'ui-save', 'ui-tab', 'ui-zoom', 'trk-pick', 'trk-gen', 'trk-topkg', 'ds-sync', 'ds-apply', 'ds-open',
  'chat-mode', 'chat-invite', 'chat-invite-add', 'chat-open', 'chat-note', 'chat-toneed',
  'chat-mkdc', 'need-create', 'pick', 'pick-clear', 'go-chat', 'need-chat', 'need-copy',
  'chat-rename', 'chat-rename-save', 'chat-rename-ai', 'ref-pick', 'ref-add', 'ref-adopt',
  'dc-edit', 'dc-more', 'gen-proto',
  'need-ws', 'need-send', 'need-cmd', 'need-archive', 'proto-open', 'dc-accept', 'dc-reject', 'go-ws', 'nchat-goto',
  'finalize', 'finalize-ok', 'gen-doc', 'gen-doc-open', 'doc-check', 'doc-fix', 'pack',
  'inbox-rice', 'inbox-tochat', 'inbox-new', 'inbox-save', 'make-new', 'make-save', 'make-save-chat',
  'cv-ai-open', 'cv-ai-close', 'cv-ai-chip', 'cv-ai-send',
  'cv-more', 'cv-regen', 'cv-export', 'cv-view-gap', 'cv-log',
  'cv-test', 'ut-tochange',
  'cv-branch-new', 'cv-branch-toggle', 'cv-branch-merge', 'cv-branch-drop',
  'cv-sketch', 'cv-sketch-ok', 'cv-sketch-cancel',
  'pkg-mcp',
  'lib-jump', 'lib-refs', 'lib-recalc', 'lib-upload', 'lib-connect', 'lib-newkb', 'lib-kb-create',
  'tool-manage', 'tool-layout', 'tool-fit', 'tool-clear', 'tool-save',
  'st-ping', 'st-add-provider', 'st-words', 'st-audit', 'st-retry', 'st-export', 'st-delete',
  'share-download', 'share-annotate', 'share-comment', 'share-cmt-save',
]);
const ACT_PRE = [
  'stage-', 'src-', 'tag-', 'tab-', 'ol-', 'diag-',
  'fid-', 'cv-page-', 'cv-el-', 'cv-state-', 'cv-rt-', 'cv-color-', 'lib-group-', 'lib-tag-', 'lib-type-',
  'tool-add-', 'tool-install-',
  'set-',
];
function isRegistered(name) {
  return ACT_EQ.has(name) || ACT_PRE.some((p) => name.startsWith(p));
}
/* 没接上动作只在控制台留痕，不再把内部动作名吐给用户 */
function unknownAction(name, el) {
  window.__UNHANDLED = window.__UNHANDLED || [];
  if (!window.__UNHANDLED.includes(name)) window.__UNHANDLED.push(name);
  console.warn('[未接动作]', name, el);
}

/* 侧栏导航：点到当前页就滚回顶部，不再弹「已在某页」 */
function navSmart(hash, name) {
  const target = hash.startsWith('#') ? hash : '#' + hash;
  if (location.hash === target) {
    const app = $('#app');
    if (app) app.scrollTop = 0;
    return;
  }
  nav(target);
}

/* 当前对象所处阶段（按需求各自的状态算，互不串台） */
function stageOf(id) {
  const s = NS(id);
  if (s.pkgReady) return 4;
  if (s.docReady) return 3;
  if (s.protoFinal || s.protoReady) return 2;
  const d = DB.deliverables.find((x) => x.id === id);
  if (!d) return 0;
  /* 没有结论就还在「聊清楚」，别假装已经出原型了 */
  const hasDc = !!(d.chat && DB.decisions[d.chat]);
  return hasDc ? d.stage : 0;
}

/* 把全局指针指向某条需求：需求详情/画布里的状态、结论卡都跟着它变 */
function bindNeedScope(nid) {
  const d = DB.deliverables.find((x) => x.id === nid);
  DB.state = NS(nid);
  const chat = d && d.chat;
  DB.decision = (chat && DB.decisions[chat]) || DB.decisions.t1;
  return d;
}
function needName(nid) {
  const d = DB.deliverables.find((x) => x.id === nid);
  return d ? d.name : '需求';
}

/* ---------- 路由 ---------- */
function parseHash() {
  const h = location.hash || '#/today';
  const [path, qs] = h.slice(1).split('?');
  const q = {};
  (qs || '').split('&').filter(Boolean).forEach((kv) => {
    const [k, v] = kv.split('=');
    q[k] = decodeURIComponent(v || '');
  });
  return { path, parts: path.split('/').filter(Boolean), q, hash: h };
}
function setNav(name) {
  $$('#sidenav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
  $$('.side-bottom a').forEach((a) => a.classList.toggle('active', a.dataset.nav === name && name === 'settings'));
}
function route() {
  const { path, parts, q, hash } = parseHash();
  const app = $('#app');
  const root = parts[0] || 'today';

  if (root === 'today') { setNav('today'); app.innerHTML = renderToday(); }
  else if (root === 'think') {
    setNav('think');
    if (q.mode && DB.threads[parts[1] || 't1']) DB.threads[parts[1] || 't1'].mode = q.mode;
    app.innerHTML = renderThink(parts[1] || 't1');
  }
  else if (root === 'decision') {
    /* 结论不是独立页面：直接打开所属需求的「结论」页签 */
    setNav('make');
    bindNeedScope(parts[1] || 'd1');
    app.innerHTML = renderMakeDetail(parts[1] || 'd1', 'decision');
  }
  else if (root === 'inbox') { setNav('inbox'); app.innerHTML = renderInbox(); }
  else if (root === 'make') {
    setNav('make');
    if (!parts[1]) app.innerHTML = renderMakeList();
    /* 原型不再是详情页的一站：旧链接（含书签）直接落到画布 */
    else if (q.tab === 'proto') { nav('#/design/' + parts[1]); return; }
    /* 不带 tab = 需求工作区（对话为主轴）；带 tab 才是某一类交付物的深视图 */
    else if (!q.tab) { bindNeedScope(parts[1]); app.innerHTML = renderNeedWS(parts[1]); }
    else { bindNeedScope(parts[1]); app.innerHTML = renderMakeDetail(parts[1], q.tab || ''); }
  }
  else if (root === 'design') {
    setNav('make');
    bindNeedScope(parts[1] || 'd1');
    app.innerHTML = renderCanvas(parts[1] || 'd1');
  }
  else if (root === 'library') { setNav('library'); app.innerHTML = renderLibrary(); }
  else if (root === 'tool') { setNav(''); app.innerHTML = renderTool(parts[1] || 'flow'); }
  else if (root === 'settings') { setNav('settings'); app.innerHTML = renderSettings(); }
  else if (root === 'share') {
    setNav('');
    bindNeedScope(parts[1] || 'd1');
    app.innerHTML = renderShare(parts[1] || 'd1');
  }
  else { setNav('today'); app.innerHTML = renderToday(); }

  app.scrollTop = 0;
  bindPage(root, parts, q);
}
window.addEventListener('hashchange', route);

/* ---------- 今日 ---------- */
/* 首页的固定四宫格（继续聊 / 看结论 / 出原型 / 查资料）已撤掉，
   换成「工具台」：一排可安装、可调用的插件，见 js/tools.js */

function renderToday() {
  const d = DB.today;
  return `
  <div class="page">
    <div class="greet">
      <div>
        <h1>下午好，小江</h1>
        <div class="greet-meta">
          <b>${d.stats.pending} 件事</b>等你处理<span class="sep">·</span>
          <b>${d.stats.drafts} 个草稿</b>待确认
        </div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-go="#/library">接入资料</button>
        <button class="btn btn-primary" data-act="chat-new">＋ 开一个对话</button>
      </div>
    </div>

    ${renderToolShelf()}

    <div class="today-grid">
      <div>
        <div class="sec-label">继续</div>
        <div class="card"><div class="card-body" style="padding:7px">
          ${d.continueList.map((c) => {
            const st = stageOf(c.id);
            return `
            <div class="cont-item" data-go="#/make/${c.id}">
              <span class="dot" style="background:${st >= 3 ? 'var(--green)' : st >= 2 ? 'var(--brand)' : 'var(--amber)'}"></span>
              <div class="cont-main">
                <div class="cont-name">${esc(c.name)}
                  <span class="stage-tag ${st === 4 ? 'done' : ''}">${DB.STAGES[st]}</span></div>
                <div class="cont-meta"><span>${st === 4 ? '已交付' : '下一步：' + nextAction(c.id).label}</span><span>·</span><span>${c.time}</span></div>
              </div>
              <span class="cont-arrow">→</span>
            </div>`;
          }).join('')}
        </div></div>
      </div>

      <div>
        <div class="sec-label">等我处理</div>
        <div class="card"><div class="card-body" style="padding:7px">
          ${d.todo.map((t) => `
            <div class="todo-item" data-go="${t.go}">
              <div class="todo-icon" style="background:${t.color === 'brand' ? 'var(--brand-soft)' : t.color === 'amber' ? 'var(--amber-soft)' : 'var(--red-soft)'}">${t.icon}</div>
              <div class="todo-text">${esc(t.title)}<small>${esc(t.sub)}</small></div>
              <button class="btn btn-sm" data-go="${t.go}">${t.act}</button>
            </div>`).join('')}
        </div></div>
      </div>
    </div>
  </div>`;
}

/* ---------- 聊需求（对话优先 + 圆桌） ---------- */
let thinkId = 't1';
let chatQ = '';
let thinkAside = false;
let threadExtra = { attribution: false, synth: false, extraMsgs: [], noted: false };

const MODES = [
  { k: 'solo', t: '单模型', d: '一个助手陪你把问题聊透，最快' },
  { k: 'compare', t: '多模型', d: '同一个问题并行问 2 个模型，逐条挑最好的点' },
  { k: 'debate', t: '辩论', d: '正反方 PK，裁判只收敛分歧、不站队' },
  { k: 'panel', t: '专家团', d: '拉 4~5 位专家进群，各从本专业发言' },
];

const PANEL_DEFAULT = [
  { who: '用户研究', tag: '研', color: '#3370ff' },
  { who: '研发', tag: '研', color: '#25a97a' },
  { who: '安全合规', tag: '合', color: '#c47c07' },
];

function threadById(id) { return DB.threads[id] || DB.threads.t1; }
function modeName(k) { const m = MODES.find((x) => x.k === k); return m ? m.t : '单模型'; }
function curMode(t) { return MODES.find((x) => x.k === t.mode) || MODES[0]; }

/* ---------- 会话自动命名（AI 起名，不用第一句话硬截） ---------- */
const TITLE_RULES = [
  { k: ['验证码', '登录', '注册', '密码', '账号'], ts: ['登录：验证码与流程改造', '登录流程：减少一次无效短信'] },
  { k: ['退款', '重复提交', '幂等', '支付', '扣款'], ts: ['退款：防重复提交', '支付退款：幂等与止血'] },
  { k: ['会员', '权益', '套餐', '订阅'], ts: ['会员权益：套餐对比', '会员页：权益收敛与对比'] },
  { k: ['导出', '报表', '统计'], ts: ['报表：导出能力', '数据导出：格式与权限'] },
  { k: ['搜索', '筛选', '排序'], ts: ['搜索：结果与筛选', '搜索体验：召回与筛选'] },
  { k: ['性能', '卡顿', '加载', '慢'], ts: ['性能：首屏加载优化', '加载体验：卡顿治理'] },
];
/* 先按领域套规范句式；套不上就把口语词剃掉，保留主干 */
function aiTitle(text, exclude) {
  const raw = String(text || '').trim();
  const hit = TITLE_RULES.find((r) => r.k.some((k) => raw.includes(k)));
  if (hit) {
    const cands = hit.ts.filter((x) => x !== exclude);
    return cands[0] || hit.ts[0];
  }
  const core = raw
    .replace(/[，。！？、；,.!?;：:\s]+/g, ' ')
    .replace(/(我们|我想|我要|想要|能不能|可不可以|怎么样|怎么办|怎么|如何|一下|帮我|帮忙|现在|这个|那个|但是|然后)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cut = core.length > 14 ? core.slice(0, 14) : core;
  return cut || raw.slice(0, 12) || '新对话';
}
function lastUserText(t) {
  const msgs = (t.messages || []).filter((m) => m.role === 'me');
  return msgs.length ? msgs[msgs.length - 1].text : '';
}

/* ---------- 模式图标（列表里只用图标，不写字） ---------- */
function modeIcon(k) {
  const s = 'fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"';
  if (k === 'compare') {
    return `<svg viewBox="0 0 12 12" class="mi"><rect x="1.4" y="2.2" width="3.8" height="7.6" rx="1" ${s}/><rect x="6.8" y="2.2" width="3.8" height="7.6" rx="1" ${s}/></svg>`;
  }
  if (k === 'debate') {
    return `<svg viewBox="0 0 12 12" class="mi"><path d="M1.4 3.6h5M4.4 1.6l2 2-2 2" ${s}/><path d="M10.6 8.4h-5M7.6 6.4l-2 2 2 2" ${s}/></svg>`;
  }
  if (k === 'panel') {
    return `<svg viewBox="0 0 12 12" class="mi"><circle cx="4.2" cy="4.2" r="1.6" ${s}/><circle cx="8.6" cy="4.8" r="1.2" ${s}/><path d="M1.4 9.8c0-1.5 1.2-2.4 2.8-2.4s2.8.9 2.8 2.4" ${s}/><path d="M8.8 9.8c0-1-.6-1.8-1.6-2" ${s}/></svg>`;
  }
  return `<svg viewBox="0 0 12 12" class="mi"><path d="M1.6 2.4h8.8v5.4H5.2L3 10V7.8H1.6z" ${s}/></svg>`;
}

/* ---------- 会话列表：一条会话只留「标题 + 模式图标 + 时间」 ---------- */
function chatListHtml() {
  const all = DB.threadOrder.map(threadById);
  const list = all.filter((t) => !chatQ || (t.title + (t.question || '')).includes(chatQ));
  if (!list.length) return `<div class="cr-empty">没搜到对话<br><span>换个词，或新建一个</span></div>`;
  const order = ['今天', '昨天', '更早'];
  const groups = {};
  list.forEach((t) => { (groups[t.group] = groups[t.group] || []).push(t); });
  return Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((g) => `
    <div class="cr-group">${g}</div>
    ${groups[g].map((t) => `
      <div class="cr-item ${t.id === thinkId ? 'on' : ''}" data-go="#/think/${t.id}" title="${esc(t.title)} · ${modeName(t.mode)}">
        <div class="cr-t">${esc(t.title)}</div>
        <div class="cr-m">
          <span class="cr-ico" title="${modeName(t.mode)}">${modeIcon(t.mode)}</span>
          ${t.needId ? '<span class="cr-flag" title="已挂到需求">需</span>' : ''}
          ${t.status === 'done' ? '<span class="cr-dot" title="已出结论"></span>' : ''}
          <span class="cr-time">${t.updated}</span>
        </div>
      </div>`).join('')}`).join('');
}

/* ---------- 参与者名单（按模式推导） ---------- */
function participantList(t) {
  let ps = t.participants || [];
  if (t.mode === 'panel') {
    const base = [{ who: '你', tag: 'PM', color: '#1a1a1a' }];
    (t.invited || []).forEach((p) => {
      if (!base.find((x) => x.who === p.who)) base.push({ who: p.who, tag: p.tag, color: p.color });
    });
    (t.panel || []).forEach((m) => {
      if (m.who && m.tag && !base.find((x) => x.who === m.who)) base.push({ who: m.who, tag: m.tag, color: m.color });
    });
    /* 刚建的专家团还没有人发言，先按默认专家组显示，避免"团里只有你" */
    if (base.length === 1) PANEL_DEFAULT.forEach((p) => base.push(p));
    ps = base;
  } else if (t.mode === 'debate') {
    ps = (t.participants || []).find((p) => p.who === '正方') ? t.participants
      : [{ who: '你', tag: 'PM', color: '#1a1a1a' }, { who: '正方', tag: '支持改', color: '#1c7d59' },
        { who: '反方', tag: '反对改', color: '#c03b3b' }, { who: '裁判', tag: '只收敛', color: '#b8801c' }];
  } else if (t.mode === 'compare') {
    const cm = (t.messages || []).find((m) => m.mode === 'compare');
    ps = [{ who: '你', tag: 'PM', color: '#1a1a1a' }].concat(cm
      ? cm.models.map((m, i) => ({ who: (m.name.split(' · ')[1] || m.name), tag: '模型 ' + (i ? 'B' : 'A'), color: i ? '#25a97a' : '#3370ff' }))
      : []);
  }
  return ps;
}

/* ---------- 聊需求主页面：页面头（谁在聊）→ 左列表 → 中对话 → 右抽屉 ---------- */
function renderThink(id) {
  const t = threadById(id);
  thinkId = t.id;
  const dc = DB.decisions[t.id];
  const ps = participantList(t);
  return `
  <div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a data-go="#/today">首页</a> / 聊需求 / <b>${esc(t.title)}</b></div>
        <h1 class="page-title" style="font-size:16px">${esc(t.title)}
          ${t.named ? '<span class="ai-name" title="这个标题是 AI 起的，可以改">✦ AI 命名</span>' : ''}
          <button class="icon-btn" data-act="chat-rename" title="重命名这个对话">✎</button>
        </h1>
        <p class="page-sub">${t.needId ? `已挂到需求「${esc(needName(t.needId))}」` : '还没挂需求 · 聊透了再生成'} · ${modeName(t.mode)}</p>
      </div>
      <div class="head-acts">
        <button class="avatars" data-act="chat-members" title="参与者：点开看谁在聊、邀请专家">
          ${ps.slice(0, 4).map((p) => `<span class="av" style="background:${p.color}1a;color:${p.color}">${esc(String(p.who).slice(0, 1))}</span>`).join('')}
          ${ps.length > 4 ? `<span class="av more">+${ps.length - 4}</span>` : ''}
        </button>
        <button class="btn btn-primary" data-act="chat-toneed">生成需求</button>
        <button class="icon-btn big" data-act="chat-more" title="更多">···</button>
      </div>
    </div>

    <div class="think-grid ${thinkAside ? 'aside' : ''}">
      <div class="card chat-rail">
        <button class="rail-new" data-act="chat-new">＋ 新建对话</button>
        <div class="cr-search">
          <svg viewBox="0 0 12 12" class="mi"><circle cx="5.2" cy="5.2" r="3.4" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M7.8 7.8l2.6 2.6" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg>
          <input id="chatSearch" placeholder="搜索对话" value="${esc(chatQ)}">
        </div>
        <div class="cr-list" id="crList">${chatListHtml()}</div>
        <div class="cr-foot">${DB.threadOrder.length} 个对话${chatQ ? ' · 筛选中' : ''}</div>
      </div>

      <div class="card chat-main">
        <div class="chat-area" id="chatArea">${renderThreadBody(t)}</div>
        <div id="pickedHost">${t.mode === 'compare' || (t.picked || []).length ? pickedBar(t) : ''}</div>
        <div class="composer composer-v2">
          <div class="mode-row">
            <div class="mode-bar">
              ${MODES.map((m) => `<button class="${t.mode === m.k ? 'on' : ''}" data-act="chat-mode" data-m="${m.k}" title="${m.d}">${m.t}</button>`).join('')}
            </div>
            <span class="mode-hint">${curMode(t).d}</span>
            <button class="mode-link" data-act="chat-aside" title="${thinkAside ? '收起右侧参考' : '展开右侧参考：参与者 / 结论 / 素材'}">
              ${dc ? '结论 ' + dc.decided.length : '还没有结论'} ${thinkAside ? '‹' : '›'}</button>
          </div>
          <div class="composer-line">
            <textarea id="composerInput" placeholder="${composerPh(t)}"></textarea>
            <button class="btn btn-primary" data-act="send">发送</button>
          </div>
        </div>
      </div>

      ${thinkAside ? asideHtml(t, dc) : ''}
    </div>
  </div>`;
}

function asideHtml(t, dc) {
  return `<div class="stack aside-col">
    ${participantsCard(t)}
    <div class="card">
      <div class="card-head"><div class="card-title">结论
        <span class="sel">${dc ? dc.decided.length + ' 条已定' : '还没有'}</span></div>
        ${t.needId ? `<button class="link" data-go="#/make/${t.needId}?tab=decision">完整</button>` : ''}</div>
      <div class="card-body" style="font-size:12px;color:var(--text-2)">
        ${dc
          ? `<div style="line-height:1.9">已定 <b>${dc.decided.length}</b> · 否掉 <b>${dc.rejected.length}</b> · 还没定 <b>${dc.pending.length}</b></div>
             <div style="color:var(--text-3);font-size:11.5px;margin-top:4px">全量在需求的「结论」页签里，这里只报数</div>`
          : `<div style="color:var(--text-3);line-height:1.8">聊到有结论时，这里会自动攒出「已定 / 否掉 / 还没定」三栏，不用你手动整理。</div>`}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><div class="card-title">素材</div></div>
      <div class="card-body">
        <div class="drawer-sec">
          <div class="drawer-h">引用来源</div>
          ${(t.drawer.sources.length ? t.drawer.sources : [{ t: '还没有引用资料' }]).map((s, i) => `
            <div class="src-item" ${s.lv ? `data-act="src-${i}"` : ''}>
              <span class="chip ${s.lv === 'L3' ? 'chip-red' : 'chip-gray'}">${s.lv || '—'}</span>
              <span class="src-t">${esc(s.t)}</span></div>`).join('')}
        </div>
        <div class="drawer-sec">
          <div class="drawer-h">分支</div>
          ${(t.drawer.branches.length ? t.drawer.branches : [{ t: '还没有分支方案' }]).map((b) => `
            <div class="src-item" data-act="branch">
              <span class="chip ${b.active ? 'chip-brand' : 'chip-gray'}">${b.active ? '当前' : '归档'}</span>
              <span class="src-t">${esc(b.t)}</span></div>`).join('')}
        </div>
      </div>
    </div>
  </div>`;
}

function participantsCard(t) {
  const ps = participantList(t);
  return `<div class="card">
    <div class="card-head"><div class="card-title">参与者 <span class="sel">${ps.length} 位</span></div>
      <button class="link" data-act="chat-invite">邀请</button></div>
    <div class="card-body" style="padding:6px 14px 12px">
      ${ps.map((p) => `<div class="part-item">
        <span class="part-av" style="background:${p.color}1a;color:${p.color}">${esc(String(p.who).slice(0, 1))}</span>
        <div class="part-main"><b>${esc(p.who)}</b><span>${esc(p.tag)}</span></div>
        <span class="part-dot" style="background:${p.color}"></span></div>`).join('')}
      <div class="part-cost">本轮 ${ps.length} 个参与者 · 已用 ¥1.4 · 预算 42%</div>
    </div></div>`;
}

function pickedBar(t) {
  const n = (t.picked || []).length;
  return `<div class="picked-bar">
    <span class="pb-n">${n ? `已挑 <b>${n}</b> 个点` : '还没挑点 · 点每条下面的「＋」挑你认可的部分'}</span>
    ${n ? `<span class="pb-list">${t.picked.slice(-2).map((x) => `<span class="chip chip-brand">${esc(x.slice(0, 12))}${x.length > 12 ? '…' : ''}</span>`).join('')}${n > 2 ? `<span class="pb-more">+${n - 2}</span>` : ''}</span>` : ''}
    <span style="margin-left:auto;display:flex;gap:6px">
      ${n ? '<button class="btn btn-sm" data-act="pick-clear">清空</button>' : ''}
      <button class="btn btn-sm btn-primary" data-act="chat-toneed">用${n ? '这 ' + n + ' 个点' : '当前对话'}生成需求</button>
    </span></div>`;
}

function composerPh(t) {
  if (t.mode === 'debate') return '反驳某一方，或让裁判就某个点再判一次…';
  if (t.mode === 'panel') return '追问某位专家，或让他们互相补充…';
  if (t.mode === 'compare') return '换个问法再比一轮，或直接说「采纳 A 的第 2 点」…';
  return '继续追问，或换个角度质询…';
}

/* ---------- 消息渲染 ---------- */
function threadMsgs(t) {
  if (t.mode === 'debate') return t.debate || [];
  if (t.mode === 'panel') return t.panel || [];
  const base = (t.messages || []).slice();
  if (t.id === 't1') return base.concat(threadExtra.extraMsgs);
  return base;
}

function renderThreadBody(t) {
  const msgs = threadMsgs(t);
  if (!msgs.length) return freshIntro(t);
  let html = '';
  msgs.forEach((m, mi) => {
    if (m.role === 'system') { html += `<div class="chat-sys">${m.text}</div>`; return; }
    if (m.role === 'me') {
      html += `<div class="msg"><div class="msg-av me">江</div><div class="msg-body">
        <div class="msg-name">你</div><div class="bubble user">${esc(m.text)}</div></div></div>`;
      if (mi === 0 && t.impact) html += impactCard(t);
      return;
    }
    if (m.judge) { html += judgeCard(m, t); return; }
    if (m.side) { html += debateMsg(m); return; }
    if (m.who) { html += expertMsg(m, t); return; }
    if (m.mode === 'compare') { html += compareMsg(m, t); return; }
    html += `<div class="msg"><div class="msg-av">AI</div><div class="msg-body">
      <div class="msg-name">助手</div><div class="bubble">${m.text}</div></div></div>`;
  });
  if (t.mode === 'compare' && (threadExtra.attribution || threadExtra.synth)) html += renderDivergenceExtra(t);
  return html;
}

/* ---------- 影响面检查卡：聊到这儿，先把「跟谁冲突」摆出来 ---------- */
function impactCard(t) {
  const im = t.impact;
  if (!im) return '';
  const n = (k) => im.items.filter((x) => x.lv === k).length;
  const open = !!t.impactOpen;
  const scopeN = im.scope.split(' · ').length;
  return `<div class="impact${open ? ' open' : ''}">
    <div class="imp-head" data-act="impact-toggle">
      <span class="imp-ico"><svg viewBox="0 0 12 12" class="mi"><circle cx="5.2" cy="5.2" r="3.4" fill="none" stroke="currentColor" stroke-width="1.1"/><path d="M7.8 7.8l2.6 2.6" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg></span>
      <b>影响面检查</b>
      <span class="imp-sum">查了 ${scopeN} 类资产 · 命中 ${im.items.length} 处</span>
      <span class="imp-pills">
        ${n('red') ? `<span class="imp-p red">${n('red')} 冲突</span>` : ''}
        ${n('amber') ? `<span class="imp-p amber">${n('amber')} 影响</span>` : ''}
        ${n('green') ? `<span class="imp-p green">${n('green')} 可复用</span>` : ''}
      </span>
      <span class="imp-tog">${open ? '收起' : '展开'}</span>
    </div>
    ${open ? `<div class="imp-body">
      ${im.items.map((x, i) => `<div class="imp-item ${x.lv}${x.acked ? ' acked' : ''}">
        <div class="imp-lv">${x.kind}</div>
        <div class="imp-main">
          <b>${esc(x.t)}</b>
          <div class="imp-who">对照：<span class="link" data-go="${x.whoGo}">${esc(x.who)}</span></div>
          <div class="imp-why">${esc(x.why)}</div>
          <div class="imp-fix">建议：${esc(x.fix)}</div>
          <div class="imp-acts">
            ${x.lv === 'green'
              ? `<button class="btn btn-sm" data-act="impact-use" data-i="${i}">纳入结论（沿用）</button>
                 <button class="btn btn-sm" data-act="impact-ok" data-i="${i}">${x.acked ? '已标记' : '不用'}</button>`
              : `<button class="btn btn-sm" data-act="impact-todo" data-i="${i}">收进「还没定」</button>
                 <button class="btn btn-sm" data-act="impact-ok" data-i="${i}">${x.acked ? '已标记' : '已知，不改'}</button>`}
            <button class="btn btn-sm btn-ghost" data-go="${x.whoGo}">看出处</button>
          </div>
        </div>
      </div>`).join('')}
      <div class="imp-foot">
        <span>检查范围：${esc(im.scope)}</span>
        <button class="link" data-act="impact-recheck">重新检查</button>
      </div>
    </div>` : ''}
  </div>`;
}

const FRESH = {
  solo: {
    h: '说说你想解决什么问题',
    sub: '一句话就够，剩下的我来追问。不确定怎么开口？点一个开始：',
    chips: [
      ['登录验证码经常收不到，登录流程想改一版', '登录验证码收不到，怎么改'],
      ['退款按钮点两次会重复提交，怎么防', '退款重复提交怎么防'],
      ['会员权益页信息太密，要不要加套餐对比', '权益页要不要加对比表'],
    ],
    tip: '问题复杂就别一个人想：切到「<b>辩论</b>」让正反方吵一轮，或「<b>专家团</b>」把研发、设计、安全拉进群。',
  },
  debate: {
    h: '抛一个能被吵起来的命题',
    sub: '要「该不该 / 要不要」这种二选一，别问开放题——开放题辩不起来：',
    chips: [
      ['登录该不该拆成两步？', '登录该不该拆成两步'],
      ['退款防重该前端禁用还是后端幂等？', '退款防重靠前端还是后端'],
      ['会员权益页要不要加套餐对比表？', '权益页要不要加对比'],
    ],
    tip: '辩论默认 2 轮 + 裁判逐点判定；分歧大的点会自动进结论的「还没定」。',
  },
  panel: {
    h: '把要牵动的人拉进来',
    sub: '一句话说清要改什么，专家各说自己那一段：',
    chips: [
      ['登录改版要拉研发、设计、安全一起看', '登录改版拉谁一起看'],
      ['退款防重涉及研发 / 财务 / 客服，怎么分工', '退款防重怎么分工'],
      ['权益页改版要不要先做数据验证', '权益页要不要先验证'],
    ],
    tip: '进群后点右上角头像可以继续邀请；主持人只收敛分歧，不替你拍板。',
  },
  compare: {
    h: '同一个问题，让两个模型各答一遍',
    sub: '越具体的判断题，两个模型的分歧越有价值：',
    chips: [
      ['登录拆两步到底掉不掉转化，两边各说各的', '拆两步到底掉不掉转化'],
      ['退款防重的最小可行方案是什么', '退款防重的最小方案'],
      ['权益页加对比表会不会让选择更难', '加对比表会不会更难选'],
    ],
    tip: '回答会并排显示，每一条都能单独「＋收进」，最后按你挑的点生成需求。',
  },
};

function freshIntro(t) {
  const f = FRESH[t.mode] || FRESH.solo;
  return `<div class="fresh">
    <div class="fresh-h">${f.h}</div>
    <div class="fresh-sub">${f.sub}</div>
    <div class="fresh-chips">
      ${f.chips.map(([v, l]) => `<span class="ai-chip" data-act="chat-open" data-t="${esc(v)}">${esc(l)}</span>`).join('')}
    </div>
    <div class="fresh-tip">${f.tip}</div>
  </div>`;
}

function debateMsg(m) {
  const pro = m.side === 'pro';
  return `<div class="msg"><div class="msg-av ${pro ? 'pro' : 'con'}">${pro ? '正' : '反'}</div>
    <div class="msg-body">
      <div class="msg-name">${pro ? '正方' : '反方'}
        <span class="round">第 ${m.round} 轮</span>
        <span class="claim ${pro ? 'pro' : 'con'}">${m.claim}</span></div>
      <div class="bubble ${pro ? 'pro' : 'con'}">${m.text}</div>
    </div></div>`;
}

function judgeCard(m, t) {
  return `<div class="msg"><div class="msg-av judge">判</div><div class="msg-body">
    <div class="msg-name">裁判 <span class="jtag">不站队，只收敛分歧</span></div>
    <div class="judge">
      <div class="judge-h">交锋 ${m.verdict.length} 点 · 逐点判定</div>
      ${m.verdict.map((v, i) => `<div class="judge-row">
        <span class="chip ${v.win === 'pro' ? 'chip-green' : v.win === 'con' ? 'chip-red' : 'chip-gray'}">${v.win === 'pro' ? '正方胜' : v.win === 'con' ? '反方胜' : '共识'}</span>
        <div class="judge-main"><b>${v.t}</b><div class="judge-why">${v.why}</div></div>
        <button class="pick-mini" data-act="pick" data-k="${esc(v.t)}" data-src="裁判">${isPicked(t, v.t) ? '✓ 已收' : '＋ 收进'}</button>
      </div>`).join('')}
      <div class="judge-foot">
        <span>判定可以直接进结论，不用你再整理一遍；分歧大的点会自动进「还没定」</span>
      </div>
    </div></div></div>`;
}

function expertMsg(m, t) {
  if (m.host) {
    return `<div class="msg"><div class="msg-av host">主</div><div class="msg-body">
      <div class="msg-name">主持人 <span class="jtag">只收敛，不替你拍板</span></div>
      <div class="bubble host">${m.text}</div>
      <div style="display:flex;gap:6px;margin-top:8px">
        <button class="btn btn-sm" data-act="chat-mode" data-m="debate">就分歧再辩一轮</button>
      </div></div></div>`;
  }
  return `<div class="msg"><div class="msg-av" style="background:${m.color}1a;color:${m.color}">${m.tag}</div>
    <div class="msg-body">
      <div class="msg-name">${esc(m.who)} <span class="role-chip">${esc(m.tag)}</span></div>
      <div class="bubble">${m.text}</div>
      ${m.suggest ? `<div class="suggest">
        <span class="sg-h">建议</span><span style="flex:1">${m.suggest}</span>
        <button class="pick-mini" data-act="pick" data-k="${esc(m.suggest)}" data-src="${esc(m.who)}">${isPicked(t, m.suggest) ? '✓ 已收' : '＋ 收进'}</button>
      </div>` : ''}
    </div></div>`;
}

function compareMsg(m, t) {
  const side = t.mode === 'compare';
  return `<div class="msg"><div class="msg-av">AI</div><div class="msg-body">
    <div class="msg-name">${m.models.length} 个模型${side ? '并排对比' : '（单列）'}</div>
    <div class="${side ? 'compare' : ''}">
      ${m.models.map((md, mi) => `
        <div class="mcard ${side ? '' : 'stacked'}">
          <div class="mcard-h"><b>${esc(md.name)}</b>
            <span class="chip ${md.tone === 'red' ? 'chip-red' : 'chip-green'}">结论相反</span></div>
          <div class="mcard-b">${md.text}</div>
          ${side && md.points ? `<div class="pick-list">
            ${md.points.map((p) => `<div class="pick-item ${isPicked(t, p) ? 'on' : ''}" data-act="pick" data-k="${esc(p)}" data-src="${esc(md.name.split(' · ')[0])}">
              <span class="pk-box">${isPicked(t, p) ? '✓' : '＋'}</span><span>${esc(p)}</span></div>`).join('')}
          </div>` : ''}
        </div>`).join('')}
    </div>
    ${side ? renderDivergence(t) : ''}
  </div></div>`;
}

function isPicked(t, key) { return (t.picked || []).indexOf(key) >= 0; }

function renderDivergence(t) {
  const d = t.divergence;
  if (!d) return '';
  return `
  <div class="divergence">
    <div class="dv-head"><span>★</span><span>分歧点 ${d.count} 个</span>
      <span class="dv-actions">
        <button class="btn btn-sm" data-act="attr">裁判归因</button>
        <button class="btn btn-sm btn-primary" data-act="synth">合成第三稿</button>
      </span>
    </div>
    <div class="dv-list">
      ${d.points.map((p) => `<div class="dv-item"><b>·</b><span>${esc(p.t)}：<b>${esc(p.a)}</b> vs <b>${esc(p.b)}</b></span></div>`).join('')}
    </div>
  </div>`;
}

function renderDivergenceExtra(t) {
  return `${threadExtra.attribution ? `
    <div class="dv-extra" style="margin-top:10px;border:1px solid var(--amber-line);border-radius:9px">
      <div style="font-size:11.5px;color:var(--amber);font-weight:600;margin-bottom:5px">裁判归因 · 指定模型 B 复核</div>
      <div style="line-height:1.75;font-size:12.3px">分歧根源：模型 A 依据行业平均值（含强引导流程），模型 B 依据可用性原则推导。
      <b>你的场景更接近 B</b>——62% 用户首屏已填完手机号，不存在"流程变长"的感知。</div>
    </div>` : ''}
    ${threadExtra.synth ? `
    <div class="dv-extra" style="margin-top:10px;border:1px solid var(--brand-line);border-radius:9px">
      <div style="font-size:11.5px;color:var(--brand);font-weight:600;margin-bottom:5px">合成第三稿 · 每段标注来源</div>
      <div style="line-height:1.8;font-size:12.3px">
        1. 保持单页表单，验证码框置为「手机号校验通过后才可点击」<span class="chip chip-gray">来源 A+B</span><br>
        2. 错误提示细分为 4 类文案<span class="chip chip-green">共识</span><br>
        3. <span style="background:#fff5cf;padding:0 3px;border-radius:3px">待决策：第二屏流失率取 8% 还是 3%</span><br>
        4. <span style="background:#fff5cf;padding:0 3px;border-radius:3px">待决策：是否加进度指示器</span>
      </div>
      <div style="margin-top:9px;display:flex;gap:6px">
        <button class="btn btn-sm" data-act="adopt-part">只采纳 1、2 条</button>
      </div>
    </div>` : ''}`;
}

/* ---------- 结论（原「结论卡」，现在长在需求里） ---------- */
function decisionPane(id) {
  const need = DB.deliverables.find((x) => x.id === id) || DB.deliverables[0];
  const chat = need.chat;
  const dc = chat ? DB.decisions[chat] : null;

  if (!dc) {
    const t = chat ? DB.threads[chat] : null;
    return `<div class="card-body" style="padding:0">
      <div class="start-empty">
        <div class="ico-big">◇</div>
        <h3>${t ? '聊得差不多了，还差一步' : '这条需求还没有结论'}</h3>
        <p>${t
          ? '对话里已经吵清楚了几件事，把它们落成「已定 / 否掉 / 还没定」三栏，<br>原型才有生成依据——不会拿一段聊天记录去画页面。'
          : '需求不是从文档开始的，是从「聊清楚」开始的。<br>先开一个对话，把要解决什么、不做什么聊出来。'}</p>
        ${t
          ? `<button class="btn btn-primary" data-act="chat-mkdc" data-t="${t.id}">生成结论</button>
             <div class="hint">来源：对话「${esc(t.title)}」· ${modeName(t.mode)}</div>`
          : `<button class="btn btn-primary" data-act="go-ws" data-need="${id}">回到会话</button>
             <div class="hint">也可以先在「收集箱」找一条线索带过来</div>`}
      </div>
    </div>`;
  }

  return `<div class="dc-head">
      <div>
        <div style="font-size:12.8px;font-weight:600">${esc(dc.title)} <span class="chip chip-brand">${dc.version}</span></div>
        <div style="font-size:11.5px;color:var(--text-3);margin-top:3px">
          来自对话「${esc(chat ? DB.threads[chat].title : '—')}」· ${dc.updated} ·
          ${dc.decided.length} 条已定 / ${dc.rejected.length} 条否掉 / ${dc.pending.length} 条待定</div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-sm" data-act="dc-edit">编辑</button>
        <button class="btn btn-sm" data-act="dc-more">···</button>
        ${NS(id).protoReady ? '<button class="btn btn-sm" data-go="#/design/' + id + '">打开原型</button>'
          : `<button class="btn btn-sm btn-primary" data-act="gen-proto" data-need="${id}">从结论生成原型</button>`}
      </div>
    </div>

    <div class="dc-grid">
      <div class="stack">
        <div class="dc-block">
          <div class="dc-h">① 定了什么 <span class="cnt">${dc.decided.length} 条 · 会成为原型的生成输入</span></div>
          ${dc.decided.map((x) => `
            <div class="dc-item">
              <b>${esc(x.t)}</b>
              <div class="dc-basis">依据：${esc(x.basis)}</div>
              <span class="dc-src">${esc(x.from)}</span>
            </div>`).join('')}
        </div>

        <div class="dc-block">
          <div class="dc-h">② 否了什么 <span class="cnt">${dc.rejected.length} 条 · 防止后面绕回来</span></div>
          ${dc.rejected.map((x) => `
            <div class="dc-item">
              <b style="color:var(--text-2)">${esc(x.t)}</b>
              <div class="dc-basis">否掉理由：${esc(x.why)}</div>
            </div>`).join('')}
        </div>
      </div>

      <div class="stack">
        <div class="dc-block warn">
          <div class="dc-h">③ 还没定 <span class="cnt">${dc.pending.length} 条</span></div>
          <div class="dc-item" style="padding-top:6px;padding-bottom:6px">
            ${dc.pending.map((p) => `
              <div class="dc-pend">
                <span style="color:var(--amber)">·</span>
                <span style="flex:1">${esc(p.t)}</span>
                <span class="who">${p.owner} · ${p.due}</span>
              </div>`).join('')}
            <div style="font-size:11px;color:#8a6415;margin-top:6px">这些项会带进原型并标「待决策」，不会假装已定</div>
          </div>
        </div>

        <div class="dc-block">
          <div class="dc-h">④ 依据来源</div>
          <div class="dc-item" style="padding-top:6px">
            ${dc.sources.map((s) => `<div style="padding:3px 0;font-size:12.2px;color:var(--text-2)">
              <span class="link" data-go="#/library">${esc(s)}</span></div>`).join('')}
          </div>
        </div>

        ${historyRefCard(need)}
      </div>
    </div>`;
}

/* ---------- 历史需求引用（归档需求当知识库用，且能反查被谁引用） ---------- */
function refsOf(id) { return DB.deliverables.filter((x) => (x.refs || []).includes(id)); }

function historyRefCard(need) {
  const refs = (need.refs || []).map((id) => DB.deliverables.find((x) => x.id === id)).filter(Boolean);
  return `<div class="dc-block">
    <div class="dc-h" style="display:flex;align-items:center;gap:8px">⑤ 历史需求参考
      <span class="cnt">${refs.length} 条 · 过去怎么定的，直接查</span>
      <button class="link" style="margin-left:auto" data-act="ref-pick" data-need="${need.id}">＋ 引用</button>
    </div>
    ${refs.length ? refs.map((r) => {
      const a = r.archive || {};
      const pts = a.decided || [];
      return `<div class="ref-item">
        <div class="ref-h"><b>${esc(r.name)}</b>
          <span class="chip chip-gray">${esc(a.ver || '已交付')}</span>
          <span class="ref-meta">${esc(a.at || '')} · ${a.pages || 0} 屏 · ${pts.length} 条结论</span>
          <span class="link" style="margin-left:auto" data-go="#/make/${r.id}">看当时</span></div>
        ${pts.length ? pts.map((x, i) => `
          <div class="ref-point"><span style="flex:1">· ${esc(x.t)}<em>${esc(x.why)}</em></span>
            <button class="pick-mini" data-act="ref-adopt" data-from="${r.id}" data-i="${i}" data-need="${need.id}">＋ 沿用</button></div>`).join('')
          : '<div class="ref-point" style="color:var(--text-3)">这条需求的归档里没有可沿用的结论</div>'}
      </div>`;
    }).join('') : `<div class="ref-empty">还没有引用历史需求。<br>归档需求不会被丢掉——它像知识库条目一样能查、能被沿用某条结论，不用重新吵一遍。</div>`}
  </div>`;
}


/* ---------- 收件箱 ---------- */
let INBOX = [
  { t: '登录验证码收不到', s: '产品-需求群 · 张研发', tag: '体验', rice: 'R 8 · I 6 · C 5 · E 3' },
  { t: '退款按钮可重复提交', s: '客服工单 #8821', tag: '缺陷', rice: 'R 9 · I 8 · C 4 · E 2', chat: 't2' },
  { t: '会员权益页希望加对比', s: '用户访谈 2026-09', tag: '增长', rice: 'R 5 · I 4 · C 6 · E 5' },
  { t: '导出报表支持 CSV', s: '销售侧反馈', tag: '内部', rice: 'R 4 · I 3 · C 8 · E 2' },
];

function renderInbox() {
  return `<div class="page">
    <div class="page-head"><div>
      <div class="crumb"><a data-go="#/today">首页</a> / 收集箱</div>
      <h1 class="page-title">需求收集箱</h1>
      <p class="page-sub">${INBOX.length} 条 · 已做一次去重，2 条疑似重复</p>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn" data-act="inbox-rice">重算 RICE</button>
      <button class="btn btn-primary" data-act="inbox-new">＋ 录入</button>
    </div></div>
    <div class="card"><div class="card-body" style="padding:0">
      ${INBOX.map((i, idx) => `
        <div class="res-item" style="display:flex;align-items:center;gap:12px">
          <span class="dot" style="background:var(--brand)"></span>
          <div style="flex:1;min-width:0">
            <div style="font-weight:500;font-size:12.8px">
              ${i.chat ? `<span class="link" data-go="#/think/${i.chat}">${i.t}</span>` : `<span>${i.t}</span>`}
              <span class="chip ${i.tag === '已打标' ? 'chip-green' : 'chip-gray'}">${i.tag}</span></div>
            <div style="font-size:11.5px;color:var(--text-3);margin-top:3px">${i.s} · 建议 ${i.rice}</div>
          </div>
          <button class="btn btn-sm" data-act="tag-${idx}">打标</button>
          <button class="btn btn-sm" data-act="inbox-tochat" data-i="${idx}">去聊需求</button>
        </div>`).join('')}
    </div></div>
  </div>`;
}
