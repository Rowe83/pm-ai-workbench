/* ===== 做出来 / 画布 / 资料 / 设置 / 分享 ===== */

/* ---------- 阶段条 ---------- */
function pipelineHtml(stage, id) {
  return `<div class="pipeline">
    ${DB.STAGES.map((s, i) => `
      <div class="step ${i < stage ? 'done' : i === stage ? 'now' : ''}" data-act="stage-${i}" data-need="${id}">
        <span class="n">${i < stage ? '✓' : i + 1}</span>${s}
      </div>
      ${i < DB.STAGES.length - 1 ? '<span class="step-sep"></span>' : ''}`).join('')}
  </div>`;
}

/* ---------- 需求 · 下一步 ---------- */
function needFromHash() {
  const parts = (location.hash || '').slice(1).split('?')[0].split('/').filter(Boolean);
  if ((parts[0] === 'make' || parts[0] === 'design' || parts[0] === 'share') && parts[1]) return parts[1];
  return 'd1';
}
function nextAction(id) {
  const s = NS(id);
  const need = DB.deliverables.find((x) => x.id === id);
  const hasDc = !!(need && need.chat && DB.decisions[need.chat]);
  if (!hasDc) return { label: '聊出结论', act: 'go-ws', need: id };
  if (!s.protoReady) return { label: '生成原型', act: 'gen-proto', need: id };
  if (!s.protoFinal) return { label: '定稿', act: 'finalize', need: id };
  if (need && !need.ui) return { label: '关联 UI 定稿', act: 'ui-link', need: id };
  if (!s.docReady) return { label: '生成需求文档', act: 'gen-doc', need: id };
  if (need && need.tracking && !need.tracking.ready) return { label: '生成埋点需求', act: 'trk-gen', need: id };
  if (!s.pkgReady) return { label: '打包交付', act: 'pack', need: id };
  return { label: '已交付', act: '', disabled: true };
}

/* ---------- 需求 · 列表 ---------- */
function renderMakeList() {
  const list = DB.deliverables;
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a data-go="#/today">首页</a> / 需求池</div>
        <h1 class="page-title">需求池</h1>
        <p class="page-sub">一条需求一条流水线：聊需求 → 出原型 → 改原型 → 出文档 → 交付。结论也长在这里，不单独开门。</p>
      </div>
      <button class="btn btn-primary" data-act="make-new">＋ 新建需求</button>
    </div>
    <div class="make-list">
      ${list.length ? list.map((d) => {
        const st = stageOf(d.id);
        const s = NS(d.id);
        return `
        <div class="make-row" data-go="#/make/${d.id}">
          <div class="mr-main">
            <div class="mr-name">${esc(d.name)}
              <span class="stage-tag ${st === 4 ? 'done' : ''}">${DB.STAGES[st]}</span>
              ${d.archived ? '<span class="stage-tag done">归档</span>' : ''}
              ${d.archived && refsOf(d.id).length ? `<span class="stage-tag">被引用 ${refsOf(d.id).length}</span>` : ''}
            </div>
            <div class="mr-meta">
              <span>${esc(d.owner)}</span><span>·</span><span>更新于 ${d.updated}</span>
              <span>·</span><span>${d.chat ? '来自对话「' + esc((DB.threads[d.chat] || {}).title || '') + '」' : '还没有对话'}</span>
              ${s.protoReady ? `<span>·</span><span>${DB.proto.pages.length} 屏原型</span>` : ''}
            </div>
          </div>
          <div class="mr-badges">${stageBadges(d.id, st)}</div>
          <span class="cont-arrow">→</span>
        </div>`;
      }).join('') : `<div class="empty"><h4>还没有需求</h4><p>新建一条，从聊需求开始</p></div>`}
    </div>
  </div>`;
}

/* 一行只留一个「卡在哪一步」——5 个状态 chip 里通常 3 个是灰色的噪音 */
function stageBadges(id, st) {
  const need = DB.deliverables.find((x) => x.id === id) || {};
  if (st === 4 || need.archived) return '<span class="chip chip-green">已交付</span>';
  const na = nextAction(id);
  if (na.disabled) return '<span class="chip chip-green">已交付</span>';
  return `<span class="chip ${st === 0 ? 'chip-gray' : 'chip-amber'}">下一步：${na.label}</span>`;
}

/* ---------- 需求 · 详情 ----------
   详情页只放「会话里看不全」的产物：结论全量 / UI 定稿 / 图 / 文档 / 交付包。
   原型不在这里——画布本身就是原型，会话里的原型卡直接进画布，不必多设一站。 */
function renderMakeDetail(id, tab) {
  const d = DB.deliverables.find((x) => x.id === id) || DB.deliverables[0];
  const s = NS(d.id);
  const st = stageOf(d.id);
  const na = nextAction(d.id);
  const tabs = [
    { k: 'decision', t: '结论', v: d.chat && DB.decisions[d.chat] ? 'ok' : 'none' },
    { k: 'ui', t: 'UI 设计', v: d.ui ? 'ok' : 'none' },
    { k: 'diagram', t: '图', v: s.protoReady ? 'ok' : 'none' },
    { k: 'doc', t: '需求文档', v: s.docReady ? 'ok' : 'none' },
    { k: 'pkg', t: '交付包', v: s.pkgReady ? 'ok' : 'none' },
  ];
  const cur = tab || 'decision';

  if (d.archived) return renderArchived(d);

  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a data-go="#/today">首页</a> / <a data-go="#/make">需求</a> / <b>${esc(d.name)}</b></div>
        <h1 class="page-title">${esc(d.name)}</h1>
        <p class="page-sub">${d.chat
          ? `想法来自对话「<a data-go="#/think/${d.chat}">${esc((DB.threads[d.chat] || {}).title || '')}</a>」· 这里是这条需求唯一的主页`
          : '还没有对话 · 先聊清楚，再动手画'}</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-go="#/make/${d.id}">← 回到会话</button>
        ${s.protoReady && cur !== 'decision' ? `<button class="btn" data-go="#/design/${d.id}">打开原型</button>` : ''}
        ${cur === 'decision' ? ''
          : na.disabled ? `<button class="btn btn-primary" data-go="#/share/${d.id}">分享交付包</button>`
          /* 定稿要看着原型定，详情页没有原型视图，所以送去画布而不是就地弹确认 */
          : na.act === 'finalize' ? `<button class="btn btn-primary" data-go="#/design/${d.id}">去画布定稿</button>`
          : `<button class="btn btn-primary" data-act="${na.act}" data-need="${d.id}">${na.label}</button>`}
      </div>
    </div>

    ${pipelineHtml(st, d.id)}

    <div class="card">
      <div class="tabs">
        ${tabs.map((x) => `
          <div class="tab2 ${cur === x.k ? 'active' : ''}" data-act="tab-${d.id}-${x.k}">
            ${x.t}${x.v === 'ok' ? '<span class="ok">✓</span>'
              : x.v === 'none' ? '<span style="font-size:10.5px;color:#ccd1d3">—</span>' : ''}
          </div>`).join('')}
      </div>
      ${cur === 'decision' ? decisionPane(d.id) : ''}
      ${cur === 'ui' ? uiPane(d) : ''}
      ${cur === 'diagram' ? diagramPane(d.id) : ''}
      ${cur === 'doc' ? docPane(d.id) : ''}
      ${cur === 'pkg' ? pkgPane(d.id) : ''}
      ${cur === 'decision' || cur === 'ui' ? '' : statusbar(d.id)}
    </div>

    <div style="margin-top:18px">
      ${changeList(d.id)}
    </div>

    <div style="margin-top:16px;display:flex;align-items:center;gap:10px;font-size:11.8px;color:var(--text-3)">
      <span style="flex:1">不再改了？归档后变只读，仍可被其他需求引用。</span>
      <button class="btn btn-sm" data-act="need-archive" data-need="${d.id}">归档这条需求</button>
    </div>
  </div>`;
}

