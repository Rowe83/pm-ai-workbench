const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))

function toast(msg) {
  const w = $("#toastWrap")
  const t = document.createElement("div")
  t.className = "toast"
  t.textContent = msg
  w.appendChild(t)
  setTimeout(() => t.remove(), 2200)
}

function nav(hash) {
  location.hash = String(hash).replace(/^#/, "")
}

function projectOf(id) {
  return DB.projects.find((p) => p.id === id) || DB.projects[0]
}

function needOf(id) {
  return STATE.needs.find((n) => n.id === id) || STATE.needs[0]
}

function leadOf(id) {
  return STATE.leads.find((l) => l.id === id)
}

function pendingLeads() {
  return STATE.leads.filter((l) => l.state !== "已处理" && l.state !== "暂不采纳")
}

function refreshBadge() {
  const n = pendingLeads().length
  const el = $("#needsBadge")
  if (!el) return
  el.textContent = String(n)
  el.hidden = n === 0
}

function openSheet(html) {
  $("#sheetBody").innerHTML = `<button class="link sheet-x" data-act="sheet-close">✕</button>${html}`
  $("#sheetOverlay").hidden = false
}

function closeSheet() {
  $("#sheetOverlay").hidden = true
}

function openDrawer(html) {
  $("#drawer").innerHTML = `<button class="link sheet-x" data-act="drawer-close">✕</button>${html}`
  $("#drawer").hidden = false
  $("#drawerMask").hidden = false
}

function closeDrawer() {
  $("#drawer").hidden = true
  $("#drawerMask").hidden = true
}

function parseHash() {
  const h = location.hash || "#/today"
  const [path, qs] = h.slice(1).split("?")
  const q = {}
  ;(qs || "").split("&").filter(Boolean).forEach((kv) => {
    const [k, v] = kv.split("=")
    q[k] = decodeURIComponent(v || "")
  })
  return { path, parts: path.split("/").filter(Boolean), q }
}

function setNav(name) {
  $$("#sidenav a").forEach((a) => a.classList.toggle("active", a.dataset.nav === name))
  $$(".side-bottom a").forEach((a) => a.classList.toggle("active", a.dataset.nav === name && name === "settings"))
}

function greetText() {
  const h = new Date().getHours()
  if (h < 12) return "上午好"
  if (h < 18) return "下午好"
  return "晚上好"
}

function silkMark() {
  return `<svg class="greet-silk" viewBox="0 0 420 90" aria-hidden="true">
    <defs><linearGradient id="silk" x1="0" x2="1"><stop stop-color="#7eb6ff" stop-opacity=".2"/><stop offset=".45" stop-color="#4d7dff"/><stop offset="1" stop-color="#8d7bff" stop-opacity=".85"/></linearGradient></defs>
    <path d="M8 52C70 8 118 86 176 40S268 8 312 48 392 78 414 36" fill="none" stroke="url(#silk)" stroke-width="18" opacity=".28"/>
    <path d="M8 54C72 14 116 80 178 42S270 12 314 50 390 74 414 38" fill="none" stroke="url(#silk)" stroke-width="2.2"/>
  </svg>`
}

function renderToday() {
  return `<div class="page">
    <div class="greet">
      <div>
        <h1>${greetText()}</h1>
        <div class="greet-meta">今天有 <b>3 件</b>事值得关注 · 1 个草稿待确认</div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-go="#/space/intake">接入项目</button>
        <button class="btn btn-primary" data-go="#/think/t1">＋ 开一个对话</button>
      </div>
      ${silkMark()}
    </div>
    <ol class="morning-list">
      <li class="flash coral">
        <div class="sigil" aria-hidden="true"><svg class="ico" viewBox="0 0 16 16"><path d="M4 3.4h8v9.2H4z"/><path d="M6 6.2h4M6 8.4h4M6 10.6h2.4"/></svg></div>
        <div>
          <div class="flash-top"><h2>沙龙报名名单能导出吗？</h2><small>需求发现</small></div>
          <p>运营端已有导出按钮，但不能据此断言导出的是报名时等级。需核对导出时点口径。</p>
          <div class="flash-tools">
            <button class="link" data-act="judge" data-id="salon">判断这条问题</button>
            <button class="link" data-go="#/needs">查看全部待判断（${pendingLeads().length}）</button>
          </div>
        </div>
      </li>
      <li class="flash amber">
        <div class="sigil" aria-hidden="true"><svg class="ico" viewBox="0 0 16 16"><path d="M3.2 11.6 6.4 8l2.2 2.2 4.2-5.2"/><path d="M3.2 13.2h9.6"/></svg></div>
        <div>
          <div class="flash-top"><h2>ZX-217 客户端已提交权限查询</h2><small>研发简报 · 模拟</small></div>
          <p>客户端已有提交记录。测试和发布尚未核实，不能判断已经上线。</p>
          <div class="flash-tools">
            <button class="link" data-go="#/make/n1?tab=progress">查看进展</button>
          </div>
        </div>
      </li>
      <li class="flash blue">
        <div class="sigil" aria-hidden="true"><svg class="ico" viewBox="0 0 16 16"><path d="M3 2.6h6.4l3.6 3.6v7.2H3z"/><path d="M9.2 2.6v3.8H13"/></svg></div>
        <div>
          <div class="flash-top"><h2>会员等级门槛还缺一份线上配置</h2><small>业务知识</small></div>
          <p>本地代码列出了 8 档等级。还需要核对生产环境实际启用的门槛，本地枚举不能代替线上规则。</p>
          <div class="flash-tools">
            <button class="link" data-go="#/space/member?tab=rules">核对依据</button>
          </div>
        </div>
      </li>
    </ol>
    <div class="sec-label" style="margin-top:28px">继续</div>
    <div class="continue-list">
      ${STATE.needs.map((n) => `<div class="list-row" data-go="#/make/${n.id}">
        <div style="flex:1"><b>${esc(n.name)} <span class="stage-tag">${STAGES[n.stage]}</span></b>
        <div class="meta-line">下一步：${n.stage === 0 ? "聊出结论" : n.protoFinal ? "生成需求文档" : "继续改原型"} · ${esc(n.updated)}</div></div>
        <span class="cont-arrow">→</span>
      </div>`).join("")}
    </div>
    <div class="sec-label" style="margin-top:28px">工具台</div>
    <div class="shelf">
      <div class="tool-card" data-act="tool-soon"><div class="tool-main"><div class="tool-n">流程图<span class="tool-on">已启用</span></div><div class="tool-d">节点 / 连线，保存到需求</div></div></div>
      <div class="tool-card" data-act="tool-soon"><div class="tool-main"><div class="tool-n">思维导图<span class="tool-on">已启用</span></div><div class="tool-d">按层级整理结论</div></div></div>
    </div>
  </div>`
}

function renderThink(id) {
  const t = DB.threads.find((x) => x.id === id) || DB.threads[0]
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/today">首页</a> / 聊需求 / <b>${esc(t.title)}</b></div>
        <h1 class="page-title" style="font-size:16px">${esc(t.title)}</h1>
        <p class="page-sub">${t.needId ? `已挂到需求「${esc(needOf(t.needId).name)}」` : "还没挂需求"} · 单模型</p>
      </div>
      <button class="btn btn-primary" data-go="#/make/${t.needId || "n1"}">打开需求</button>
    </div>
    <div class="think-grid">
      <div class="card chat-rail">
        <button class="btn" data-act="chat-new" style="margin:6px">＋ 新建对话</button>
        <div class="cr-list">
          ${DB.threads.map((x) => `<div class="cr-item ${x.id === t.id ? "on" : ""}" data-go="#/think/${x.id}">
            <div class="cr-t">${esc(x.title)}</div>
            <div class="cr-m">${x.needId ? "已挂需求" : "未挂需求"}</div>
          </div>`).join("")}
        </div>
      </div>
      <div class="card chat-main">
        <div class="chat-area" id="chatArea">
          ${t.msgs.map((m) => m.role === "sys"
            ? `<div class="chat-sys">${esc(m.text)}</div>`
            : `<div class="msg ${m.role === "me" ? "me" : ""}"><div class="bubble">${esc(m.text)}</div></div>`).join("")}
        </div>
        <div class="composer composer-v2">
          <div class="mode-row"><span class="mode-hint">多模型 / 辩论 / 专家团入口保留，首版走查用单模型。</span></div>
          <div class="composer-line">
            <textarea id="thinkInput" placeholder="继续追问，或换个角度质询…"></textarea>
            <button class="btn btn-primary" data-act="think-send" data-id="${t.id}">发送</button>
          </div>
        </div>
      </div>
    </div>
  </div>`
}

function renderSpaceList() {
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/today">首页</a> / 业务空间</div>
        <h1 class="page-title">业务空间</h1>
        <p class="page-sub">先接入项目，再查规则、版本和依据。代码现状不进知识库列表。</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-go="#/space/intake">继续接入</button>
        <button class="btn btn-primary" data-go="#/space/intake">接入项目</button>
      </div>
    </div>
    <p class="demo-note">当前为样例项目。GitLab 授权、解析和发布记录均为演示数据。</p>
    <div class="space-grid">
      ${DB.projects.map((p) => `<div class="space-card" data-go="#/space/${p.id}">
        <div><h3>${esc(p.name)}</h3><div class="meta-line">${esc(p.note)}</div></div>
        <div class="meta-line">${esc(p.env)} · ${esc(p.version)}</div>
      </div>`).join("")}
    </div>
    <div style="margin-top:16px"><button class="btn" data-go="#/space/member">先看示例 · 会员业务</button></div>
  </div>`
}

function renderIntake() {
  const step = STATE.intakeStep
  const titles = ["填写项目", "添加来源", "核对应用", "生成工作稿"]
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/space">业务空间</a> / 接入项目</div>
        <h1 class="page-title">建立业务空间</h1>
        <p class="page-sub">同一项目的代码和资料放在一起，可以分批补充。</p>
      </div>
    </div>
    <p class="demo-note">授权演示：不会访问公司内网，也不会读取真实仓库。</p>
    <div class="tabs-row">${titles.map((t, i) => `<button class="${i === step ? "on" : ""}" data-act="intake-step" data-i="${i}">${i + 1} ${t}</button>`).join("")}</div>
    ${step === 0 ? `<label>项目名称</label><input class="field" id="intakeName" value="增值业务" style="width:100%;margin:6px 0 12px">
      <label>本次想了解</label>
      <select class="field" style="width:100%;margin-top:6px"><option>核对生产环境</option><option>核对准生产环境</option><option>本地工作稿</option></select>` : ""}
    ${step === 1 ? `<div class="intake-src"><span><b>本地代码</b><small class="meta-line">可加入多个代码包</small></span><button class="btn btn-sm" data-act="intake-add">已加入 2 份</button></div>
      <div class="intake-src"><span><b>GitLab 仓库</b><small class="meta-line">只读连接 · 演示</small></span><button class="btn btn-sm" data-act="intake-git">模拟授权</button></div>
      <div class="intake-src"><span><b>业务资料</b><small class="meta-line">需求、纪要、发布记录</small></span><button class="btn btn-sm" data-act="intake-add">已加入 3 份</button></div>` : ""}
    ${step === 2 ? `<div class="card"><div class="card-body">
      <div class="list-row"><div><b>客户前端</b><small>本地包 · 版本待核实</small></div></div>
      <div class="list-row"><div><b>权益服务</b><small>GitLab · 待补发布单</small></div></div>
      <div class="list-row"><div><b>订单服务</b><small>无读取权限，已标出断点</small></div></div>
    </div></div>` : ""}
    ${step === 3 ? `<div class="step-list">
      <div class="step-item"><b>工作稿已生成</b><p class="meta-line">4 个应用候选，1 个仍无充分发布依据。</p></div>
      <div class="step-item"><b>需要核实</b><p class="meta-line">签约成功是否等于立即能看股票池？</p></div>
    </div>` : ""}
    <div style="display:flex;gap:8px;margin-top:18px">
      <button class="btn" data-go="#/space">暂存退出</button>
      ${step < 3 ? `<button class="btn btn-primary" data-act="intake-next">下一步</button>` : `<button class="btn btn-primary" data-go="#/space/value">打开工作稿</button>`}
    </div>
  </div>`
}

function spaceTabs(id, tab) {
  return `<div class="tabs-row">
    <button class="${tab === "map" ? "on" : ""}" data-go="#/space/${id}?tab=map">业务全景</button>
    <button class="${tab === "rules" ? "on" : ""}" data-go="#/space/${id}?tab=rules">业务规则</button>
    <button class="${tab === "versions" ? "on" : ""}" data-go="#/space/${id}?tab=versions">版本演变</button>
    <span class="grow"></span>
    <button class="btn btn-sm" data-go="#/space">切换项目</button>
  </div>`
}

function renderAnswer(pid) {
  const a = STATE.spaceAnswer
  if (!a || a.pid !== pid) return ""
  return `<div class="answer-card">
    <b>${esc(a.conclusion)}</b>
    <p class="meta-line">${esc(a.scope)}</p>
    <div>${a.cites.map((c) => `<span class="cite" data-act="cite" data-id="${c.id}" data-pid="${pid}">${esc(c.label)}</span>`).join("")}</div>
    <p class="meta-line">缺口：${a.gaps.map(esc).join("；")}</p>
    <div style="margin-top:10px;display:flex;gap:8px">
      <button class="btn btn-sm" data-act="save-lead" data-pid="${pid}">留作待判断</button>
    </div>
  </div>`
}

function renderAskBar(pid) {
  const p = projectOf(pid)
  return `<div class="space-ask"><form data-act="space-ask" data-pid="${pid}">
    <input id="spaceAsk" placeholder="向「${esc(p.name)}」提问…" value="${pid === "value" ? "签约后为什么看不到股票池" : "会员有几个等级"}">
    <button class="btn btn-primary" type="submit" aria-label="提问">↑</button>
  </form></div>`
}

function renderSpace(id, tab) {
  const p = projectOf(id)
  const cur = tab || "map"
  const nodes = DB.nodes[id] || []
  const edges = DB.edges[id] || []
  const selected = nodes.find((n) => n.id === STATE.selectedNode) || nodes[0]
  const rules = DB.rules[id] || []
  const rule = rules.find((r) => r.id === STATE.ruleId) || rules[0]
  const vers = DB.versions[id] || []
  const ver = vers.find((v) => v.id === STATE.versionId) || vers[vers.length - 1]
  let body = ""
  if (cur === "map") {
    body = `<div class="graph-wrap">
      <div class="graph-stage">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          ${edges.map(([a, b]) => {
            const na = nodes.find((n) => n.id === a)
            const nb = nodes.find((n) => n.id === b)
            return na && nb ? `<line x1="${na.x}" y1="${na.y}" x2="${nb.x}" y2="${nb.y}" stroke="#6d7788" stroke-width="0.4"/>` : ""
          }).join("")}
        </svg>
        ${nodes.map((n) => `<button class="graph-node ${selected && selected.id === n.id ? "on" : ""}" style="left:${n.x}%;top:${n.y}%" data-act="pick-node" data-id="${n.id}">${esc(n.name)}</button>`).join("")}
      </div>
      <div class="graph-side">
        <div class="sec-label">${esc(selected.name)}</div>
        <p style="font-size:12.5px;line-height:1.65">${esc(selected.fact)}</p>
        <p class="meta-line">${esc(p.version)} · 关联不等于因果</p>
      </div>
    </div>`
  } else if (cur === "rules") {
    body = `<div class="rule-layout">
      <div class="rule-nav">${rules.map((r) => `<button class="${rule && rule.id === r.id ? "on" : ""}" data-act="pick-rule" data-id="${r.id}">${esc(r.name)}</button>`).join("")}</div>
      <div class="card"><div class="card-body">
        <div style="display:flex;justify-content:space-between;gap:8px"><h3 style="margin:0">${esc(rule.name)}</h3><span class="chip chip-amber">${esc(rule.status)}</span></div>
        <p class="meta-line">${esc(p.name)} · ${esc(p.version)}</p>
        <div class="fact-row"><b>适用条件</b><span>${esc(rule.cond)}</span></div>
        <div class="fact-row"><b>判断逻辑</b><span>${esc(rule.logic)}</span></div>
        <div class="fact-row"><b>边界与例外</b><span>${esc(rule.except)}</span></div>
        <div class="fact-row"><b>待核实</b><span>${esc(rule.why)}</span></div>
        <div class="fact-row"><b>实现依据</b><span>${esc(rule.basis)}</span></div>
        <button class="btn btn-sm" data-go="#/space/${id}?tab=map">图中定位</button>
      </div></div>
    </div>`
  } else {
    body = `<div class="ver-rail">${vers.map((v) => `<button class="${ver.id === v.id ? "on" : ""}" data-act="pick-ver" data-id="${v.id}"><small>${esc(v.date)} · ${esc(v.id)}</small><b style="display:block">${esc(v.title)}</b></button>`).join("")}</div>
      <div class="card"><div class="card-body">
        <h3 style="margin-top:0">${esc(ver.id)} · ${esc(ver.title)}</h3>
        <p>${esc(ver.text)}</p>
        <p class="meta-line">问答锁定该版本，不会悄悄跳到最新。发布记录为演示，不能证明已对全部客户生效。</p>
      </div></div>`
  }
  return `<div class="page space-page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/today">首页</a> / <a href="#/space">业务空间</a> / <b>${esc(p.name)}</b></div>
        <h1 class="page-title">${esc(p.name)}</h1>
        <p class="page-sub">${esc(p.env)} · ${esc(p.version)}</p>
      </div>
    </div>
    <p class="demo-note">样例项目。回答只代表当前快照，缺证会列出缺口。</p>
    ${spaceTabs(id, cur)}
    ${body}
    ${renderAnswer(id)}
    ${renderAskBar(id)}
  </div>`
}

function renderNeeds() {
  const tab = STATE.needsTab
  const pending = pendingLeads()
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/today">首页</a> / 我的需求</div>
        <h1 class="page-title">我的需求</h1>
        <p class="page-sub">未确认的问题停在待判断。确认后才进入流水线。</p>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn" data-act="lead-new">录入反馈</button>
        <button class="btn btn-primary" data-act="need-new">新建需求</button>
      </div>
    </div>
    <div class="tabs-row">
      <button class="${tab === "pending" ? "on" : ""}" data-act="needs-tab" data-tab="pending">待判断 ${pending.length}</button>
      <button class="${tab === "confirmed" ? "on" : ""}" data-act="needs-tab" data-tab="confirmed">已确认 ${STATE.needs.length}</button>
      <span class="grow"></span>
      <button class="link" data-act="sources">来源与同步</button>
    </div>
    ${tab === "pending" ? pending.map((l) => `<div class="list-row" data-act="judge" data-id="${l.id}">
      <div style="flex:1"><b>${esc(l.title)}</b><small>${esc(l.text)}</small>
      <div class="meta-line">${esc(l.project)} · ${esc(l.source)} · ${esc(l.by)} · ${l.mats.length} 条材料 · ${l.events} 起事件 · ${esc(l.state)}</div></div>
      <span class="cont-arrow">→</span>
    </div>`).join("") || `<div class="empty"><h4>暂无待判断</h4><p>可以从业务空间提问后留作待判断。</p></div>`
    : STATE.needs.map((n) => `<div class="list-row" data-go="#/make/${n.id}">
      <div style="flex:1"><b>${esc(n.name)} <span class="stage-tag">${STAGES[n.stage]}</span></b>
      <div class="meta-line">${esc(n.no || "未填单号")} · ${esc(n.project)} · 更新于 ${esc(n.updated)}</div></div>
      <span class="cont-arrow">→</span>
    </div>`).join("")}
  </div>`
}

function judgeHtml(lead) {
  return `<h2>判断线索</h2>
    <p class="meta-line">${esc(lead.project)} · ${esc(lead.source)} · ${lead.mats.length} 条材料 · ${lead.events} 起事件</p>
    <div class="kv"><b>已确认的情况</b><p>${esc(lead.known)}</p></div>
    <div class="kv"><b>本次发现的差异</b><p>${esc(lead.diff)}</p></div>
    <div class="kv"><b>需要排除的情况</b><p>${esc(lead.counter)}</p></div>
    <button class="link" data-act="lead-mats" data-id="${lead.id}">查看反馈及分析依据</button>
    <div class="suggest-box"><b>AI 建议</b><p style="margin:6px 0 0">${esc(lead.advice)}</p></div>
    <div class="peer-row">
      <button data-act="lead-append" data-id="${lead.id}">补充已有需求</button>
      <button data-act="lead-create" data-id="${lead.id}">新建独立需求</button>
      <button data-act="lead-wait" data-id="${lead.id}">待核实</button>
    </div>
    <div style="margin-top:12px"><button class="link" data-act="lead-decline" data-id="${lead.id}">暂不采纳</button></div>`
}

function needPrimaryBtn(n) {
  if (n.stage === 0) return `<button class="btn btn-primary" data-act="need-decide" data-id="${n.id}">确认结论</button>`
  if (!n.protoReady) return `<button class="btn btn-primary" data-act="need-proto" data-id="${n.id}">生成原型</button>`
  if (!n.protoFinal) return `<button class="btn btn-primary" data-go="#/design/${n.id}">去画布定稿</button>`
  if (!n.docReady) return `<button class="btn btn-primary" data-act="need-doc" data-id="${n.id}">生成需求文档</button>`
  return `<button class="btn btn-primary" data-go="#/make/${n.id}?tab=pkg">打包交付</button>`
}

function needTabs(n, tab) {
  const items = [
    ["", "会话"],
    ["decision", "结论"],
    ["evidence", "依据"],
    ["progress", "进展"],
    ["doc", "需求文档"],
    ["pkg", "交付包"],
  ]
  return `<div class="tabs-row">${items.map(([k, t]) => {
    const href = k ? `#/make/${n.id}?tab=${k}` : `#/make/${n.id}`
    const on = (tab || "") === k
    return `<button class="${on ? "on" : ""}" data-go="${href}">${t}</button>`
  }).join("")}</div>`
}

function renderNeedWS(id) {
  const n = needOf(id)
  return `<div class="page page-needws">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/today">首页</a> / <a href="#/needs">我的需求</a> / <b>${esc(n.name)}</b></div>
        <h1 class="page-title">${esc(n.name)} <span class="stage-tag">${STAGES[n.stage]}</span></h1>
        <p class="page-sub">${esc(n.no || "未填单号")} · ${esc(n.project)} · 会话驱动出原型和文档</p>
      </div>
      <div style="display:flex;gap:8px">
        ${n.protoReady ? `<button class="btn" data-go="#/design/${n.id}">打开原型</button>` : ""}
        ${needPrimaryBtn(n)}
      </div>
    </div>
    ${needTabs(n, "")}
    <div class="needws">
      <div class="card chat-rail turn-rail">
        <div class="tr-head">历史对话</div>
        <div class="tr-list">${n.msgs.filter((m) => m.role === "me").map((m, i) => `<div class="tr-item"><div class="tr-t"><b>第 ${i + 1} 轮</b></div><div class="tr-x">${esc(m.text)}</div></div>`).join("") || "<div class='tr-empty'>还没有对话</div>"}</div>
      </div>
      <div class="card chat-main">
        <div class="chat-area">${n.msgs.map((m) => m.role === "sys" ? `<div class="chat-sys">${esc(m.text)}</div>` : `<div class="msg ${m.role === "me" ? "me" : ""}"><div class="bubble">${esc(m.text)}</div></div>`).join("")}
          ${n.protoReady ? `<div class="chat-sys">已生成探索稿 · <span class="link" data-go="#/design/${n.id}">打开画布</span></div>` : ""}
          ${n.docReady ? `<div class="chat-sys">文档草稿已生成 · <span class="link" data-go="#/make/${n.id}?tab=doc">查看文档</span></div>` : ""}
        </div>
        <div class="composer composer-v2">
          <div class="mode-row">
            <div class="mode-bar need-cmds">
              <button data-act="need-proto" data-id="${n.id}">生成原型</button>
              <button data-act="need-doc" data-id="${n.id}">出文档</button>
            </div>
          </div>
          <div class="composer-line">
            <textarea id="needInput" placeholder="接着聊：改需求、改原型、出文档…"></textarea>
            <button class="btn btn-primary" data-act="need-send" data-id="${n.id}">发送</button>
          </div>
        </div>
      </div>
      <div class="card"><div class="card-body">
        <div class="sec-label">产物</div>
        <p class="meta-line">依据 ${n.evidence.length} 条 · <span class="link" data-go="#/make/${n.id}?tab=evidence">查看</span></p>
        <p class="meta-line">进展：${n.bound ? "客户端已提交，测试未核实" : "尚未关联研发"} · <span class="link" data-go="#/make/${n.id}?tab=progress">查看</span></p>
        <p class="meta-line">原型：${n.protoFinal ? "定稿" : n.protoReady ? "探索稿" : "未生成"}</p>
        <p class="meta-line">文档：${n.docReady ? "草稿已出" : "未生成"}</p>
      </div></div>
    </div>
  </div>`
}

function renderNeedTab(id, tab) {
  const n = needOf(id)
  let body = ""
  if (tab === "decision") {
    body = `<div class="card"><div class="card-body">
      <div class="sec-label">已定</div>
      <p>返回页面时重查一次权限。</p>
      <div class="sec-label">还没定</div>
      <p>停在原页是否要自动出现股票池。</p>
    </div></div>`
  } else if (tab === "evidence") {
    body = n.evidence.map((e) => `<div class="list-row" data-go="${e.go}"><div><b>${esc(e.title)}</b><small>${esc(e.group)}</small></div></div>`).join("")
  } else if (tab === "progress") {
    body = !n.bound
      ? `<p>尚未关联研发。没有提交记录时，不推断完成度。</p><button class="btn btn-primary" data-act="bind-dev" data-id="${n.id}">关联 ZX-217</button>`
      : `<p class="demo-note">还不能判断已上线。提交记录为演示数据，不换算完成率。</p>
        <p class="meta-line">有新证据待复核：<span class="link" data-act="judge" data-id="stock">客户停在原页是否已被 ZX-217 覆盖</span></p>
        <table class="progress-table"><thead><tr><th>应用</th><th>提交</th><th>合并</th><th>测试</th><th>发布</th><th>生效</th></tr></thead>
        <tbody>${n.progress.map((r) => `<tr><td>${esc(r.app)}</td><td>${esc(r.commit)}</td><td>${esc(r.merge)}</td><td>${esc(r.test)}</td><td>${esc(r.release)}</td><td>${esc(r.live)}</td></tr>`).join("")}</tbody></table>`
  } else if (tab === "doc") {
    body = n.docReady
      ? `<div class="card"><div class="card-body"><h3>签约后查看股票池</h3><p>1. 背景与目标</p><p>2. 功能规则：返回时重查一次。</p><p>缺口：停在原页是否扩范围仍待确认。</p></div></div>`
      : `<p>定稿后才能生成文档。</p>`
  } else if (tab === "pkg") {
    body = n.docReady
      ? `<p>交付包含文档草稿、原型说明和变更摘要。</p><button class="btn btn-primary" data-go="#/share/${n.id}">打开分享页</button>`
      : `<p>文档未就绪，暂不可打包。</p>`
  }
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/needs">我的需求</a> / <a href="#/make/${n.id}">${esc(n.name)}</a></div>
        <h1 class="page-title">${esc(n.name)}</h1>
      </div>
      <button class="btn" data-go="#/make/${n.id}">回到会话</button>
    </div>
    ${needTabs(n, tab)}
    ${body}
  </div>`
}

