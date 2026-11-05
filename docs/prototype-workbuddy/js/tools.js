/* =========================================================
   工具台（插件）
   ---------------------------------------------------------
   首页不再放「继续聊 / 看结论 / 出原型 / 查资料」这类固定入口，
   改成一组可调用、可安装的插件。已安装的两个是真的能用的编辑器：
     流程图   —— 交互参考 LogicFlow / AntV X6（节点 + 端口 + 连线）
     思维导图 —— 交互参考 SimpleMindMap / mind-elixir（Tab 子级 / Enter 同级 / 自动布局）
   纯原生实现，不引外部依赖，file:// 打开也能用。
   ========================================================= */

const TOOLS = [
  {
    k: 'flow', n: '流程图', d: '拖节点、连箭头，把业务流程画清楚',
    bg: '#eef4ff', c: '#3b6fd4', ico: 'flow', base: 'LogicFlow',
  },
  {
    k: 'mind', n: '思维导图', d: '一个中心往外长，把想法摊开再收拢',
    bg: '#f1ecfe', c: '#6b5bd2', ico: 'mind', base: 'SimpleMindMap',
  },
];

const MORE_TOOLS = [
  { k: 'board', n: '白板', d: '自由画布，贴原型截图和批注', bg: '#fff2e8', c: '#c47c07' },
  { k: 'journey', n: '用户旅程图', d: '阶段 × 触点 × 情绪，定位断点', bg: '#eaf7f1', c: '#1a7d59' },
  { k: 'story', n: '用户故事地图', d: '按活动切分，切出 MVP 范围', bg: '#fdeeee', c: '#c04a4a' },
  { k: 'rice', n: 'RICE 排序', d: '影响面 / 成本给需求池打分', bg: '#eef4ff', c: '#3b6fd4' },
];

const TOOL_ICON = {
  flow: '<rect x="3" y="3.2" width="7" height="5" rx="1.4"/><rect x="14" y="15.6" width="7" height="5" rx="1.4"/><path d="M6.5 8.2v4.4a2.6 2.6 0 002.6 2.6h4.9"/>',
  mind: '<circle cx="5.4" cy="12" r="2.6"/><circle cx="17" cy="5.6" r="2.2"/><circle cx="17" cy="12" r="2.2"/><circle cx="17" cy="18.4" r="2.2"/><path d="M7.9 11l6.9-4.6M8 12h6.8M7.9 13l6.9 4.6"/>',
  board: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M7 20h10M12 17v3"/>',
  journey: '<path d="M3 16c3-6 5 2 8-3s5 4 10-2"/><circle cx="3" cy="16" r="1.4"/><circle cx="21" cy="11" r="1.4"/>',
  story: '<rect x="3" y="5" width="5" height="14" rx="1"/><rect x="10" y="5" width="5" height="9" rx="1"/><rect x="17" y="5" width="4" height="6" rx="1"/>',
  rice: '<path d="M5 19V9M12 19V5M19 19v-6"/>',
};

/* ---------- 首页：工具台 ---------- */
function renderToolShelf() {
  return `
  <div class="shelf-head">
    <div class="sec-label" style="margin:0">工具台</div>
    <button class="link shelf-more" data-act="tool-manage">管理插件 ›</button>
  </div>
  <div class="shelf">
    ${TOOLS.map((t) => `
      <div class="tool-card" data-go="#/tool/${t.k}">
        <div class="tool-ico" style="background:${t.bg};color:${t.c}">
          <svg viewBox="0 0 24 24">${TOOL_ICON[t.ico]}</svg>
        </div>
        <div class="tool-main">
          <div class="tool-n">${t.n}<span class="tool-on">已启用</span></div>
          <div class="tool-d">${t.d}</div>
        </div>
        <span class="tool-go">打开 ›</span>
      </div>`).join('')}
    ${MORE_TOOLS.slice(0, 2).map((t) => `
      <div class="tool-card ghost" data-act="tool-install-${t.k}">
        <div class="tool-ico" style="background:${t.bg};color:${t.c};opacity:.55">
          <svg viewBox="0 0 24 24">${TOOL_ICON[t.ico]}</svg>
        </div>
        <div class="tool-main">
          <div class="tool-n">${t.n}</div>
          <div class="tool-d">${t.d}</div>
        </div>
        <span class="tool-go">＋ 安装</span>
      </div>`).join('')}
  </div>`;
}