/* 已交付需求：只读归档视图 */
function renderArchived(d) {
  const a = d.archive || {};
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a data-go="#/today">首页</a> / <a data-go="#/make">需求</a> / <b>${esc(d.name)}</b></div>
        <h1 class="page-title">${esc(d.name)} <span class="chip chip-green" style="vertical-align:3px">已交付</span></h1>
        <p class="page-sub">${a.at} 交付 · 需求已归档，内容只读</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-go="#/share">看交付包快照</button>
        <button class="btn" data-act="need-copy" data-id="${d.id}">以它为模板新建</button>
      </div>
    </div>
    ${pipelineHtml(4, d.id)}
    <div class="card"><div class="card-body">
      <div class="arch-grid">
        ${[['交付版本', a.ver], ['屏数', a.pages + ' 屏'], ['需求文档', a.doc], ['评审人', a.reviewers + ' 人']].map((x) => `
          <div class="arch-item"><div class="arch-v">${x[1]}</div><div class="arch-k">${x[0]}</div></div>`).join('')}
      </div>

      ${(a.timeline || []).length ? `
      <div class="arch-sec">
        <div class="arch-h">迭代轨迹</div>
        <div class="timeline">
          ${a.timeline.map((x, i) => `<div class="tl-item ${i === a.timeline.length - 1 ? 'last' : ''}">
            <span class="tl-dot"></span>
            <div class="tl-body"><b>${esc(x.v)}</b><span class="tl-at">${esc(x.at)}</span>
              <div class="tl-note">${esc(x.note)}</div></div></div>`).join('')}
        </div>
      </div>` : ''}

      <div class="arch-sec">
        <div class="arch-h">被谁引用 <span class="chip chip-gray">${refsOf(d.id).length} 条</span></div>
        ${refsOf(d.id).length
          ? refsOf(d.id).map((r) => `<div class="ref-h" style="padding:5px 0">
              <b class="link" data-go="#/make/${r.id}?tab=decision">${esc(r.name)}</b>
              <span class="ref-meta">引用时间 ${esc(r.updated)} · 沿用了这里的结论</span></div>`).join('')
          : '<div class="ref-empty" style="padding:6px 0">还没有需求引用它。归档需求不是死档案，别人可以像查知识库一样来查、来沿用。</div>'}
      </div>

      <div style="margin-top:16px;font-size:12.2px;color:var(--text-2);line-height:1.9">
        归档需求不再改内容，只保留三样东西：<br>
        · <b>交付包</b>（文档 + 原型 DSL + 图 + 变更说明）——研发随时可回看<br>
        · <b>结论来源</b>（当时聊出来的 5 条已定 / 2 条否掉）——避免三个月后重新吵一遍<br>
        · <b>变更轨迹</b>——哪次改动是谁提的
      </div>
      <div class="rt-warn amber" style="margin-top:14px">要再改？复制成新需求，从「聊需求」重新走一遍——不直接改已交付的东西。</div>
    </div></div>
  </div>`;
}

function statusbar(id) {
  const s = NS(id);
  if (!s.protoReady) {
    return `<div class="statusbar"><span class="sb-item"><span class="dot" style="background:#c9ced0"></span>
      尚未生成原型，暂无健康度数据</span>
      <span class="sb-item" style="margin-left:auto;color:var(--text-3)">流程：聊需求 → 出原型 → 改原型 → 出文档 → 交付</span></div>`;
  }
  const gaps = DB.proto.elements.filter((e) => !e.doc).length;
  return `<div class="statusbar">
    <span class="sb-item"><span class="dot" style="background:${s.docReady ? 'var(--green)' : 'var(--amber)'}"></span>
      ${s.docReady ? `文档缺口：<b>${gaps} 处</b>` : `原型里 <b>${gaps} 个元素</b>文档尚未描述`}</span>
    <span class="sb-link" data-act="tab-${id}-doc">查看</span>
    <span class="sb-item" style="color:#ccd1d3">·</span>
    <span class="sb-item">四态 <b>3/4</b></span>
    <span class="sb-item" style="color:#ccd1d3">·</span>
    <span class="sb-item">变更 <b>${s.changes.length || DB.changeSeed.length} 项</b></span>
    <span class="sb-item" style="margin-left:auto;color:var(--text-3)">
      ${s.protoFinal ? '定稿' : '探索稿'} · ${s.docReady ? '文档 v1' : '文档未生成'}</span>
  </div>`;
}

function miniMock(i) {
  const base = 'background:#fff;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.07);padding:9px';
  if (i === 1) return `<div style="width:84px;height:112px;${base}">
    <div style="height:6px;width:38px;background:#dfe2e5;border-radius:3px;margin-bottom:8px"></div>
    <div style="height:15px;background:#f2f4f5;border-radius:4px;margin-bottom:6px"></div>
    <div style="height:15px;background:#f2f4f5;border-radius:4px;margin-bottom:8px"></div>
    <div style="height:15px;background:#5b5bea;border-radius:4px"></div></div>`;
  if (i === 2) return `<div style="width:84px;height:112px;${base}">
    <div style="height:5px;width:50px;background:#e4e7e9;border-radius:3px;margin-bottom:6px"></div>
    <div style="height:28px;background:linear-gradient(135deg,#f0f0fe,#f8f8ff);border-radius:5px;margin-bottom:6px"></div>
    <div style="height:5px;width:64px;background:#eef0f2;border-radius:3px;margin-bottom:5px"></div>
    <div style="height:5px;width:46px;background:#eef0f2;border-radius:3px"></div></div>`;
  return `<div style="width:84px;height:112px;${base}">
    <div style="height:8px;width:32px;background:#2b3035;border-radius:3px;margin-bottom:7px"></div>
    <div style="height:5px;width:58px;background:#e4e7e9;border-radius:3px;margin-bottom:8px"></div>
    <div style="height:17px;background:#f2f4f5;border-radius:4px;margin-bottom:6px"></div>
    <div style="height:17px;background:#f2f4f5;border-radius:4px;margin-bottom:8px"></div>
    <div style="height:17px;background:#5b5bea;border-radius:4px"></div></div>`;
}

/* 图 tab */
function diagramPane(id) {
  if (!NS(id).protoReady) {
    return `<div class="card-body" style="padding:0"><div class="start-empty" style="margin:40px auto">
      <div class="ico-big">◇</div><h3>还没有图</h3>
      <p>页面流图与状态机会在生成原型时一起产出——<br>多屏原型必然有跳转关系，有状态就必然有状态机。</p>
      <button class="btn btn-primary" data-act="gen-proto">生成原型（含图）</button>
    </div></div>`;
  }
  return `<div class="card-body">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
      <div class="segmented" id="diagType">
        <button class="active" data-act="diag-flow">流程图</button>
        <button data-act="diag-state">状态机</button>
        <button data-act="diag-mind">思维导图</button>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-sm" data-act="diag-check">逻辑校验</button>
        <button class="btn btn-sm" data-act="diag-export">导出 Mermaid</button>
      </div>
    </div>
    <div class="diagram-area">
      <div id="diagHost">${diagramSvg('flow')}</div>
      <div class="diag-legend" id="diagLegend">
        <span>与原型同源 · 改图即改原型</span>
        <span style="color:var(--text-3)">点击「逻辑校验」检查不可达状态 / 无终止路径 / 缺异常分支</span>
      </div>
    </div>
  </div>`;
}

/* UI 定稿 tab：蓝湖链接 + 界面预览 + 在真实 UI 上标埋点 */
let uiTab = 'shots';
let uiPoint = 0;

function uiExpiry(to) {
  const y = +to.slice(0, 4), m = +to.slice(4, 6), d = +to.slice(6, 8);
  const end = new Date(y, m - 1, d);
  const now = new Date();
  return Math.max(0, Math.ceil((end - now) / 86400000));
}

function uiShotSvg(pts, small) {
  const W = 260, H = 500;
  const dots = (pts || []).map((p, i) => {
    const cx = 20 + (p.x / 100) * 220;
    const cy = 40 + (p.y / 100) * 400;
    const on = i === uiPoint;
    return `<g data-act="trk-pick" data-i="${i}">
      <circle cx="${cx}" cy="${cy}" r="${on ? 10 : 9}" fill="${on ? '#534AB7' : '#ffffff'}" stroke="#534AB7" stroke-width="1.4"/>
      <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="9" fill="${on ? '#ffffff' : '#534AB7'}">${p.no}</text>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="ui-shot-svg">
    <rect x="8" y="8" width="244" height="484" rx="24" fill="#ffffff" stroke="#d8dcde"/>
    <rect x="96" y="18" width="68" height="8" rx="4" fill="#e9edef"/>
    <text x="26" y="62" font-size="13" font-weight="600" fill="#22272b">登录</text>
    <text x="26" y="78" font-size="9" fill="#8b9399">欢迎回来，请使用手机号登录</text>
    <rect x="26" y="96" width="208" height="36" rx="9" fill="#ffffff" stroke="#e2e6e8"/>
    <text x="37" y="114" font-size="9" fill="#b4b2a9">手机号</text>
    <rect x="26" y="150" width="208" height="36" rx="9" fill="#ffffff" stroke="#e2e6e8"/>
    <text x="37" y="168" font-size="9" fill="#b4b2a9">6 位验证码</text>
    <text x="222" y="168" text-anchor="end" font-size="8" fill="#534AB7">获取验证码</text>
    <text x="26" y="204" font-size="8" fill="#e05252">验证码已过期，请重新获取</text>
    <rect x="26" y="356" width="208" height="38" rx="9" fill="#5b5bea"/>
    <text x="130" y="376" text-anchor="middle" font-size="11" fill="#ffffff">登录</text>
    <text x="26" y="416" font-size="8" fill="#b4b2a9">登录即代表同意《用户协议》</text>
    ${small ? '' : dots}
  </svg>`;
}

function uiPane(d) {
  const ui = d.ui;
  if (!ui) {
    return `<div class="card-body" style="padding:0"><div class="start-empty">
      <div class="ico-big">◈</div><h3>还没有 UI 定稿</h3>
      <p>原型是团队对齐用的，UI 定稿是设计交付的。<br>
        把蓝湖链接贴进来——分享人 / 项目 / 有效期会自动记在这条需求上，过期前提醒你。</p>
      <button class="btn btn-primary" data-act="ui-link" data-need="${d.id}">粘贴蓝湖链接</button>
      <div class="hint">也可以等设计发过来再关联，不影响先做原型</div>
    </div></div>`;
  }
  const trk = d.tracking || { points: [], ready: false };
  const days = uiExpiry(ui.to);
  return `<div class="ui-pane">
    <div class="ui-link-card">
      <div class="ul-main">
        <div class="ul-h">
          <span class="chip chip-green">${esc(ui.ver)}</span>
          <b>${esc(ui.project)}</b>
        </div>
        <div class="ul-meta">
          <span>分享人 ${esc(ui.owner)}</span><span>·</span>
          <span>${esc(ui.team)}</span><span>·</span>
          <span>${ui.shots} 张画板</span><span>·</span>
          <span>关联于 ${esc(ui.at)}</span>
        </div>
        <div class="ul-meta" style="margin-top:5px">
          <span>链接有效期 ${ui.from} ~ ${ui.to}</span>
          <span class="chip ${days <= 3 ? 'chip-red' : days <= 7 ? 'chip-amber' : 'chip-gray'}">还剩 ${days} 天</span>
        </div>
      </div>
      <div class="ul-acts">
        <a class="btn btn-sm btn-primary" href="${esc(ui.link)}" target="_blank" rel="noopener">打开蓝湖</a>
        <button class="btn btn-sm" data-act="ui-link" data-need="${d.id}">更新链接</button>
      </div>
    </div>
    ${ui.note ? `<div class="rt-warn amber" style="margin:10px 0 0">${esc(ui.note)}</div>` : ''}

    <div class="ui-seg">
      <div class="segmented">
        <button class="${uiTab === 'shots' ? 'active' : ''}" data-act="ui-tab" data-t="shots">界面预览</button>
        <button class="${uiTab === 'trk' ? 'active' : ''}" data-act="ui-tab" data-t="trk">埋点标注</button>
      </div>
      <span class="ui-seg-hint">${uiTab === 'shots' ? '设计交付的定稿画板，只读' : '埋点必须标在真实 UI 稿上——这里就是那张稿'}</span>
    </div>

    ${uiTab === 'shots' ? `<div class="ui-shots">
      ${['登录页', '验证码页', '登录后首页'].map((n, i) => `
        <div class="ui-thumb" data-act="ui-zoom" data-i="${i}">
          ${uiMini(i)}
          <span class="ui-thumb-n">${i + 1}. ${n}</span>
        </div>`).join('')}
      <div class="ui-thumb-add" data-act="ui-link" data-need="${d.id}">
        <span>＋</span><small>换一版<br>或补画板</small>
      </div>
    </div>` : trkHtml(d, trk)}
  </div>`;
}

function uiMini(i) {
  if (i === 2) {
    return `<div class="ui-mini">
      <div class="ui-mini-t">首页</div>
      <div class="ui-mini-card"><span></span><span></span></div>
      <div class="ui-mini-card"><span></span><span></span></div>
      <div class="ui-mini-card"><span></span><span></span></div>
    </div>`;
  }
  const fields = i === 0 ? 2 : 1;
  return `<div class="ui-mini">
    <div class="ui-mini-t">${i === 0 ? '登录' : '验证码'}</div>
    <div class="ui-mini-sub"></div>
    ${Array.from({ length: fields }).map(() => '<div class="ui-mini-f"></div>').join('')}
    ${i === 0 ? '<div class="ui-mini-tip"></div>' : ''}
    <div class="ui-mini-btn"></div>
  </div>`;
}

function trkHtml(d, trk) {
  const pts = trk.points || [];
  const addN = pts.filter((p) => p.status === '新增').length;
  const modN = pts.filter((p) => p.status.indexOf('已有') >= 0).length;
  return `<div class="ui-trk">
    <div class="ui-shot">
      ${uiShotSvg(pts)}
      <div class="ui-shot-tip">共 ${pts.length} 个事件 · 点圆点看详情</div>
    </div>
    <div class="ui-trk-list">
      <div class="trk-head">
        <b>${esc(d.ui.ver)} 上的埋点</b>
        <span class="chip ${trk.ready ? 'chip-green' : 'chip-gray'}">${trk.ready ? '已生成 ' + trk.ver : '未生成'}</span>
      </div>
      ${pts.map((p, i) => `
        <div class="trk-item ${i === uiPoint ? 'on' : ''}" data-act="trk-pick" data-i="${i}">
          <span class="trk-no">${p.no}</span>
          <div class="trk-main">
            <div class="trk-t"><b>${esc(p.el)}</b>
              <span class="chip ${p.status.indexOf('已有') >= 0 ? 'chip-amber' : 'chip-brand'}">${esc(p.status)}</span></div>
            <div class="trk-ev"><code>${esc(p.ev)}</code><span>${esc(p.trig)}</span></div>
            <div class="trk-p">参数 ${esc(p.params)} · 责任 ${esc(p.owner)}</div>
            ${i === uiPoint ? `<div class="trk-why">为什么加：${esc(p.why)}</div>` : ''}
          </div>
        </div>`).join('')}
      <div class="trk-foot">
        <span>${trk.ready
          ? `埋点需求 ${esc(trk.ver)} · ${pts.length} 个事件（新增 ${addN} / 已有需改 ${modN}）`
          : '生成后按「事件名 / 触发 / 参数 / 责任人」出表，可直接进交付包'}</span>
        <button class="btn btn-sm btn-primary" data-act="trk-gen" data-need="${d.id}">${trk.ready ? '重新生成' : '生成埋点需求'}</button>
        ${trk.ready ? `<button class="btn btn-sm" data-act="trk-topkg" data-need="${d.id}">写入交付包</button>` : ''}
      </div>
    </div>
  </div>`;
}

/* 设计系统面板（知识库 · 设计系统） */
function designSystemPanel() {
  const ds = DB.designSystem;
  return `<div class="card-body">
    <div class="ds-head">
      <div>
        <div class="ds-name">${esc(ds.name)} <span class="chip chip-brand">${esc(ds.ver)}</span></div>
        <div class="ds-meta">${esc(ds.from)} · ${esc(ds.owner)} · 更新于 ${esc(ds.updated)} · 同步 ${esc(ds.sync)}</div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-sm" data-act="ds-sync">从蓝湖同步</button>
        <button class="btn btn-sm btn-primary" data-act="ds-apply">用于当前原型</button>
      </div>
    </div>

    <div class="ds-sec">
      <div class="ds-h">色板 <span class="ds-hint">原型主色只从这里取，不手填</span></div>
      <div class="ds-colors">
        ${ds.colors.map((c) => `<div class="ds-color">
          <span class="ds-sw" style="background:${c.v}"></span>
          <b>${esc(c.n)}</b><code>${c.v}</code></div>`).join('')}
      </div>
    </div>

    <div class="ds-sec">
      <div class="ds-h">字号阶梯</div>
      <div class="ds-fonts">
        ${ds.fonts.map((f) => `<div class="ds-font"><b>${esc(f.n)}</b><code>${f.v}</code></div>`).join('')}
      </div>
    </div>

    <div class="ds-sec">
      <div class="ds-h">基础 token</div>
      <div class="ds-tokens">
        ${ds.tokens.map((t) => `<div class="ds-token"><span>${esc(t.k)}</span><b>${esc(t.v)}</b></div>`).join('')}
      </div>
    </div>

    <div class="ds-sec">
      <div class="ds-h">组件 <span class="ds-hint">生成原型时按这套组件拼，不自造</span></div>
      <div class="ds-comps">${ds.comps.map((c) => `<span class="chip chip-gray">${esc(c)}</span>`).join('')}</div>
    </div>

    <div class="ds-sec">
      <div class="ds-h">使用规则</div>
      <div class="ds-rules">${ds.rules.map((r, i) => `<div class="ds-rule"><span>${i + 1}</span>${esc(r)}</div>`).join('')}</div>
    </div>

    <div class="ds-foot">
      已被 <b>${ds.usage.needs}</b> 条需求、<b>${ds.usage.protos}</b> 版原型引用；UI 定稿若改了规范，这里会显示「有更新」。
    </div>
  </div>`;
}

/* 文档 tab */
function docPane(id) {
  const s = NS(id);
  if (!s.docReady) {
    return `<div class="card-body" style="padding:0">
      <div class="start-empty">
        <div class="ico-big">▥</div>
        <h3>需求文档还没生成</h3>
        <p>文档是“最后一步”生成的产物，不是起点。<br>
        它会用 <b>原型（定稿）</b> + <b>结论</b> + <b>变更项</b> 作为输入。</p>
        ${s.protoFinal
          ? '<button class="btn btn-primary" data-act="gen-doc">生成需求文档</button>'
          : '<span class="btn btn-off">需要先定稿原型</span><div class="hint">定稿后才能生成，避免拿草稿当需求</div>'}
      </div>
    </div>`;
  }
  return `<div class="doc-toolbar">
      <span class="chip chip-green">已生成</span>
      <span>来源：${DB.doc.meta.fromProto} · 结论 ${DB.doc.meta.fromDecision} · 变更 ${DB.doc.meta.changes} 项</span>
      <span style="margin-left:auto;display:flex;gap:8px">
        <button class="btn btn-sm" data-act="doc-check">查漏</button>
        <button class="btn btn-sm" data-act="gen-doc">重新生成</button>
      </span>
    </div>
    ${DB.doc.gaps.length ? `<div style="padding:12px 16px 0">
      ${DB.doc.gaps.map((g) => `<div class="gap-row"><span class="g1">缺口：${g.t}</span>
        <span style="font-size:10.5px;color:var(--text-3)">${g.from}</span>
        <span class="link" data-act="doc-fix">去补</span></div>`).join('')}
    </div>` : ''}
    <div class="detail-body">
      <div class="detail-outline">
        ${DB.doc.clauses.map((c) => `
          <div class="ol-item" id="ol-${c.no}" data-act="ol-${c.no}">
            <span style="width:13px;color:var(--text-3)">${c.no}</span>${c.title}
            ${c.gap ? '<span class="chip chip-amber" style="margin-left:auto">缺口</span>' : ''}
          </div>`).join('')}
      </div>
      <div class="detail-main">
        <h2 class="doc-h1">登录改版 · 需求文档</h2>
        <div class="doc-meta">
          <span class="chip chip-brand">v1</span>
          <span>由原型 + 结论 + 变更项生成</span>
          <span style="color:#ccd1d3">·</span>
          <span style="color:var(--amber)">${DB.doc.gaps.length} 处缺口</span>
        </div>
        ${DB.doc.clauses.map((c) => `
          <div id="cl-${c.no}">
            <h3 class="doc-h2">${c.no} ${c.title}${c.gap ? '<span class="chip chip-amber">缺口</span>' : ''}</h3>
            <div style="font-size:11px;color:var(--text-3);margin:-2px 0 8px">
              来源：${c.src.join(' · ')}</div>
            ${c.body.map((b) => {
              if (b.type === 'li') {
                return `<p class="doc-p" ${b.gap ? 'style="background:#fffdf5;border-left:2px solid var(--amber);padding-left:10px;border-radius:0 5px 5px 0"' : ''}>
                  <span class="rule-id">${b.id}</span> ${esc(b.text)}
                  ${b.src ? `<span class="src-tag">${b.src}</span>` : ''}</p>`;
              }
              return `<p class="doc-p">${esc(b.text)}</p>`;
            }).join('')}
          </div>`).join('')}
      </div>
    </div>`;
}

/* 交付包 tab */
function pkgPane(id) {
  const s = NS(id);
  if (!s.pkgReady && !s.docReady) {
    return `<div class="card-body" style="padding:0"><div class="start-empty" style="margin:40px auto">
      <div class="ico-big">▣</div><h3>还不能打包</h3>
      <p>交付包需要完整链路：原型（定稿）+ 图 + 需求文档。<br>现在缺的是：${!s.protoReady ? '原型' : !s.protoFinal ? '定稿' : '需求文档'}。</p>
      <span class="btn btn-off">打包交付</span>
    </div></div>`;
  }
  return `<div class="card-body">
    <div class="pkg-grid">
      ${DB.pkg.items.map((i) => {
        const theNeed = DB.deliverables.find((x) => x.id === id) || {};
        const ok = i.need === 'proto' ? s.protoReady
          : i.need === 'tracking' ? !!(theNeed.tracking && theNeed.tracking.ready)
          : s.docReady;
        return `<div class="pkg-item">
          <h4>${ok ? '<span style="color:var(--green)">✓</span>' : '<span style="color:var(--amber)">⚠</span>'} ${i.t}</h4>
          <p>${i.d}</p></div>`;
      }).join('')}
    </div>
    <div style="margin-top:18px">
      <div class="drawer-h">待确认清单（会随包一起导出，不藏问题）</div>
      ${DB.pkg.issues.map((i) => `
        <div class="pkg-issue">
          <span class="chip ${i.lv === 'red' ? 'chip-red' : 'chip-amber'}">${i.lv === 'red' ? '阻断' : '提醒'}</span>
          <span style="flex:1">${i.t}</span>
          <span class="link" data-act="doc-fix">去补</span>
        </div>`).join('')}
    </div>
    <div style="margin-top:16px;display:flex;gap:8px">
      <button class="btn btn-primary" data-act="pack">${s.pkgReady ? '重新打包' : '打包交付'}</button>
      <button class="btn" data-go="#/share/${id}">预览研发视角</button>
    </div>
    <div class="mcp-box" style="margin-top:18px">
      <div class="drawer-h">开放给研发 Agent（MCP Server）</div>
      <div style="font-size:12.2px;color:var(--text-2);line-height:1.8;margin-top:4px">
        交付包不只是给人看的——研发的 AI 助手可以通过 MCP <b>直接读取原型 DSL 与状态清单</b>，
        自动搭页面、对齐状态，不用人肉看图复刻。</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;align-items:center">
        ${['Claude Code', 'Cursor', 'Gemini CLI', 'Codex'].map((a) => `<span class="chip chip-gray">${a}</span>`).join('')}
        <span class="link" data-act="pkg-mcp" style="margin-left:6px">复制 MCP 配置 →</span>
      </div>
    </div>
  </div>`;
}

/* 变更记录 */
function changeList(id) {
  const s = NS(id);
  if (!s.protoReady) {
    return `<div class="card">
      <div class="card-head"><div class="card-title">变更记录</div></div>
      <div class="card-body" style="color:var(--text-3);font-size:12.2px;text-align:center;padding:26px">
        还没有变更——原型生成后，每次改动都会自动记一条
      </div>
    </div>`;
  }
  const list = s.changes.length ? s.changes : (id === 'd1' ? DB.changeSeed : []);
  return `<div class="card">
    <div class="card-head"><div class="card-title">变更记录 <span class="sel">${list.length} 项 · 生成文档时会全量带入</span></div></div>
    <div class="card-body" style="padding:4px 16px 10px">
      ${list.map((c) => `
        <div class="log-item">
          <span class="log-kind k${c.kind}">${c.kind}</span>
          <div class="log-main">
            <div>${esc(c.t)}</div>
            <div class="log-meta">${c.scope} · ${c.by} · ${c.time}</div>
          </div>
        </div>`).join('')}
    </div>
  </div>`;
}

/* ---------- 图渲染 ---------- */
function diagramSvg(kind) {
  if (kind === 'mind') {
    const m = DB.diagrams.mind;
    let s = `<svg class="diagram-svg" viewBox="0 0 660 250">`;
    s += `<rect x="150" y="16" width="104" height="32" rx="9" fill="#5b5bea"/>`;
    s += `<text x="202" y="37" text-anchor="middle" font-size="12" fill="#fff" font-weight="600">${m.root}</text>`;
    m.branches.forEach((b, i) => {
      const y = 76 + i * 42;
      s += `<path class="edge" d="M202 48 C202 ${y + 13}, 250 ${y + 13}, 268 ${y + 13}"/>`;
      s += `<rect x="268" y="${y - 2}" width="86" height="28" rx="7" fill="#f0f0fe" stroke="#d9d9fb"/>`;
      s += `<text x="311" y="${y + 17}" text-anchor="middle" font-size="11.5" fill="#3b3b9e" font-weight="550">${b.t}</text>`;
      s += `<text x="366" y="${y + 17}" font-size="11" fill="#5f676d">${b.kids.join(' · ')}</text>`;
    });
    s += `</svg>`;
    return s;
  }
  const cfg = DB.diagrams[kind];
  const off = kind === 'flow' ? 70 : 0;
  const nodes = cfg.nodes.map((n) => Object.assign({}, n, { x: n.x + off }));
  const vb = kind === 'flow' ? '0 0 620 470' : '0 0 520 210';
  let s = `<svg class="diagram-svg" viewBox="${vb}">
    <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
      <path d="M0,0 L7,3 L0,6 z" fill="#cbd0d3"/></marker>
      <marker id="arBad" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
      <path d="M0,0 L7,3 L0,6 z" fill="#e05252"/></marker></defs>`;
  cfg.edges.forEach((e) => {
    const a = nodes.find((n) => n.id === e.f), b = nodes.find((n) => n.id === e.t);
    if (!a || !b) return;
    let d;
    if (e.curve) {
      const mx = Math.min(a.x, b.x) - 42;
      d = `M${a.x + a.w / 2} ${a.y + a.h / 2} Q ${mx} ${(a.y + b.y) / 2 + 20} ${b.x + b.w / 2} ${b.y + b.h / 2}`;
    } else {
      d = `M${a.x + a.w / 2} ${a.y + a.h} L${b.x + b.w / 2} ${b.y}`;
    }
    s += `<path class="edge ${e.bad ? 'bad' : ''}" d="${d}" marker-end="url(#${e.bad ? 'arBad' : 'ar'})"/>`;
    if (e.label) {
      if (e.curve) {
        s += `<text class="edge-label" x="${Math.min(a.x, b.x) - 8}" y="${(a.y + b.y) / 2 + 26}" text-anchor="end">${e.label}</text>`;
      } else if (Math.abs(a.y - b.y) < 12) {
        const right = a.x > b.x ? b.x + b.w : a.x + a.w;
        s += `<text class="edge-label" x="${right + 8}" y="${a.y + a.h / 2 + 4}">${e.label}</text>`;
      } else {
        s += `<text class="edge-label" x="${(a.x + b.x) / 2 + 10}" y="${(a.y + a.h + b.y) / 2 + 2}">${e.label}</text>`;
      }
    }
  });
  nodes.forEach((n) => {
    const cls = `node ${n.bad ? 'bad' : ''}`;
    if (kind === 'state') {
      s += `<g class="${cls}"><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="16"
        fill="#fff" stroke="#d9dde1" stroke-width="1.3"/><text x="${n.x + n.w / 2}" y="${n.y + n.h / 2 + 4}"
        text-anchor="middle">${n.label}</text></g>`;
    } else {
      const rx = n.kind === 'decide' ? 6 : n.kind === 'start' || n.kind === 'end' ? 16 : 8;
      const fill = n.kind === 'start' || n.kind === 'end' ? '#f4f6f7' : '#fff';
      s += `<g class="${cls}"><rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}"
        fill="${fill}" stroke="${n.kind === 'decide' ? '#f0e2be' : '#d9dde1'}" stroke-width="1.3"/>
        <text x="${n.x + n.w / 2}" y="${n.y + n.h / 2 + 4}" text-anchor="middle">${n.label}</text></g>`;
    }
  });
  s += `</svg>`;
  return s;
}

/* ---------- 画布 ---------- */
let cv = {
  page: 0, el: null, state: 'default', color: '#1a1a1a', radius: 9, fontsize: 18,
  rt: 'map', fidelity: 'L2', aiOpen: false, ov: {},
  branch: null, onBranch: false,        // ② 分支试稿（Onlook 式平行宇宙）
  sketchOn: false, sketchDone: false,   // ③ 手绘转正（tldraw Make Real 式）
};
let CVCHAT = [
  { role: 'ai', text: '在画布上点一个元素，然后直接说要怎么改——比如「按钮改成绿色」「圆角大一点」「文案改成立即登录」。' },
];

function ovOf(id) { return cv.ov[id] || {}; }

function aiDock() {
  const el = DB.proto.elements.find((e) => e.id === cv.el);
  if (!cv.aiOpen) {
    return `<button class="ai-fab" data-act="cv-ai-open">
      <span class="spark">✦</span> AI 修改${el ? '「' + el.name + '」' : '（先选元素）'}</button>`;
  }
  const chips = el && el.id === 'el-btn'
    ? ['改成绿色', '圆角大一点', '文案改成「立即登录」', '置灰不可点']
    : ['主色换成青绿', '这里加个说明文案', '这个块间距大一点', '和手机号框对齐'];
  return `<div class="ai-dock">
    <div class="ai-card-h" data-act="cv-ai-close">
      <span class="spark">✦</span> AI 修改
      <span class="ctx">${el ? esc(el.name) : '未选中元素'}</span>
      <span style="margin-left:auto;color:var(--text-3);font-size:11px">收起</span>
    </div>
    <div class="ai-msgs" id="cvMsgs">
      ${CVCHAT.map((m) => `<div class="ai-msg ${m.role}">${m.text}</div>`).join('')}
    </div>
    <div class="ai-chips">
      ${chips.map((c) => `<span class="ai-chip" data-act="cv-ai-chip" data-t="${c}">${c}</span>`).join('')}
    </div>
    <div class="ai-input">
      <input id="cvAi" placeholder="${el ? '描述你想怎么改…' : '先在画布上点一个元素'}">
      <button class="btn btn-primary btn-sm" data-act="cv-ai-send">发送</button>
    </div>
  </div>`;
}

function paintDock() {
  const h = $('#aiHost');
  if (h) h.innerHTML = aiDock();
  setTimeout(() => { const m = $('#cvMsgs'); if (m) m.scrollTop = m.scrollHeight; }, 0);
}

function renderCanvas(id) {
  const s = NS(id);
  if (!s.protoReady) {
    return `<div class="canvas-page"><div class="start-empty" style="margin:80px auto">
      <div class="ico-big">▤</div>      <h3>还没有原型可改</h3>
      <p>画布是「改原型」的地方，得先有原型——回会话说一句「生成原型」就行。</p>
      <button class="btn btn-primary" data-go="#/make/${id}">回到会话</button></div></div>`;
  }
  const final = s.protoFinal;
  const orphans = DB.proto.elements.filter((e) => !e.doc).length;
  const dc = needDecisions(id);
  const FID = [['L1', '线框'], ['L2', '高保真'], ['L3', '可交互']];
  return `<div class="canvas-page">
    <div class="canvas-top">
      <button class="btn btn-sm" data-go="#/make/${id}">← 返回会话</button>
      <div style="font-weight:550;font-size:12.8px">${esc(needName(id))} · ${DB.proto.pages[cv.page]}</div>
      <span class="chip ${final ? 'chip-green' : 'chip-amber'}" style="margin-left:2px">${final ? '定稿' : '探索稿'}</span>
      ${cv.onBranch && cv.branch ? '<span class="chip chip-green">⑂ 分支 B · 试稿</span>' : ''}
      <div class="segmented" style="margin-left:6px" title="保真度：线框只讨论结构，高保真可交付，可交互用于验证点击">
        ${FID.map(([k, t]) => `<button data-act="fid-${k}" class="${cv.fidelity === k ? 'active' : ''}">${t}</button>`).join('')}
      </div>
      <div style="margin-left:auto;display:flex;gap:8px">
        <button class="btn btn-sm" data-act="cv-more" title="重新生成 / 导出 / 实验能力">···</button>
        ${final ? '<button class="btn btn-sm btn-primary" data-act="gen-doc">生成需求文档</button>'
          : `<button class="btn btn-sm btn-primary" data-act="finalize" data-need="${id}">定稿</button>`}
      </div>
    </div>
    <div class="canvas-alert">
      ⓘ ${orphans} 个元素文档尚未描述 · 1 个状态待决策（账号锁定）
      <span class="link" data-act="cv-view-gap" style="margin-left:4px">查看</span>
      <span class="link" data-act="cv-rt-source" style="margin-left:10px">本次依据 ${dc ? dc.decided.length : 0} 条 · 待确认 ${dc ? dc.pending.length + 1 : 1} 处</span>
      ${cv.onBranch && cv.branch ? '<span style="margin-left:auto;color:var(--green)">⑂ 分支 B 试稿中——主稿不会被动，可在「···」里合并或丢弃</span>'
        : final ? '' : '<span style="margin-left:auto;color:#a07a1e">探索稿：不可打包交付、不进评审链接</span>'}
    </div>
    <div class="canvas-main">
      <div class="canvas-left">
        <h5>页面</h5>
        ${DB.proto.pages.map((p, i) => `<div class="pg-item ${i === cv.page ? 'active' : ''}" data-act="cv-page-${i}">▸ ${p}</div>`).join('')}
        <h5 style="margin-top:16px">元素清单</h5>
        ${DB.proto.elements.map((e) => `
          <div class="el-item ${e.doc ? '' : 'unlinked'} ${cv.el === e.id ? 'active' : ''}" data-act="cv-el-${e.id}">
            ${e.doc ? '○' : '●'} ${e.name}
          </div>`).join('')}
        <h5 style="margin-top:16px">变更</h5>
        <div class="el-item" data-act="cv-log">查看变更记录（${(s.changes.length || (id === 'd1' ? DB.changeSeed.length : 0))}）</div>
      </div>
      <div class="canvas-stage ${cv.aiOpen ? 'ai-on' : ''}">
        <div class="stage-inner">
          <div class="stage-label"><span>${DB.proto.pages[cv.page]} · 375×812 · ${({ L1: '线框', L2: '高保真', L3: '可交互' })[cv.fidelity]}</span>
            <span>四态：${({ default: '默认', empty: '空', error: '错', loading: '载' })[cv.state]}</span>
            ${cv.onBranch && cv.branch ? '<span class="chip chip-green">⑂ 分支 B · 试稿</span>' : ''}</div>
          <div class="mock show-targets ${cv.fidelity === 'L1' ? 'lofi' : ''}" id="mock">${mockBody()}</div>
          <div style="display:flex;gap:6px;margin-top:14px;justify-content:center;align-items:center">
            ${[['default', '默认'], ['empty', '空'], ['error', '错'], ['loading', '载']].map((x) => `
              <button class="btn btn-sm ${cv.state === x[0] ? 'btn-primary' : ''}" data-act="cv-state-${x[0]}">${x[1]}</button>`).join('')}
          </div>
          ${cv.sketchOn ? `
          <div class="sketch-wrap">
            <svg viewBox="0 0 300 56" class="sketch-svg">
              <rect x="78" y="8" width="144" height="38" rx="10" fill="none" stroke="#8b9399" stroke-width="1.6" stroke-dasharray="6 5"/>
              <path d="M88 27 q14 -8 26 0 q14 8 26 -1 q16 -9 30 0 q12 6 24 -1 q14 -7 26 1" fill="none" stroke="#c47c07" stroke-width="1.8" stroke-linecap="round"/>
              <text x="150" y="46" text-anchor="middle" font-size="10" fill="#8b9399">手绘草稿 · 待转正</text>
            </svg>
            <div class="sketch-bar">
              <span>框到了一个组件草稿——转正后按设计系统生成、并记入元素清单</span>
              <button class="btn btn-sm btn-primary" data-act="cv-sketch-ok">转正</button>
              <button class="btn btn-sm" data-act="cv-sketch-cancel">取消</button>
            </div>
          </div>` : ''}
        </div>
        <div id="aiHost">${aiDock()}</div>
      </div>
      <div class="canvas-right">
        <div class="rt-tabs">
          <button class="rt-tab ${cv.rt === 'source' ? 'active' : ''}" data-act="cv-rt-source">来源</button>
          <button class="rt-tab ${cv.rt === 'map' ? 'active' : ''}" data-act="cv-rt-map">文档对照</button>
          <button class="rt-tab ${cv.rt === 'prop' ? 'active' : ''}" data-act="cv-rt-prop">属性</button>
        </div>
        <div class="rt-body" id="rtBody">${renderRtBody()}</div>
      </div>
    </div>
  </div>`;
}

function mockBody(showOrphan) {
  const st = cv.state;
  const orph = showOrphan === false ? '' : 'orphan';
  const C = (cv.onBranch && cv.branch) ? cv.branch.color : cv.color;   // 分支 B 时用分支色
  const R = (cv.onBranch && cv.branch) ? cv.branch.radius : cv.radius;
  const stTag = {
    empty: `<div class="mock-body" style="min-height:300px;display:grid;place-items:center;text-align:center">
        <div><div style="font-size:30px;margin-bottom:8px">📭</div>
        <div style="font-size:12px;color:#8b9399">${['尚未获得手机号，无法继续', '验证码已过期', '暂无内容'][cv.page]}</div>
        <div style="font-size:10.5px;color:#b6babe;margin-top:5px">空态需要给出下一步动作</div></div></div>`,
    loading: `<div class="mock-body" style="min-height:300px;display:grid;place-items:center">
        <div style="text-align:center"><span class="spinner" style="display:inline-block;width:20px;height:20px"></span>
        <div style="font-size:11.5px;color:#8b9399;margin-top:10px">${['正在登录…', '正在校验验证码…', '加载中…'][cv.page]}</div></div></div>`,
  };
  if (cv.page === 1) {
    const body = st === 'empty' || st === 'loading' ? stTag[st] : `<div class="mock-body" style="min-height:300px">
      <h1 class="mock-title" style="font-size:${cv.fontsize}px">输入验证码</h1>
      <p class="mock-sub">已发送至 138****6688</p>
      <div class="m-field"><label>6 位验证码</label>
        <div class="m-input" style="border-radius:${R}px;justify-content:space-between">
          <span>2 5 9 _ _ _</span><span style="color:${C};font-size:11px;font-weight:600">58s</span></div></div>
      ${st === 'error' ? '<div class="m-tip" style="color:#e05252">验证码已过期，请重新获取</div>' : '<div class="m-tip"></div>'}
      <div class="m-btn" style="background:${C};border-radius:${R}px">下一步</div>
      <div class="mock-foot">收不到？60 秒后可重发</div></div>`;
    return `<div class="mock-status"><span>9:41</span><span>●●● ⌁</span></div>${body}`;
  }
  if (cv.page === 2) {
    const body = st === 'empty' || st === 'loading' ? stTag[st] : `<div class="mock-body" style="min-height:300px">
      <h1 class="mock-title" style="font-size:${cv.fontsize}px">首页</h1>
      <p class="mock-sub">欢迎回来，小江</p>
      <div style="height:64px;border-radius:10px;background:linear-gradient(135deg,#f0f0fe,#f9f9ff);margin-bottom:10px"></div>
      <div style="height:11px;width:70%;background:#f2f4f5;border-radius:4px;margin-bottom:8px"></div>
      <div style="height:11px;width:52%;background:#f2f4f5;border-radius:4px"></div>
      ${st === 'error' ? '<div class="m-tip" style="color:#e05252">加载失败，请下拉重试</div>' : ''}</div>`;
    return `<div class="mock-status"><span>9:41</span><span>●●● ⌁</span></div>${body}`;
  }
  if (st === 'empty' || st === 'loading') {
    return `<div class="mock-status"><span>9:41</span><span>●●● ⌁</span></div>${stTag[st]}`;
  }
  const errBlock = st === 'error'
    ? `<div class="m-tip" data-el="el-tip" style="color:${ovOf('el-tip').color || '#e05252'}">${esc(ovOf('el-tip').text || '验证码已过期，请重新获取')}</div>`
    : `<div class="m-tip"></div>`;
  const oH1 = ovOf('el-h1'), oPhone = ovOf('el-phone'), oCode = ovOf('el-code');
  const oBtn = ovOf('el-btn'), oAgree = ovOf('el-agree'), oTtl = ovOf('el-ttl');
  const btnColor = oBtn.color || C;
  const btnRadius = oBtn.radius != null ? oBtn.radius : R;
  const btnStyle = `background:${btnColor};border-radius:${btnRadius}px;${oBtn.disabled ? 'opacity:.45;pointer-events:none' : ''}${oBtn.height ? 'height:' + oBtn.height + 'px' : ''}`;
  return `<div class="mock-status"><span>9:41</span><span>●●● ⌁</span></div>
    <div class="mock-body">
      <h1 class="mock-title ${orph}" data-el="el-h1" style="font-size:${oH1.fontsize || cv.fontsize}px">${esc(oH1.text || '登录')}</h1>
      <p class="mock-sub">${esc(ovOf('el-sub').text || '欢迎回来，请使用手机号登录')}</p>
      <div class="m-field" data-el="el-phone">
        <label>手机号</label>
        <div class="m-input" style="border-radius:${oPhone.radius != null ? oPhone.radius : R}px">${esc(oPhone.text || '请输入 11 位手机号')}</div>
      </div>
      <div class="m-field" data-el="el-code">
        <label>验证码</label>
        <div class="m-input" style="border-radius:${oCode.radius != null ? oCode.radius : R}px;justify-content:space-between">
          <span>${esc(oCode.text || '6 位数字')}</span>
          <span class="${orph}" data-el="el-ttl" style="color:${oTtl.color || btnColor};font-size:${oTtl.fontsize || 11}px;font-weight:600">${esc(oTtl.text || '获取验证码 · 60s')}</span>
        </div>
      </div>
      ${errBlock}
      <div class="m-btn" data-el="el-btn" style="${btnStyle}">${esc(oBtn.text || '登录')}</div>
      ${cv.sketchDone ? `<div class="m-btn sketch-el ${orph}" data-el="el-sketch"
        style="background:transparent;border:1.5px dashed ${btnColor};color:${btnColor};border-radius:8px;margin-top:8px">✦ 游客登录</div>` : ''}
      <div class="mock-foot ${orph}" data-el="el-agree">${esc(oAgree.text || '登录即代表同意《用户协议》')}</div>
    </div>`;
}

function renderRtBody() {
  if (cv.rt === 'source') {
    const nid = needFromHash();
    const need = DB.deliverables.find((x) => x.id === nid) || {};
    const dc = needDecisions(nid) || { decided: [], pending: [] };
    const pend = (dc.pending || []).map((p) => ({ t: p.t, who: '结论 · 还没定 · ' + (p.owner || '你') }))
      .concat([{ t: '「有效期 60s」提示缺少文案规则', who: '生成自检 · 原型里已标黄' }]);
    const t = need.chat ? DB.threads[need.chat] : null;
    const impact = t && t.impact ? t.impact : null;
    const red = impact ? impact.items.filter((x) => x.lv === 'red').length : 0;
    return `<div class="rt-sec">
        <div class="rt-h">本次生成依据 · ${dc.decided.length} 条已定</div>
        ${dc.decided.slice(0, 4).map((x, i) => `<div class="src-row" data-go="#/make/${nid}?tab=decision">
          <span class="src-no">#${i + 1}</span>
          <div style="flex:1;min-width:0"><b>${esc(x.t)}</b><small>${esc(x.from)}</small></div>
        </div>`).join('') || '<div class="art-empty">这条需求还没有结论</div>'}
        ${dc.decided.length > 4 ? `<button class="btn btn-sm" style="margin-top:8px" data-go="#/make/${nid}?tab=decision">还有 ${dc.decided.length - 4} 条 · 去结论看全量</button>` : ''}
      </div>
      <div class="rt-sec">
        <div class="rt-h">待确认 · ${pend.length} 处（不假装已定）</div>
        ${pend.map((p) => `<div class="src-row pend">
          <span class="src-dot"></span>
          <div style="flex:1;min-width:0"><b>${esc(p.t)}</b><small>${esc(p.who)}</small></div>
        </div>`).join('')}
      </div>
      <div class="rt-sec">
        <div class="rt-h">生成时套用的设计系统</div>
        <div class="src-row" data-act="ds-open">
          <span class="src-no">DS</span>
          <div style="flex:1;min-width:0"><b>${esc(DB.designSystem.name)} ${esc(DB.designSystem.ver)}</b>
            <small>色板 / 字号 / 组件 / 规则 · 与设计定稿同源</small></div>
        </div>
      </div>
      ${impact ? `<div class="rt-sec">
        <div class="rt-h">影响面检查 · ${red} 处冲突</div>
        <div class="rt-warn">${red} 条与线上规则冲突、${impact.items.filter((x) => x.lv === 'amber').length} 条有连带影响、${impact.items.filter((x) => x.lv === 'green').length} 条可复用。</div>
        <button class="btn btn-sm" data-go="#/think/${need.chat}" style="margin-top:8px">回对话看冲突</button>
      </div>` : ''}
      <div class="rt-warn amber">生成依据来自「结论」。要改页面内容，改结论后重新生成；不要在这里直接改规则，会破坏同源。</div>
      <div style="display:flex;gap:6px;margin-top:8px">
        <button class="btn btn-sm" data-go="#/make/${nid}?tab=decision">查看结论</button>
      </div>`;
  }
  if (cv.rt === 'prop') {
    return `<div class="rt-sec"><div class="rt-h">主色</div>
      <div class="swatches">${['#1a1a1a', '#25a97a', '#c47c07', '#e05252', '#7b5cf0', '#3b6fd4'].map((c) => `
        <div class="sw ${cv.color === c ? 'active' : ''}" style="background:${c}" data-act="cv-color-${c.replace('#', '')}"></div>`).join('')}</div></div>
      <div class="rt-sec"><div class="rt-h">视觉参数（松手后记一条变更）</div>
        <div class="prop-row"><label>圆角</label><input type="range" min="0" max="20" value="${cv.radius}" id="rRadius"><span class="val">${cv.radius}px</span></div>
        <div class="prop-row"><label>标题字号</label><input type="range" min="14" max="26" value="${cv.fontsize}" id="rFont"><span class="val">${cv.fontsize}px</span></div>
      </div>
      <div class="rt-warn amber">业务规则不在这里改——回到「结论」或文档条款改，才能保证同源。</div>`;
  }
  const el = DB.proto.elements.find((e) => e.id === cv.el);
  const linked = DB.proto.elements.filter((e) => e.doc && e.id !== cv.el).sort((a, b) => a.doc.localeCompare(b.doc));
  const orphans = DB.proto.elements.filter((e) => !e.doc);
  return `<div class="rt-sec">
      <div class="rt-h">文档对照（原型为源，文档是投影）</div>
      ${el && el.doc ? `<div class="rule-item hi"><div class="rule-id">${el.doc}</div>
        <div class="rule-tx">${clauseText(el.doc)}</div></div>` : ''}
      ${linked.map((e) => `
        <div class="rule-item ${cv.el === e.id ? 'hi' : ''}" data-act="cv-el-${e.id}">
          <div class="rule-id">${e.doc}</div>
          <div class="rule-tx">${clauseText(e.doc)}</div>
        </div>`).join('')}
    </div>
    <div class="rt-sec"><div class="rt-h">文档缺口 · ${orphans.length} 个元素未描述</div>
      <div class="rt-warn">
        ${orphans.map((o) => `<div style="padding:1px 0">· ${o.name}</div>`).join('')}
        <div style="margin-top:5px;font-size:11px;opacity:.85">文档生成时会被自动列成缺口</div>
      </div>
      <div class="rt-warn amber">待决策 1 项：账号锁定态（结论里仍是「还没定」）</div>
    </div>`;
}

function clauseText(id) {
  const map = {
    '3.1': '手机号：必填，11 位数字，仅支持 1[3-9] 开头；失焦校验',
    '3.2': '验证码：6 位数字，60 秒有效，60 秒内不可重复获取',
    '3.3': '错误提示：区分四类文案，展示在输入框下方',
    '3.4': '登录按钮：两个字段均通过校验后才可点击',
  };
  return map[id] || '（文档尚未描述）';
}

/* ---------- 知识库：一个业务线 = 一个库 ---------- */
let libGroup = 'all', libType = '';

function libBiz(k) { return DB.library.biz.find((b) => b.k === k); }
function libBizName(k) { const b = libBiz(k); return b ? b.t : ''; }
function libTypeName(t) { const x = DB.library.types.find((v) => v.k === t); return x ? x.t : t; }

/* 归档需求 = 历史需求，也按业务线归库，不再是独立来源 */
function needLibItems() {
  return DB.deliverables.filter((d) => d.archived).map((d) => {
    const a = d.archive || {};
    return {
      id: 'n-' + d.id, kind: 'need', needId: d.id, title: d.name,
      biz: d.biz || 'pt', type: 'decision', src: '历史需求',
      time: a.at || d.updated, lv: 'L2',
      refs: refsOf(d.id).length,
      snip: `${a.ver || '已交付'} · ${a.pages || 0} 屏原型 · ${(a.decided || []).length} 条结论 · ${a.doc || ''}`,
    };
  });
}

/* 在「全部」里，现用资料在前、已归档的需求排在后面 */
function libAllItems() { return DB.library.items.concat(needLibItems()); }

function libCount(k) {
  if (k === 'all') return libAllItems().length;
  if (k === 'design') return 1;
  if (k === 'need') return needLibItems().length;
  return libAllItems().filter((i) => i.biz === k).length;
}

/* 类型筛选：数当前库里有几条 */
function libTypeCount(t) {
  const pool = libGroup === 'design' ? []
    : libGroup === 'need' ? needLibItems()
    : libGroup === 'all' ? libAllItems()
    : libAllItems().filter((i) => i.biz === libGroup);
  return pool.filter((i) => i.type === t).length;
}

function renderLibrary() {
  const cur = libBiz(libGroup);
  const isDesign = libGroup === 'design';
  const isNeed = libGroup === 'need';
  const headName = libGroup === 'all' ? '全部知识库'
    : isDesign ? '设计系统' : isNeed ? '历史需求' : (cur ? cur.t : '知识库');
  const sub = libGroup === 'all'
    ? `${DB.library.biz.length} 个业务线库 · ${libAllItems().length} 条 · 飞书私有化轮询 3 分钟 · <b>归档需求自动归入对应业务线</b>`
    : isDesign ? '跨业务线共用的组件、色彩与间距 · 原型和文档都从这里取，改一处全同步'
    : isNeed ? `全部已归档需求 ${needLibItems().length} 条 · 按交付时间排 · 可被新需求直接引用`
    : `业务线知识库 · 检索按库鉴权 · 归档需求自动归入本库`;

  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a data-go="#/today">首页</a> / 知识库${libGroup === 'all' ? '' : ' / ' + headName}</div>
        <h1 class="page-title">${libGroup === 'all' ? '知识库' : headName}</h1>
        <p class="page-sub">${sub}</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-act="lib-upload">上传文件</button>
        <button class="btn btn-primary" data-act="lib-connect">＋ 接入</button>
      </div>
    </div>
    <div class="lib-layout">
      <div>
        <div class="card">
          <div class="kb-nav-h"><b>知识库</b>
            <button class="kb-add" data-act="lib-newkb" title="新建知识库">＋</button></div>
          <div class="kb-list">
            <div class="kb-item ${libGroup === 'all' ? 'active' : ''}" data-act="lib-group-all">
              <span class="nm">全部知识库</span><span class="ct">${libCount('all')}</span></div>
          </div>
          <div class="kb-sec">业务线 · ${DB.library.biz.length}</div>
          <div class="kb-list">
            ${DB.library.biz.map((b) => `<div class="kb-item ${libGroup === b.k ? 'active' : ''}" data-act="lib-group-${b.k}" title="${b.desc} · 负责人 ${b.owner}">
              <span class="nm">${b.t}</span><span class="ct">${libCount(b.k)}</span></div>`).join('')}
          </div>
          <div class="kb-sec">公共库</div>
          <div class="kb-list">
            ${DB.library.common.map((c) => `<div class="kb-item ${libGroup === c.k ? 'active' : ''}" data-act="lib-group-${c.k}">
              <span class="nm">${c.t}</span><span class="ct">${libCount(c.k)}</span></div>`).join('')}
          </div>
          <div class="conf-status"><span class="dot" style="background:var(--green)"></span>
            飞书 ✓ ${DB.library.conn.last} · ${DB.library.conn.interval}</div>
        </div>
      </div>
      ${isDesign ? `<div class="card">${designSystemPanel()}</div>` : `<div class="card">
        ${cur ? `<div class="kb-meta">
          <span class="chip chip-brand">${cur.t}</span>
          <span class="kb-meta-tx">${cur.desc}</span>
          <span class="kb-meta-r">负责人 <b>${cur.owner}</b></span>
          <span class="kb-meta-r">${libCount(libGroup)} 条</span>
        </div>` : ''}
        <div class="card-head" style="gap:10px">
          <div class="lib-search">
            <svg viewBox="0 0 16 16" class="ico ico-dim"><circle cx="7.2" cy="7.2" r="4.4"/><path d="M10.6 10.6l3 3"/></svg>
            <input id="libSearch" placeholder="${libGroup === 'all' ? '搜全部业务线，或粘贴一段话找出处…' : `在「${headName}」里搜，或粘贴一段话找出处…`}">
          </div>
        </div>
        <div class="type-bar">
          <span class="type-chip ${libType === '' ? 'on' : ''}" data-act="lib-type-all">全部类型</span>
          ${DB.library.types.map((t) => {
            const n = libTypeCount(t.k);
            return `<span class="type-chip ty-${t.k} ${libType === t.k ? 'on' : ''} ${n ? '' : 'zero'}" ${n ? `data-act="lib-type-${t.k}"` : ''}>${t.t}<i>${n}</i></span>`;
          }).join('')}
        </div>
        <div id="libList">${libItems(filterLib(), { name: libGroup === 'all' ? '' : headName })}</div>
      </div>`}
    </div>
  </div>`;
}