function renderCanvas(id) {
  const n = needOf(id)
  if (!n.protoReady) {
    return `<div class="page"><h3>还没有原型可改</h3><p>回会话说「生成原型」。</p><button class="btn btn-primary" data-go="#/make/${id}">回到会话</button></div>`
  }
  const pages = [
    { name: "股票池入口", html: `<h4>星河精选</h4><p>股票池</p><button class="btn btn-sm">查看持仓</button>` },
    { name: "签约返回", html: `<h4>签约成功</h4><p>正在重新查询权限…</p>` },
    { name: "权益未生效", html: `<h4>股票池</h4><div class="empty">权益尚未生效，请稍后刷新</div>` },
  ]
  const page = pages[STATE.canvasPage] || pages[0]
  return `<div class="canvas-page">
    <div class="canvas-top">
      <button class="btn btn-sm" data-go="#/make/${id}">← 返回会话</button>
      <div style="font-weight:550;font-size:12.8px">${esc(n.name)} · ${esc(page.name)}</div>
      <span class="chip ${n.protoFinal ? "chip-green" : "chip-amber"}">${n.protoFinal ? "定稿" : "探索稿"}</span>
      <div style="margin-left:auto;display:flex;gap:8px">
        ${n.protoFinal ? `<button class="btn btn-sm btn-primary" data-act="need-doc" data-id="${id}">生成需求文档</button>` : `<button class="btn btn-sm btn-primary" data-act="need-final" data-id="${id}">定稿</button>`}
      </div>
    </div>
    <div class="canvas-main">
      <div class="canvas-left">
        <h5>页面</h5>
        ${pages.map((p, i) => `<div class="pg-item ${i === STATE.canvasPage ? "active" : ""}" data-act="cv-page" data-i="${i}">▸ ${p.name}</div>`).join("")}
      </div>
      <div class="canvas-stage"><div class="phone">${page.html}</div></div>
    </div>
  </div>`
}