function openToolManage() {
  const row = (t, on) => `
    <div class="pl-row">
      <div class="pl-ico" style="background:${t.bg};color:${t.c}">
        <svg viewBox="0 0 24 24">${TOOL_ICON[t.ico]}</svg>
      </div>
      <div class="pl-main"><div class="pl-n">${t.n}</div><div class="pl-d">${t.d}</div></div>
      ${on
        ? '<span class="pl-on">已启用</span>'
        : `<button class="btn btn-sm" data-act="tool-install-${t.k}">＋ 安装</button>`}
    </div>`;
  openSheet(`<h3>插件</h3>
    <p>安装、启用和停用工具台里的插件 · 每个插件都能被对话直接调用</p>
    <div class="pl-sec">内置插件</div>
    ${TOOLS.map((t) => row(t, true)).join('')}
    <div class="pl-sec">可安装</div>
    ${MORE_TOOLS.map((t) => row(t, false)).join('')}
    <div style="font-size:11.5px;color:var(--text-3);margin-top:14px;line-height:1.7">
      已启用的插件会出现在首页工具台；在「聊需求」里说「画个流程图」也会直接调起。</div>
    <div style="margin-top:14px"><button class="btn btn-sm" data-act="sheet-close">关闭</button></div>`);
}

/* ---------- 工具页外壳 ---------- */
function renderTool(k) {
  const t = TOOLS.find((x) => x.k === k) || TOOLS[0];
  return `<div class="tool-page">
    <div class="tool-top">
      <button class="btn btn-sm" data-go="#/today">← 工具台</button>
      <div class="tool-ttl">
        <b>${t.n}</b>
        <span>${t.d} · 交互参考 ${t.base}</span>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        ${k === 'flow'
          ? '<button class="btn btn-sm" data-act="tool-layout">一键整理</button>'
          : '<button class="btn btn-sm" data-act="tool-fit">适应画布</button>'}
        <button class="btn btn-sm" data-act="tool-clear">清空</button>
        <button class="btn btn-primary btn-sm" data-act="tool-save">保存到需求</button>
      </div>
    </div>
    <div class="tool-body">
      <div class="tool-rail" id="toolRail"></div>
      <div class="tool-stage" id="toolStage" tabindex="0"></div>
    </div>
  </div>`;
}

/* =========================================================
   流程图
   ========================================================= */
let FC = null;
let fcLink = null;   // 正在拉的连线

function fcSeed() {
  FC = {
    nodes: [
      { id: 'n1', t: 'start', x: 56, y: 150, w: 100, h: 40, tx: '提出需求' },
      { id: 'n2', t: 'proc', x: 210, y: 142, w: 148, h: 56, tx: '澄清目标与边界' },
      { id: 'n3', t: 'dec', x: 410, y: 126, w: 156, h: 88, tx: '结论明确？' },
      { id: 'n4', t: 'proc', x: 618, y: 56, w: 140, h: 56, tx: '出原型' },
      { id: 'n5', t: 'end', x: 810, y: 64, w: 96, h: 40, tx: '交付' },
      { id: 'n6', t: 'proc', x: 618, y: 214, w: 140, h: 56, tx: '继续聊' },
    ],
    edges: [
      { f: 'n1', t: 'n2' }, { f: 'n2', t: 'n3' },
      { f: 'n3', t: 'n4', l: '是' }, { f: 'n4', t: 'n5' },
      { f: 'n3', t: 'n6', l: '否' },
    ],
    sel: null,
    seq: 7,
  };
}