function filterLib(q) {
  let items;
  if (libGroup === 'design') items = [];
  else if (libGroup === 'need') items = needLibItems();
  else if (libGroup === 'all') items = libAllItems();
  else items = libAllItems().filter((i) => i.biz === libGroup);
  if (libType) items = items.filter((i) => i.type === libType);
  if (q) items = items.filter((i) => (i.title + i.snip).includes(q));
  return items;
}

function libItems(items, ctx) {
  if (!items.length) {
    if (ctx && ctx.name) {
      return `<div class="empty"><h4>「${ctx.name}」还没有资料</h4>
        <p>把这个业务线的飞书空间挂进来，或直接上传文件；归档的需求会自动落到这里</p>
        <div style="margin-top:10px"><button class="btn btn-sm" data-act="lib-connect">接入飞书空间</button></div></div>`;
    }
    return `<div class="empty"><h4>没有命中</h4><p>换个关键词，或把类型切回「全部类型」</p></div>`;
  }
  return items.map((i) => i.kind === 'need' ? `
    <div class="res-item">
      <div class="res-h">
        <span class="res-t link" data-go="#/make/${i.needId}">${i.title}</span>
        <span class="ty ty-decision">历史需求</span>
        ${libGroup === 'all' ? `<span class="chip chip-gray">${libBizName(i.biz)}</span>` : ''}
        <span class="res-meta">${i.time} 交付</span>
      </div>
      <div class="res-snip">${i.snip}</div>
      <div class="res-f">
        <span>被引用 <b style="color:var(--text)">${i.refs}</b> 次</span>
        <span class="link" data-go="#/make/${i.needId}">打开需求</span>
        <span class="link" data-go="#/make/${i.needId}?tab=decision">看当时结论</span>
        <span style="margin-left:auto">可被新需求引用</span>
      </div>
    </div>` : `
    <div class="res-item" data-lid="${i.id}">
      <div class="res-h">
        <span class="res-t" data-act="lib-jump">${i.title}</span>
        <span class="ty ty-${i.type}">${libTypeName(i.type)}</span>
        ${libGroup === 'all' ? `<span class="chip chip-gray">${libBizName(i.biz)}</span>` : ''}
        ${i.lv === 'L3' ? `<span class="chip chip-red">L3</span>` : ''}
        <span class="res-meta">${i.src} · ${i.time}</span>
      </div>
      <div class="res-snip">${i.snip}</div>
      ${i.stale ? `<div class="rt-warn amber" style="margin-top:8px;display:flex;align-items:center;gap:8px">
        <span style="flex:1">⚠ ${i.staleNote}</span>
        <button class="btn btn-sm" data-act="lib-recalc" data-lid="${i.id}">重算</button></div>` : ''}
      <div class="res-f">
        <span>被引用 <b style="color:var(--text)">${i.refs}</b> 次</span>
        <span>负责人 ${libBiz(i.biz) ? libBiz(i.biz).owner : '—'}</span>
        <span class="link" data-act="lib-jump">跳原文</span>
        <span class="link" data-act="lib-refs">查看引用</span>
        <span style="margin-left:auto">${i.lv === 'L3' ? '仅可用于私有模型' : ''}</span>
      </div>
    </div>`).join('');
}