function renderLibrary() {
  return `<div class="page">
    <div class="page-head">
      <div>
        <div class="crumb"><a href="#/today">首页</a> / 知识库</div>
        <h1 class="page-title">知识库</h1>
        <p class="page-sub">按业务线找条款和历史需求。代码文件和图谱节点不在这里。</p>
      </div>
    </div>
    ${DB.library.map((x) => `<div class="list-row"><div><b>${esc(x.title)}</b><small>${esc(x.biz)} · ${esc(x.type)} · ${esc(x.snippet)}</small></div></div>`).join("")}
  </div>`
}

function renderSettings() {
  return `<div class="page">
    <div class="page-head"><div>
      <div class="crumb"><a href="#/today">首页</a> / 设置</div>
      <h1 class="page-title">设置</h1>
      <p class="page-sub">模型、连接器与合规。业务空间接入目前为演示，不配置真实 GitLab。</p>
    </div></div>
    <div class="card"><div class="card-body">
      <p>当前用户：小江 · 增值产品经理</p>
      <p class="meta-line">项目接入、解析、提交记录均为样例数据。</p>
    </div></div>
  </div>`
}

function renderShare(id) {
  const n = needOf(id)
  return `<div class="page">
    <h1 class="page-title">${esc(n.name)} · 只读分享</h1>
    <p class="page-sub">评审人可查看，不可改稿。</p>
    <div class="card"><div class="card-body">
      <p>结论：返回页面时重查一次权限。</p>
      <p>文档状态：${n.docReady ? "草稿可看" : "尚未生成"}</p>
    </div></div>
  </div>`
}