function fcDraw() {
  const flowRail = document.getElementById('toolRail');
  const stage = document.getElementById('toolStage');
  if (!stage) return;

  flowRail.innerHTML = `
    <div class="rail-h">拖一种节点到画布</div>
    <div class="pal">
      ${[['start', '开始 / 结束'], ['proc', '处理'], ['dec', '判断']].map(([k, n]) => `
        <div class="pal-item" data-act="tool-add-${k}">
          <span class="pal-shape ${k}"></span>${n}</div>`).join('')}
    </div>
    <div class="rail-h" style="margin-top:18px">操作</div>
    <div class="rail-tip">
      · 拖节点移动<br>
      · 从节点右侧圆点拖到另一个节点 = 连线<br>
      · 双击节点改文案<br>
      · 选中后按 Delete 删除
    </div>`;

  const edge = (e) => {
    const a = FC.nodes.find((n) => n.id === e.f);
    const b = FC.nodes.find((n) => n.id === e.t);
    if (!a || !b) return '';
    const x1 = a.x + a.w, y1 = a.y + a.h / 2;
    const x2 = b.x, y2 = b.y + b.h / 2;
    const dx = Math.max(38, Math.abs(x2 - x1) * 0.45);
    const d = `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return `<g class="fc-edge-wrap" data-edge="${e.f}>${e.t}">
      <path d="${d}" class="fc-edge" marker-end="url(#fcArrow)"/>
      ${e.l ? `<rect x="${mx - 11}" y="${my - 10}" width="22" height="17" rx="4" fill="#fff" stroke="#ececec"/>
        <text x="${mx}" y="${my + 3}" class="fc-elabel">${e.l}</text>` : ''}
    </g>`;
  };

  const node = (n) => {
    const sel = FC.sel === n.id;
    const cls = `fc-node ${n.t} ${sel ? 'sel' : ''}`;
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    let shape = '';
    if (n.t === 'dec') {
      shape = `<polygon points="${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}" class="${cls}"/>`;
    } else {
      const r = n.t === 'start' || n.t === 'end' ? n.h / 2 : 9;
      shape = `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${r}" class="${cls}"/>`;
    }
    return `<g class="fc-g" data-node="${n.id}">
      ${shape}
      <text x="${cx}" y="${cy + 4}" class="fc-label">${esc(n.tx)}</text>
      <circle cx="${n.x + n.w + 1}" cy="${cy}" r="4.5" class="fc-port" data-port="${n.id}"/>
    </g>`;
  };

  const rubber = FC.linkLine
    ? `<path d="M${FC.linkLine.x1} ${FC.linkLine.y1} L${FC.linkLine.x2} ${FC.linkLine.y2}"
        fill="none" stroke="#1a1a1a" stroke-width="1.2" stroke-dasharray="4 3"/>`
    : '';

  stage.innerHTML = `<svg id="fcSvg" width="1120" height="620" viewBox="0 0 1120 620">
    <defs>
      <marker id="fcArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L10 5L0 10z" fill="#a8a8a8"/>
      </marker>
      <pattern id="fcGrid" width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="1" fill="#ececec"/>
      </pattern>
    </defs>
    <rect width="1120" height="620" fill="url(#fcGrid)"/>
    ${FC.edges.map(edge).join('')}
    ${rubber}
    ${FC.nodes.map(node).join('')}
  </svg>`;

  fcBind();
}