/* ---------- 设置 ---------- */
let setSec = 'model';

function renderSettings() {
  const secs = [['model', '模型与供应商'], ['comp', '合规与审计'], ['conn', '连接器'], ['data', '数据导出']];
  return `<div class="page">
    <div class="page-head"><div><div class="crumb">设置</div>
      <h1 class="page-title">设置</h1><p class="page-sub">只放配置项 · 操作类动作回到对应工作面</p></div></div>
    <div class="set-layout">
      <div class="card"><div class="card-body" style="padding:8px 7px">
        ${secs.map(([k, t]) => `<div class="set-item ${setSec === k ? 'active' : ''}" data-act="set-${k}">${t}</div>`).join('')}
      </div></div>
      <div class="card"><div class="card-body" id="setBody">${setBody()}</div></div>
    </div>
  </div>`;
}

function setBody() {
  if (setSec === 'model') {
    return `<div class="effective">当前生效：${DB.settings.models.providers.length} 个供应商 · 用于「聊需求」与生成</div>
      <div class="form-row"><div class="form-label"><b>供应商</b><small>OpenAI 兼容协议</small></div>
        <div class="form-ctl">
          ${DB.settings.models.providers.map((p) => `<div style="display:flex;align-items:center;gap:8px;margin-bottom:7px">
            <span class="dot" style="background:var(--green)"></span><span>${p}</span>
            <span class="chip chip-green">已连接</span>
            <span class="link" data-act="st-ping" style="margin-left:4px">测试</span></div>`).join('')}
          <button class="btn btn-sm" data-act="st-add-provider" style="margin-top:4px">＋ 添加供应商</button>
        </div></div>`;
  }
  if (setSec === 'comp') {
    return `<div class="effective">L3 机密内容：仅私有模型 · 云端模型已禁用</div>
      <div class="form-row"><div class="form-label"><b>分级规则</b><small>无法判定默认 L2</small></div>
        <div class="form-ctl" style="line-height:2">
          <div>L1 公开 → 任意已接入模型</div><div>L2 内部 → 白名单供应商</div>
          <div>L3 机密 → <b>仅私有部署模型</b></div><div>L4 个人信息 → 先脱敏再处理</div></div></div>
      <div class="form-row"><div class="form-label"><b>红线词表</b><small>${DB.settings.compliance.redwords} 条</small></div>
        <div class="form-ctl"><button class="btn btn-sm" data-act="st-words">管理词表</button></div></div>
      <div class="form-row"><div class="form-label"><b>审计流水</b><small>今日 ${DB.settings.compliance.audits} 条跨级使用</small></div>
        <div class="form-ctl"><button class="btn btn-sm" data-act="st-audit">查看并导出</button></div></div>`;
  }
  if (setSec === 'conn') {
    return `<div class="effective">飞书（私有化部署）· 轮询 3 分钟 · 用户身份代理</div>
      <div class="form-row"><div class="form-label"><b>飞书连接</b><small>内网网关</small></div>
        <div class="form-ctl">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
            <span class="dot" style="background:var(--amber)"></span>上次同步失败：应用权限范围变更
            <button class="btn btn-sm" data-act="st-retry">重连</button></div>
          <div style="color:var(--text-3);font-size:11.5px">同步范围：产品空间 · 多维表格（3 张）</div></div></div>
      <div class="form-row"><div class="form-label"><b>权限模式</b><small>决定谁能检索到什么</small></div>
        <div class="form-ctl"><div class="radio-row">
          <label><input type="radio" name="pm" checked> 用户身份代理（推荐）</label>
          <label><input type="radio" name="pm"> 应用身份 + 文档级 ACL</label></div></div></div>
      <div class="form-row"><div class="form-label"><b>MCP 连接器</b><small>对外能力</small></div>
        <div class="form-ctl" style="color:var(--text-2)">
          <div>· 知识库检索（只读）✓</div><div>· 需求池查询（只读）✓</div><div>· PRD 草稿生成（需授权）✓</div></div></div>`;
  }
  return `<div class="form-row"><div class="form-label"><b>全量导出</b><small>防锁定</small></div>
      <div class="form-ctl"><button class="btn btn-sm" data-act="st-export">导出全部（MD + JSON）</button>
        <div style="font-size:11.5px;color:var(--text-3);margin-top:6px">对话/笔记/需求/原型/文档，导出后可在其他工具还原 ≥95%</div></div></div>
      <div class="form-row"><div class="form-label"><b>删除语义</b><small>说清删什么</small></div>
        <div class="form-ctl" style="color:var(--text-2);line-height:1.9">
          删除知识源 → 条目软删，引用标记失效<br>删除需求 → 原型/文档一并归档，不物理删除
          <div style="margin-top:8px"><button class="btn btn-sm btn-danger" data-act="st-delete">清理已归档（30 天前）</button></div></div></div>`;
}