function searchItems(q) {
  const s = q.trim().toLowerCase()
  const hits = []
  STATE.needs.forEach((n) => hits.push({ t: n.name + " " + (n.no || ""), k: "需求", go: "#/make/" + n.id }))
  STATE.leads.forEach((l) => hits.push({ t: l.title, k: "待判断", go: "#/needs", act: l.id }))
  DB.projects.forEach((p) => hits.push({ t: p.name, k: "项目", go: "#/space/" + p.id }))
  Object.values(DB.rules).flat().forEach((r) => hits.push({ t: r.name, k: "规则", go: "#/space/" + (r.id === "access" ? "value" : "member") + "?tab=rules" }))
  DB.library.forEach((x) => hits.push({ t: x.title, k: "知识", go: "#/library" }))
  return hits.filter((h) => !s || (h.t + " " + h.k).toLowerCase().includes(s)).slice(0, 12)
}

function renderSearch(q) {
  const hits = searchItems(q || "")
  $("#searchResults").innerHTML = hits.map((h) => `<div class="res-item" data-go="${h.go}" ${h.act ? `data-act="judge" data-id="${h.act}"` : ""}><b>${esc(h.t)}</b><small>${esc(h.k)}</small></div>`).join("") || `<p class="meta-line">没有匹配结果</p>`
}