function fcBind() {
  const stage = document.getElementById('toolStage');
  const svg = document.getElementById('fcSvg');
  if (!stage || !svg) return;

  /* 坐标一律相对当前 svg 实时换算：任何一次重绘都会换掉 svg 元素，
     所以事件里不能缓存旧的 svg 引用 */
  const pos = (ev) => {
    const s = document.getElementById('fcSvg');
    const r = s.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };

  /* 只切换选中样式，不整层重画 */
  const markSel = () => {
    const s = document.getElementById('fcSvg');
    if (!s) return;
    s.querySelectorAll('.fc-g').forEach((g) => {
      const shape = g.querySelector('.fc-node');
      if (shape) shape.classList.toggle('sel', g.dataset.node === FC.sel);
    });
  };

  svg.onmousedown = (ev) => {
    if (ev.button !== 0) return;
    const port = ev.target.closest('[data-port]');
    const g = ev.target.closest('[data-node]');

    /* ① 从右侧端口拉一条线 */
    if (port) {
      const id = port.dataset.port;
      const n = FC.nodes.find((x) => x.id === id);
      const start = { x: n.x + n.w, y: n.y + n.h / 2 };
      const move = (e) => {
        const p = pos(e);
        FC.linkLine = { x1: start.x, y1: start.y, x2: p.x, y2: p.y };
        fcRedrawEdges();
      };
      const up = (e) => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        const t = e.target && e.target.closest ? e.target.closest('[data-node]') : null;
        if (t && t.dataset.node !== id) {
          const dup = FC.edges.some((x) => x.f === id && x.t === t.dataset.node);
          if (!dup) FC.edges.push({ f: id, t: t.dataset.node });
        }
        FC.linkLine = null;
        fcDraw();
      };
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
      ev.preventDefault();
      return;
    }

    if (!g) { FC.sel = null; markSel(); return; }

    /* ② 拖动节点 */
    const id = g.dataset.node;
    const n = FC.nodes.find((x) => x.id === id);
    FC.sel = id;
    markSel();
    const p0 = pos(ev);
    const dx = p0.x - n.x, dy = p0.y - n.y;

    const move = (e) => {
      const p = pos(e);
      n.x = Math.max(4, Math.round(p.x - dx));
      n.y = Math.max(4, Math.round(p.y - dy));
      const s = document.getElementById('fcSvg');
      const el = s && s.querySelector('[data-node="' + id + '"]');
      if (!el) return;
      const shape = el.querySelector('rect,polygon');
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
      if (n.t === 'dec') {
        shape.setAttribute('points',
          cx + ',' + n.y + ' ' + (n.x + n.w) + ',' + cy + ' ' + cx + ',' + (n.y + n.h) + ' ' + n.x + ',' + cy);
      } else {
        shape.setAttribute('x', n.x);
        shape.setAttribute('y', n.y);
      }
      el.querySelectorAll('text').forEach((t) => {
        t.setAttribute('x', cx); t.setAttribute('y', cy + 4);
      });
      const pt = el.querySelector('[data-port]');
      if (pt) { pt.setAttribute('cx', n.x + n.w + 1); pt.setAttribute('cy', cy); }
      fcRedrawEdges();
    };
    const up = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      fcDraw();
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
    ev.preventDefault();
  };

  /* 双击改文案 */
  svg.ondblclick = (ev) => {
    const g = ev.target.closest('[data-node]');
    if (!g) return;
    const n = FC.nodes.find((x) => x.id === g.dataset.node);
    const inp = document.createElement('input');
    inp.className = 'fc-edit';
    inp.value = n.tx;
    inp.style.left = (n.x + 6) + 'px';
    inp.style.top = (n.y + n.h / 2 - 13) + 'px';
    inp.style.width = Math.max(90, n.w - 8) + 'px';
    stage.appendChild(inp);
    inp.focus(); inp.select();
    const done = () => {
      const v = inp.value.trim();
      if (v) n.tx = v;
      n.w = Math.max(96, v.length * 13 + 34);
      inp.remove();
      fcDraw();
    };
    inp.onblur = done;
    inp.onkeydown = (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') inp.remove(); };
  };

  /* 删除 */
  stage.onkeydown = (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && FC.sel) {
      FC.nodes = FC.nodes.filter((n) => n.id !== FC.sel);
      FC.edges = FC.edges.filter((x) => x.f !== FC.sel && x.t !== FC.sel);
      FC.sel = null;
      fcDraw();
      e.preventDefault();
    }
  };
}