/* ---------- 分享 ---------- */
function renderShare(id) {
  const nid = id || needFromHash();
  const need = DB.deliverables.find((x) => x.id === nid) || {};
  const s = NS(nid);
  const dc = needDecisions(nid);
  const changes = (s.changes.length ? s.changes : (nid === 'd1' ? DB.changeSeed : [])).slice(0, 3);
  return `<div class="share-shell">
    <div class="share-bar">
      <div style="display:flex;align-items:center;gap:10px">
        <button class="btn btn-sm" data-act="go-back">← 返回</button>
        <span class="logo">PM</span>
        <div><b style="font-size:12.8px">${esc(need.name || '需求')} · 交互说明</b>
        <div style="font-size:11px;color:var(--text-3)">免登录可查看 · 有评论权限、无编辑权限</div></div>
      </div>
      <div style="display:flex;gap:8px">
        <span class="chip chip-gray">${s.pkgReady ? '交付包 v1' : '探索稿快照'}</span>
        <button class="btn btn-sm" data-act="share-annotate">添加标注</button>
        <button class="btn btn-sm" data-act="share-download">下载交付包</button>
      </div>
    </div>
    <div class="share-body">
      <div class="stack">
        <div class="card"><div class="card-body" style="display:grid;place-items:center;padding:28px">
          <div class="mock show-targets" style="width:300px">${mockBody(false)}</div>
        </div></div>
        <div class="card">
          <div class="card-head"><div class="card-title">结论摘要 <span class="sel">${dc ? dc.decided.length + ' 条已定' : '还没有结论'}</span></div></div>
          <div class="card-body" style="font-size:12.2px;color:var(--text-2);line-height:1.9">
            ${dc ? dc.decided.slice(0, 3).map((x) => `<div>· ${esc(x.t)}</div>`).join('') : '<div>还没有结论</div>'}
            ${dc && dc.rejected.length ? `<div style="margin-top:8px;color:var(--text-3);font-size:11.5px">
              否掉：${dc.rejected.map((r) => r.t).join('、')}</div>` : ''}
          </div>
        </div>
      </div>
      <div class="stack">
        <div class="card"><div class="card-head"><div class="card-title">文档条款对照</div>
          <span class="link" data-act="share-comment">写留言</span></div>
          <div class="card-body">
            <div class="rule-item"><div class="rule-id">3.1</div><div class="rule-tx">手机号 11 位，失焦校验</div></div>
            <div class="rule-item"><div class="rule-id">3.2</div><div class="rule-tx">验证码 6 位 / 60 秒有效</div></div>
            <div class="rule-item"><div class="rule-id">3.3</div><div class="rule-tx">错误提示四类文案</div></div>
            <div class="rule-item"><div class="rule-id">3.4</div><div class="rule-tx">双字段校验通过才可点登录</div></div>
          </div></div>
        <div class="card"><div class="card-head"><div class="card-title">最近变更</div></div>
          <div class="card-body" style="padding:4px 16px 8px">
            ${changes.map((c) => `<div class="log-item">
              <span class="log-kind k${c.kind}">${c.kind}</span>
              <div class="log-main"><div>${esc(c.t)}</div>
              <div class="log-meta">${c.scope} · ${c.time}</div></div></div>`).join('')}
            <div style="font-size:11.5px;color:var(--text-3);margin-top:8px">研发留言可直接转为变更项</div>
          </div></div>
      </div>
    </div>
  </div>`;
}