function route() {
  const { parts, q } = parseHash()
  const app = $("#app")
  const root = parts[0] || "today"
  closeDrawer()
  if (root === "today") { setNav("today"); app.innerHTML = renderToday() }
  else if (root === "think") { setNav("think"); app.innerHTML = renderThink(parts[1] || "t1") }
  else if (root === "space") {
    setNav("space")
    if (!parts[1]) app.innerHTML = renderSpaceList()
    else if (parts[1] === "intake") app.innerHTML = renderIntake()
    else app.innerHTML = renderSpace(parts[1], q.tab || "map")
  }
  else if (root === "needs" || root === "inbox" || (root === "make" && !parts[1])) {
    setNav("needs")
    if (q.tab === "confirmed") STATE.needsTab = "confirmed"
    app.innerHTML = renderNeeds()
  }
  else if (root === "make") {
    setNav("needs")
    app.innerHTML = q.tab ? renderNeedTab(parts[1], q.tab) : renderNeedWS(parts[1])
  }
  else if (root === "design") { setNav("needs"); app.innerHTML = renderCanvas(parts[1] || "n1") }
  else if (root === "library") { setNav("library"); app.innerHTML = renderLibrary() }
  else if (root === "settings") { setNav("settings"); app.innerHTML = renderSettings() }
  else if (root === "share") { setNav(""); app.innerHTML = renderShare(parts[1] || "n1") }
  else { setNav("today"); app.innerHTML = renderToday() }
  refreshBadge()
  app.scrollTop = 0
}