/* 拖拽时只重画连线，避免整层闪烁 */
function fcRedrawEdges() {
  const svg = document.getElementById('fcSvg');
  if (!svg || !FC) return;
  svg.querySelectorAll('.fc-edge-wrap,.fc-tmp,.fc-rubber').forEach((x) => x.remove());
  const ns = 'http://www.w3.org/2000/svg';
  FC.edges.forEach((e) => {
    const a = FC.nodes.find((n) => n.id === e.f);
    const b = FC.nodes.find((n) => n.id === e.t);
    if (!a || !b) return;
    const x1 = a.x + a.w, y1 = a.y + a.h / 2;
    const x2 = b.x, y2 = b.y + b.h / 2;
    const dx = Math.max(38, Math.abs(x2 - x1) * 0.45);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`);
    path.setAttribute('class', 'fc-edge fc-tmp');
    path.setAttribute('marker-end', 'url(#fcArrow)');
    svg.insertBefore(path, svg.querySelector('.fc-g'));
  });
  if (FC.linkLine) {
    const l = document.createElementNS(ns, 'path');
    l.setAttribute('d', `M${FC.linkLine.x1} ${FC.linkLine.y1} L${FC.linkLine.x2} ${FC.linkLine.y2}`);
    l.setAttribute('class', 'fc-rubber');
    l.setAttribute('fill', 'none');
    l.setAttribute('stroke', '#1a1a1a');
    l.setAttribute('stroke-width', '1.2');
    l.setAttribute('stroke-dasharray', '4 3');
    svg.appendChild(l);
  }
}

function fcAddNode(t) {
  const n = {
    id: 'n' + (FC.seq++), t,
    x: 120 + (FC.seq % 5) * 26, y: 330 + (FC.seq % 4) * 22,
    w: t === 'dec' ? 140 : 120, h: t === 'dec' ? 78 : 48,
    tx: t === 'start' ? '开始' : t === 'dec' ? '判断条件？' : '新步骤',
  };
  FC.nodes.push(n);
  FC.sel = n.id;
  fcDraw();
}

/* 简单分层整理：按连线做从左到右的分层（有环也不会死循环） */
function fcLayout() {
  if (!FC.nodes.length) return;
  const layer = {};
  const indeg = {};
  FC.nodes.forEach((n) => { indeg[n.id] = 0; });
  FC.edges.forEach((e) => { indeg[e.t] = (indeg[e.t] || 0) + 1; });
  let roots = FC.nodes.filter((n) => !indeg[n.id]);
  if (!roots.length) roots = [FC.nodes[0]];

  const seen = {};
  const q = [];
  roots.forEach((r) => { seen[r.id] = 1; layer[r.id] = 0; q.push(r); });
  while (q.length) {
    const cur = q.shift();
    FC.edges.filter((e) => e.f === cur.id).forEach((e) => {
      if (seen[e.t]) return;          // 已经排过层，跳过，避免环里反复入队
      const next = FC.nodes.find((n) => n.id === e.t);
      if (!next) return;
      seen[e.t] = 1;
      layer[e.t] = Math.min((layer[cur.id] || 0) + 1, 6);
      q.push(next);
    });
  }

  const cols = {};
  FC.nodes.forEach((n) => {
    const L = layer[n.id] != null ? layer[n.id] : 0;
    (cols[L] = cols[L] || []).push(n);
  });
  Object.keys(cols).forEach((L) => {
    cols[L].forEach((n, i) => {
      n.x = 56 + Number(L) * 196;
      n.y = 60 + i * 108;
    });
  });
  FC.sel = null;
  fcDraw();
}

/* =========================================================
   思维导图
   ========================================================= */
let MM = null;

function mmSeed() {
  MM = {
    root: {
      id: 'm1', text: '登录改版', open: true, children: [
        {
          id: 'm2', text: '问题', open: true, children: [
            { id: 'm3', text: '验证码无反馈', open: true, children: [] },
            { id: 'm4', text: '重复获取 18%', open: true, children: [] },
          ],
        },
        {
          id: 'm5', text: '方案', open: true, children: [
            { id: 'm6', text: '拆两步', open: true, children: [] },
            { id: 'm7', text: '单页加信息块', open: true, children: [] },
          ],
        },
        {
          id: 'm8', text: '待定', open: true, children: [
            { id: 'm9', text: '账号锁定态', open: true, children: [] },
          ],
        },
      ],
    },
    sel: 'm1',
    seq: 10,
  };
}

function mmWalk(n, fn, parent) {
  fn(n, parent);
  (n.children || []).forEach((c) => mmWalk(c, fn, n));
}

function mmFind(id) {
  let hit = null;
  mmWalk(MM.root, (n) => { if (n.id === id) hit = n; });
  return hit;
}

function mmParent(id) {
  let hit = null;
  mmWalk(MM.root, (n) => {
    (n.children || []).forEach((c) => { if (c.id === id) hit = n; });
  });
  return hit;
}

/* 横向树布局：叶子按顺序占行，父节点取子节点中点 */
function mmLayout() {
  const H = 36, GAP = 14, DX = 196;
  let y = 0;
  const place = (n, depth) => {
    n._d = depth;
    n._w = Math.max(84, n.text.length * 13 + 30);
    if (!n.open || !n.children.length) {
      n._y = y;
      y += H + GAP;
      return;
    }
    n.children.forEach((c) => place(c, depth + 1));
    n._y = (n.children[0]._y + n.children[n.children.length - 1]._y) / 2;
    void H;
  };
  place(MM.root, 0);
  let maxX = 0, maxY = 0;
  mmWalk(MM.root, (n) => {
    n._x = 40 + n._d * DX;
    maxX = Math.max(maxX, n._x + n._w);
    maxY = Math.max(maxY, n._y + H);
  });
  return { w: maxX + 80, h: maxY + 60, H };
}

function mmDraw() {
  const rail = document.getElementById('toolRail');
  const stage = document.getElementById('toolStage');
  if (!stage) return;
  if (rail) {
    rail.innerHTML = `
      <div class="rail-h">快捷键</div>
      <div class="rail-tip">
        <b>Tab</b> 加子节点<br>
        <b>Enter</b> 加同级<br>
        <b>双击</b> 改文案<br>
        <b>Delete</b> 删除该节点<br>
        <b>点击圆点</b> 收起 / 展开
      </div>
      <div class="rail-h" style="margin-top:18px">说明</div>
      <div class="rail-tip">点一下画布再按键；节点会自动排版，不用手动挪。</div>`;
  }

  const box = mmLayout();
  const link = (p, c) => {
    const x1 = p._x + p._w, y1 = p._y + box.H / 2;
    const x2 = c._x, y2 = c._y + box.H / 2;
    const mx = (x1 + x2) / 2;
    return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" class="mm-link"/>`;
  };

  const nodes = [];
  const links = [];
  const draw = (n) => {
    (n.children || []).forEach((c) => { links.push(link(n, c)); draw(c); });
    const sel = MM.sel === n.id;
    const isRoot = n === MM.root;
    const cls = `mm-node ${isRoot ? 'root' : ''} ${sel ? 'sel' : ''}`;
    nodes.push(`<g class="mm-g" data-mind="${n.id}">
      <rect x="${n._x}" y="${n._y}" width="${n._w}" height="${box.H}" rx="${isRoot ? 10 : 8}" class="${cls}"/>
      <text x="${n._x + n._w / 2}" y="${n._y + box.H / 2 + 4}" class="mm-label ${isRoot ? 'root' : ''}">${esc(n.text)}</text>
      ${n.children && n.children.length
        ? `<circle cx="${n._x + n._w}" cy="${n._y + box.H / 2}" r="5" class="mm-dot ${n.open ? 'open' : ''}" data-fold="${n.id}"/>`
        : ''}
    </g>`);
  };
  draw(MM.root);

  stage.innerHTML = `<svg id="mmSvg" width="${box.w}" height="${box.h}" viewBox="0 0 ${box.w} ${box.h}">
    <rect width="${box.w}" height="${box.h}" fill="#fff"/>
    ${links.join('')}
    ${nodes.join('')}
  </svg>`;

  mmBind();
}

function mmBind() {
  const stage = document.getElementById('toolStage');
  const svg = document.getElementById('mmSvg');
  if (!stage || !svg) return;

  svg.onclick = (ev) => {
    const fold = ev.target.closest('[data-fold]');
    if (fold) {
      const n = mmFind(fold.dataset.fold);
      n.open = !n.open;
      mmDraw();
      ev.stopPropagation();
      return;
    }
    const g = ev.target.closest('[data-mind]');
    if (g) { MM.sel = g.dataset.mind; mmDraw(); }
    stage.focus();
  };

  svg.ondblclick = (ev) => {
    const g = ev.target.closest('[data-mind]');
    if (!g) return;
    const n = mmFind(g.dataset.mind);
    const r = svg.getBoundingClientRect();
    const inp = document.createElement('input');
    inp.className = 'fc-edit';
    inp.value = n.text;
    inp.style.left = (n._x + r.left - stage.getBoundingClientRect().left) + 'px';
    inp.style.top = (n._y + r.top - stage.getBoundingClientRect().top + 4) + 'px';
    inp.style.width = Math.max(100, n._w) + 'px';
    stage.appendChild(inp);
    inp.focus(); inp.select();
    const done = () => {
      const v = inp.value.trim();
      if (v) n.text = v;
      inp.remove();
      mmDraw();
    };
    inp.onblur = done;
    inp.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); done(); }
      if (e.key === 'Escape') inp.remove();
    };
  };

  stage.onkeydown = (e) => {
    if (document.querySelector('.fc-edit')) return;
    const cur = MM.sel ? mmFind(MM.sel) : null;
    if (!cur) return;

    if (e.key === 'Tab') {
      e.preventDefault();
      const n = { id: 'm' + (MM.seq++), text: '新节点', open: true, children: [] };
      cur.open = true;
      cur.children.push(n);
      MM.sel = n.id;
      mmDraw();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const p = mmParent(cur.id);
      if (!p) return;
      const n = { id: 'm' + (MM.seq++), text: '新节点', open: true, children: [] };
      const i = p.children.findIndex((c) => c.id === cur.id);
      p.children.splice(i + 1, 0, n);
      MM.sel = n.id;
      mmDraw();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (cur === MM.root) return;
      e.preventDefault();
      const p = mmParent(cur.id);
      if (!p) return;
      p.children = p.children.filter((c) => c.id !== cur.id);
      MM.sel = p.id;
      mmDraw();
    }
  };
}

/* =========================================================
   绑定
   ========================================================= */
function bindTool(k) {
  if (k === 'mind') {
    if (!MM) mmSeed();
    mmDraw();
    const stage = document.getElementById('toolStage');
    if (stage) setTimeout(() => stage.focus(), 30);
  } else {
    if (!FC) fcSeed();
    fcDraw();
  }
}