/* =========================================================
   需求工作区：一条需求 = 一条会话（对话为主轴 + 右侧产物栏）
   改需求 / 生成原型 / 改原型 / 出文档，都在同一个输入框里。
   结论不是页签，是 AI 在消息里提议的一张增量卡。
   ========================================================= */
let wsAside = true;

const NEED_CMDS = ['生成原型', '改原型', '出文档'];

function needChatOf(id) {
  if (!DB.needChat[id]) DB.needChat[id] = JSON.parse(JSON.stringify(DB.needChatEmpty));
  return DB.needChat[id];
}
function needDecisions(id) {
  const d = DB.deliverables.find((x) => x.id === id);
  return d && d.chat ? DB.decisions[d.chat] : null;
}
function nowHM() {
  const n = new Date();
  return String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
}

function renderNeedWS(id) {
  const d = DB.deliverables.find((x) => x.id === id) || DB.deliverables[0];
  if (d.archived) return renderArchived(d);
  const st = stageOf(d.id);
  return `<div class="page page-needws">
    <div class="page-head">
      <div>
        <div class="crumb"><a data-go="#/today">首页</a> / <a data-go="#/make">需求池</a> / <b>${esc(d.name)}</b></div>
        <h1 class="page-title">${esc(d.name)} <span class="stage-tag">${DB.STAGES[st]}</span></h1>
        <p class="page-sub">一条会话管到底：改需求、出原型、改原型、出文档都在这说 · 更新于 ${esc(d.updated)}</p>
      </div>
      <div class="head-acts">
        <button class="btn" data-act="need-ws">${wsAside ? '收起产物栏' : '展开产物栏'}</button>
        <span id="needPrimary">${primaryBtnHtml(d.id)}</span>
      </div>
    </div>

    <div class="needws ${wsAside ? '' : 'noaside'}">
      ${turnRail(d)}
      <div class="card chat-main">
        <div class="chat-area" id="needChatArea">${ncHtml(d.id)}</div>
        <div class="composer composer-v2">
          <div class="mode-row">
            <div class="mode-bar need-cmds">
              ${NEED_CMDS.map((c) => `<button data-act="need-cmd" data-c="${esc(c)}">${esc(c)}</button>`).join('')}
            </div>
            <span class="mode-hint">不用记命令，直接说「验证码改 4 位」也行</span>
          </div>
          <div class="composer-line">
            <textarea id="needInput" placeholder="接着聊：改需求、改原型、出文档…（Enter 发送）"></textarea>
            <button class="btn btn-primary" data-act="need-send" data-need="${d.id}">发送</button>
          </div>
        </div>
      </div>
      ${wsAside ? artifactCol(d.id) : ''}
    </div>
  </div>`;
}