function handleAct(act, el) {
  if (act === "search-open") {
    $("#searchOverlay").hidden = false
    $("#searchInput").value = ""
    renderSearch("")
    $("#searchInput").focus()
    return
  }
  if (act === "sheet-close") return closeSheet()
  if (act === "drawer-close") return closeDrawer()
  if (act === "help") return toast("主路径：首页 → 业务空间 → 待判断 → 需求工作区")
  if (act === "user") return toast(DB.me.name + " · " + DB.me.role)
  if (act === "tool-soon") return toast("工具台沿用当前原型，首版走查不展开")
  if (act === "chat-new") { toast("已开一个空白对话"); return nav("#/think/t1") }
  if (act === "think-send") {
    const t = DB.threads.find((x) => x.id === el.dataset.id)
    const v = ($("#thinkInput") || {}).value
    if (!t || !v || !v.trim()) return
    t.msgs.push({ role: "me", text: v.trim() })
    t.msgs.push({ role: "ai", text: "已记下。需要的话可以挂到对应需求，再决定是否扩范围。" })
    return route()
  }
  if (act === "intake-step") { STATE.intakeStep = Number(el.dataset.i); return route() }
  if (act === "intake-next") { STATE.intakeStep = Math.min(3, STATE.intakeStep + 1); return route() }
  if (act === "intake-add") return toast("样例材料已加入清单")
  if (act === "intake-git") return toast("授权演示完成，未读取真实仓库")
  if (act === "pick-node") { STATE.selectedNode = el.dataset.id; return route() }
  if (act === "pick-rule") { STATE.ruleId = el.dataset.id; return route() }
  if (act === "pick-ver") { STATE.versionId = el.dataset.id; return route() }
  if (act === "cite") {
    const pack = DB.answers[el.dataset.pid]
    const c = pack.cites.find((x) => x.id === el.dataset.id)
    if (c) openSheet(`<h3>${esc(c.label)}</h3><p>${esc(c.detail)}</p>`)
    return
  }
  if (act === "save-lead") {
    const exists = STATE.leads.find((l) => l.id === "ask-" + el.dataset.pid)
    if (!exists) {
      const a = STATE.spaceAnswer
      STATE.leads.unshift({
        id: "ask-" + el.dataset.pid,
        title: a.conclusion,
        text: a.scope,
        known: a.conclusion,
        diff: a.gaps.join("；"),
        counter: "缺证部分不能写成已确认规则。",
        advice: "补齐缺口后再决定是否建需求。",
        project: projectOf(el.dataset.pid).name,
        source: "业务空间",
        by: "小江",
        state: "待判断",
        mats: a.cites.map((c) => ["业务空间", c.label, c.detail]),
        events: 1,
      })
    }
    STATE.needsTab = "pending"
    toast("已留作待判断")
    return nav("#/needs")
  }
  if (act === "needs-tab") { STATE.needsTab = el.dataset.tab; return route() }
  if (act === "sources") {
    openSheet(`<h3>来源与同步</h3><p>以下为演示状态。</p><table class="src-table"><tr><th>来源</th><th>范围</th><th>最近成功</th><th>状态</th></tr>${DB.sources.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join("")}</table>`)
    return
  }
  if (act === "judge") {
    const lead = leadOf(el.dataset.id)
    if (lead) openDrawer(judgeHtml(lead))
    $("#searchOverlay").hidden = true
    return
  }
  if (act === "lead-mats") {
    const lead = leadOf(el.dataset.id)
    openDrawer(`<h2>来源与依据</h2>${lead.mats.map((m) => `<div class="kv"><b>${esc(m[0])} · ${esc(m[1])}</b><p>${esc(m[2])}</p></div>`).join("")}<button class="btn" data-act="judge" data-id="${lead.id}">返回判断</button>`)
    return
  }
  if (act === "lead-append") {
    const lead = leadOf(el.dataset.id)
    lead.state = "已处理"
    closeDrawer()
    toast("已补充到 ZX-217，未改原范围")
    return route()
  }
  if (act === "lead-create") {
    const lead = leadOf(el.dataset.id)
    lead.state = "已处理"
    const id = "n" + Date.now()
    STATE.needs.unshift({
      id,
      name: lead.title.slice(0, 28),
      no: "",
      project: lead.project,
      stage: 0,
      updated: "刚刚",
      protoReady: false,
      protoFinal: false,
      docReady: false,
      pkgReady: false,
      bound: false,
      evidence: lead.mats.map((m) => ({ group: m[0], title: m[1], go: "#/space" })),
      progress: [],
      msgs: [
        { role: "sys", text: "从待判断新建。先聊清楚范围，再决定是否扩到交付。" },
        { role: "me", text: lead.text },
      ],
    })
    closeDrawer()
    STATE.needsTab = "confirmed"
    toast("已生成需求草稿，请确认后进入流水线")
    return nav("#/make/" + id)
  }
  if (act === "lead-wait") {
    const lead = leadOf(el.dataset.id)
    lead.state = "等证据"
    closeDrawer()
    toast("已标为待核实")
    return route()
  }
  if (act === "lead-decline") {
    openSheet(`<h3>暂不采纳</h3><p>请填写理由。取消不会写入。</p><textarea id="declineReason" style="width:100%;min-height:72px"></textarea>
      <div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-primary btn-sm" data-act="lead-decline-ok" data-id="${el.dataset.id}">确认</button><button class="btn btn-sm" data-act="sheet-close">取消</button></div>`)
    return
  }
  if (act === "lead-decline-ok") {
    const lead = leadOf(el.dataset.id)
    lead.state = "暂不采纳"
    closeSheet(); closeDrawer()
    toast("已留痕，未建需求")
    return route()
  }
  if (act === "lead-new") {
    openSheet(`<h3>录入反馈</h3><textarea id="leadText" style="width:100%;min-height:80px" placeholder="粘贴原文"></textarea>
      <button class="btn btn-primary" data-act="lead-save" style="margin-top:10px">保存为待判断</button>`)
    return
  }
  if (act === "lead-save") {
    const v = ($("#leadText") || {}).value || "新录入的反馈"
    STATE.leads.unshift({
      id: "m" + Date.now(), title: v.slice(0, 24), text: v, known: "待核对", diff: v, counter: "需排除重复转述",
      advice: "先对照已有需求。", project: "未关联", source: "手工补录", by: "小江", state: "待判断", mats: [["手工补录", "原文", v]], events: 1,
    })
    closeSheet(); toast("已进入待判断"); return route()
  }
  if (act === "need-new") {
    STATE.needs.push({
      id: "n" + Date.now(), name: "未命名需求", no: "", project: "未关联", stage: 0, updated: "刚刚",
      protoReady: false, protoFinal: false, docReady: false, pkgReady: false, bound: false, evidence: [], progress: [],
      msgs: [{ role: "sys", text: "直接新建。建议先判断是否已有能力。" }],
    })
    STATE.needsTab = "confirmed"
    toast("已新建，默认进入聊清楚")
    return nav("#/needs?tab=confirmed")
  }
  if (act === "need-send") {
    const n = needOf(el.dataset.id)
    const v = ($("#needInput") || {}).value
    if (!v || !v.trim()) return
    n.msgs.push({ role: "me", text: v.trim() })
    n.msgs.push({ role: "ai", text: "已记下。可以说「生成原型」或继续补充范围。" })
    return route()
  }
  if (act === "need-decide") {
    const n = needOf(el.dataset.id)
    n.stage = 1
    toast("结论已记下，可以生成原型")
    return route()
  }
  if (act === "need-proto") {
    const n = needOf(el.dataset.id)
    n.protoReady = true
    n.stage = 2
    toast("已生成探索稿")
    return nav("#/design/" + n.id)
  }
  if (act === "need-final") {
    const n = needOf(el.dataset.id)
    if (!n.protoReady) { toast("请先生成原型"); return }
    n.protoFinal = true
    n.stage = 3
    toast("已定稿")
    return route()
  }
  if (act === "need-doc") {
    const n = needOf(el.dataset.id)
    if (!n.protoFinal) { toast("探索稿不能出文档，请先定稿"); return }
    n.docReady = true
    n.stage = 3
    return nav("#/make/" + n.id + "?tab=doc")
  }
  if (act === "bind-dev") {
    const n = needOf(el.dataset.id)
    n.bound = true
    n.progress = needOf("n1").progress
    return route()
  }
  if (act === "cv-page") { STATE.canvasPage = Number(el.dataset.i); return route() }
}