/* ---------- 历史对话栏：把这个需求的每一轮对话列出来 ---------- */
function turnsOf(id) {
  const nc = needChatOf(id);
  const turns = [];
  (nc.msgs || []).forEach((m, i) => {
    if (m.role === 'me') {
      turns.push({ i, at: m.at || '', text: m.text, tags: [] });
      return;
    }
    if (!turns.length) return;
    const cur = turns[turns.length - 1];
    if (m.kind === 'proto' && !m.streaming) cur.tags.push('原型 v' + m.ver);
    else if (m.kind === 'doc') cur.tags.push('文档 ' + m.ver);
    else if (m.kind === 'delta') {
      const n = (m.decided || []).length + (m.pending || []).length;
      cur.tags.push(m.accepted ? '结论 +' + n : '结论待确认');
    }
  });
  return turns;
}

function turnRail(d) {
  const turns = turnsOf(d.id);
  const src = d.chat ? DB.threads[d.chat] : null;
  return `<div class="card chat-rail turn-rail" id="needRail">
    <div class="tr-head">历史对话 <span>${turns.length} 轮</span></div>
    ${src ? `<div class="tr-src">想法来自 <span class="link" data-go="#/think/${src.id}">${esc(src.title)}</span></div>` : ''}
    <div class="tr-list">
      ${turns.length ? turns.map((t, k) => `
        <div class="tr-item ${k === turns.length - 1 ? 'on' : ''}" data-act="nchat-goto" data-i="${t.i}" data-need="${d.id}"
          title="跳到这一轮">
          <div class="tr-t"><b>第 ${k + 1} 轮</b>${t.at ? '<span>' + esc(t.at) + '</span>' : ''}</div>
          <div class="tr-x">${esc(t.text)}</div>
          ${t.tags.length ? `<div class="tr-tags">${t.tags.map((x) => `<span class="chip chip-gray">${esc(x)}</span>`).join('')}</div>` : ''}
        </div>`).join('') : '<div class="tr-empty">还没有对话</div>'}
    </div>
    <div class="tr-foot">点一条跳到那次对话</div>
  </div>`;
}