document.addEventListener("click", (e) => {
  const go = e.target.closest("[data-go]")
  const actEl = e.target.closest("[data-act]")
  if (actEl) {
    const act = actEl.dataset.act
    if (act === "space-ask") return
    e.preventDefault()
    handleAct(act, actEl)
    if (go && act !== "judge") nav(go.dataset.go)
    return
  }
  if (go) {
    e.preventDefault()
    nav(go.dataset.go)
    $("#searchOverlay").hidden = true
  }
  if (e.target.id === "drawerMask") closeDrawer()
  if (e.target.id === "searchOverlay") $("#searchOverlay").hidden = true
  if (e.target.id === "sheetOverlay") closeSheet()
})

document.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-act='space-ask']")
  if (!form) return
  e.preventDefault()
  const pid = form.dataset.pid
  const q = ($("#spaceAsk") || {}).value || ""
  const pack = DB.answers[pid]
  STATE.spaceAnswer = { pid, ...pack, q }
  route()
})

document.addEventListener("input", (e) => {
  if (e.target.id === "searchInput") renderSearch(e.target.value)
})

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault()
    handleAct("search-open")
  }
  if (e.key === "Escape") {
    $("#searchOverlay").hidden = true
    closeSheet()
    closeDrawer()
  }
})

window.addEventListener("hashchange", route)
if (!location.hash) location.hash = "#/today"
route()