/* 头部主按钮：已经在会话里，就不该再给「去聊需求」——这里本身就是对话 */
function primaryBtnHtml(id) {
  const na = nextAction(id);
  const dc = needDecisions(id);
  if (!dc) return `<button class="btn btn-primary" data-act="gen-proto" data-need="${id}">生成原型</button>`;
  if (na.disabled) return '<button class="btn btn-primary" data-go="#/share">分享交付包</button>';
  return `<button class="btn btn-primary" data-act="${na.act}" data-need="${id}">${na.label}</button>`;
}

/* ---------- 消息流 ---------- */
function ncHtml(id) {
  const nc = needChatOf(id);
  return nc.msgs.map((m, i) => ncMsgHtml(m, id, i)).join('');
}

function ncMsgHtml(m, id, i) {
  if (m.role === 'sys') return `<div class="chat-sys">${esc(m.text)}</div>`;
  if (m.role === 'me') {
    return `<div class="msg" data-mi="${i}"><div class="msg-av me">江</div><div class="msg-body">
      <div class="msg-name">你${m.at ? ' · ' + esc(m.at) : ''}</div><div class="bubble user">${esc(m.text)}</div></div></div>`;
  }
  if (m.kind === 'delta') return deltaCard(m, i, id);
  if (m.kind === 'proto') return protoCard(m, id);
  if (m.kind === 'doc') return docCard(m, id);
  return `<div class="msg"><div class="msg-av">AI</div><div class="msg-body">
    <div class="msg-name">助手</div><div class="bubble">${m.text}</div></div></div>`;
}

/* 结论增量卡：点 ✓ 才进结论，用户不用进去填表 */
function deltaCard(m, i, id) {
  const nd = (m.decided || []).length;
  const np = (m.pending || []).length;
  const state = m.accepted ? '已收进结论' : m.rejected ? '先不收 · 结论不动' : '点 ✓ 才进结论';
  return `<div class="msg"><div class="msg-av dcv">✓</div><div class="msg-body">
    <div class="msg-name">结论 <span class="jtag">${state}</span></div>
    <div class="dlt ${m.accepted ? 'done' : ''} ${m.rejected ? 'off' : ''}">
      <div class="dlt-h"><b>${nd}</b> 条建议已定 · <b>${np}</b> 条还没定</div>
      <div class="dlt-list">
        ${(m.decided || []).map((x) => `<div class="dlt-row"><span class="chip chip-green">已定</span>
          <div><b>${esc(x.t)}</b><em>依据：${esc(x.basis || '对话')}</em></div></div>`).join('')}
        ${(m.pending || []).map((x) => `<div class="dlt-row"><span class="chip chip-amber">待定</span>
          <div><b>${esc(x.t)}</b><em>会带进原型并标「待决策」</em></div></div>`).join('')}
      </div>
      ${m.accepted || m.rejected ? '' : `<div class="dlt-acts">
        <button class="btn btn-sm btn-primary" data-act="dc-accept" data-need="${id}" data-i="${i}">✓ 全部收下</button>
        <button class="btn btn-sm" data-act="dc-reject" data-need="${id}" data-i="${i}">先不收</button>
      </div>`}
    </div></div></div>`;
}

function protoCard(m, id) {
  if (m.streaming) {
    return `<div class="msg"><div class="msg-av pt">▤</div><div class="msg-body">
      <div class="msg-name">原型生成中 <span class="jtag">约 1 秒 · 出完直接进画布</span></div>
      <div class="pcard">
        <div class="pcard-stream"><span class="spinner"></span>
          <b>按结论排页面、套设计系统、画四态…</b></div>
      </div></div></div>`;
  }
  return `<div class="msg"><div class="msg-av pt">▤</div><div class="msg-body">
    <div class="msg-name">原型 v${m.ver} <span class="jtag">${esc(m.at || '')} · ${DB.proto.pages.length} 屏 · 由结论生成</span></div>
    <div class="pcard">
      <div class="pcard-thumbs">${DB.proto.pages.map((p, i) => `<div class="pcard-th">${miniMock(i)}<span>${esc(p)}</span></div>`).join('')}</div>
      <div class="pcard-h">这次改了什么</div>
      <div class="pcard-changes">${(m.changes || []).map((c) => `<div class="pcard-c">· ${esc(c)}</div>`).join('')}</div>
      ${m.gaps ? `<div class="pcard-gap">还有 ${m.gaps} 处待确认：${['账号锁定', '有效期文案', '协议入口', '异常态文案'].slice(0, m.gaps).join(' / ')}</div>` : ''}
      <div class="pcard-acts">
        <button class="btn btn-sm btn-primary" data-act="proto-open" data-need="${id}">打开画布</button>
        <button class="btn btn-sm" data-act="need-cmd" data-c="改原型：">继续说怎么改</button>
      </div>
    </div></div></div>`;
}

function docCard(m, id) {
  return `<div class="msg"><div class="msg-av pt">▤</div><div class="msg-body">
    <div class="msg-name">需求文档 ${esc(m.ver)} <span class="jtag">${esc(m.at || '')} · 由结论 + 原型 + 变更生成</span></div>
    <div class="pcard">
      <div class="pcard-changes">
        <div class="pcard-c">· ${m.chapters} 章 / ${m.clauses} 条，按原型结构排的章节</div>
        <div class="pcard-c">· 每条都带来源：结论第几条、原型哪个元素</div>
        <div class="pcard-c">· 查漏结果：原型有、文档没写的 1 处已标黄</div>
      </div>
      <div class="pcard-acts">
        <button class="btn btn-sm btn-primary" data-go="#/make/${id}?tab=doc">打开文档</button>
        <button class="btn btn-sm" data-go="#/make/${id}?tab=pkg">打包交付</button>
      </div>
    </div></div></div>`;
}

/* ---------- 右侧产物栏 ---------- */
function artifactCol(id) {
  const d = DB.deliverables.find((x) => x.id === id) || {};
  const trk = d.tracking || { points: [], ready: false };
  const dc = needDecisions(id);
  const s = NS(id);
  const nc = needChatOf(id);
  const v = nc.ver || 0;
  return `<div class="stack need-art" id="needArt">
    <div class="card">
      <div class="card-head"><div class="card-title">结论 <span class="sel">${dc ? dc.decided.length + ' 已定' : '—'}</span></div>
        <button class="link" data-go="#/make/${id}?tab=decision">完整</button></div>
      <div class="card-body" style="padding:2px 14px 12px">
        ${dc
          ? `<div class="art-row"><span class="dot" style="background:var(--green)"></span><span>已定 ${dc.decided.length} 条</span></div>
             <div class="art-row"><span class="dot" style="background:#c9ced0"></span><span>否掉 ${dc.rejected.length} 条</span></div>`
          : '<div class="art-empty">还没聊出结论</div>'}
        ${dc && dc.pending.length ? `<div class="art-pend"><span class="chip chip-amber">待定 ${dc.pending.length}</span>
          <span>${esc(dc.pending[0].t)}</span></div>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div class="card-title">原型 <span class="sel">${v ? 'v' + v : '未生成'}</span></div>
        ${v ? `<button class="link" data-act="proto-open" data-need="${id}">打开</button>` : ''}</div>
      <div class="card-body" style="padding:2px 14px 12px">
        ${v
          ? `<div class="art-row"><span class="dot" style="background:var(--amber)"></span><span>${DB.proto.pages.length} 屏 · L2 高保真</span></div>
             <div class="art-row"><span class="dot" style="background:var(--amber)"></span><span>探索稿，还没定稿</span></div>`
          : '<div class="art-empty">在对话里说「生成原型」</div>'}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div class="card-title">文档与交付 <span class="sel">${s.docReady ? '已生成' : '未生成'}</span></div></div>
      <div class="card-body" style="padding:2px 14px 12px">
        <div class="art-row"><span class="dot" style="background:${s.docReady ? 'var(--green)' : '#c9ced0'}"></span><span>需求文档 ${s.docReady ? 'v1 · 6 章' : '未生成'}</span></div>
        <div class="art-row"><span class="dot" style="background:${s.pkgReady ? 'var(--green)' : '#c9ced0'}"></span><span>交付包 ${s.pkgReady ? '已打包' : '未打包'}</span></div>
        <div class="art-tip">文档由结论 + 原型 + 变更生成，不用单独写</div>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div class="card-title">UI 设计 <span class="sel">${d.ui ? esc(d.ui.ver) : '未关联'}</span></div>
        ${d.ui ? `<button class="link" data-go="#/make/${id}?tab=ui">打开</button>` : ''}</div>
      <div class="card-body" style="padding:2px 14px 12px">
        ${d.ui ? `
          <div class="art-row"><span class="dot" style="background:var(--green)"></span><span>蓝湖 · ${d.ui.shots} 张画板</span></div>
          <div class="art-row"><span class="dot" style="background:${uiExpiry(d.ui.to) <= 7 ? 'var(--amber)' : 'var(--green)'}"></span>
            <span>链接还剩 ${uiExpiry(d.ui.to)} 天到期</span></div>
          <div class="art-row"><span class="dot" style="background:${trk.ready ? 'var(--green)' : '#c9ced0'}"></span>
            <span>埋点 ${trk.points.length} 个 · ${trk.ready ? '已出埋点需求表' : '未生成表'}</span></div>
          <button class="btn btn-sm" style="margin-top:8px" data-go="#/make/${id}?tab=ui">看定稿与埋点</button>`
        : `<div class="art-empty">还没关联蓝湖定稿</div>
           <button class="btn btn-sm" style="margin-top:6px" data-act="ui-link" data-need="${id}">粘贴蓝湖链接</button>`}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div class="card-title">变更 <span class="sel">${(s.changes.length || (id === 'd1' ? DB.changeSeed.length : 0))} 项</span></div>
        <button class="link" data-act="tab-${id}-doc">看文档</button></div>
      <div class="card-body" style="padding:2px 14px 12px">
        ${(s.changes.length ? s.changes : id === 'd1' ? DB.changeSeed : []).slice(0, 3).map((c) => `<div class="art-row">
          <span class="dot" style="background:var(--brand)"></span>
          <span>${esc(c.t || c)}</span></div>`).join('') || '<div class="art-empty">还没改过 · 改动会记在这里</div>'}
        <div class="art-tip">每次改动都记在会话里，评审核对用</div>
      </div>
    </div>
  </div>`;
}
