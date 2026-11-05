/* ===== 演示数据（原型先行版） ===== */
const DB = {};

DB.me = { name: '小江', role: '效率型 PM · 背 2 条产品线' };

/* 阶段：0 聊清楚 · 1 出原型 · 2 改原型 · 3 出文档 · 4 已交付 */
DB.STAGES = ['聊清楚', '出原型', '改原型', '出文档', '已交付'];

/* 全局演示状态：随着演示推进而改变（刷新即重置，方便反复演示） */
DB.state = {
  protoReady: false,   // 是否已生成原型（探索稿）
  protoFinal: false,   // 是否已定稿
  docReady: false,     // 是否已生成需求文档
  pkgReady: false,     // 是否已打包交付
  changes: [],         // 变更项
};

/* 每条需求有自己的流水线状态：新建需求不会串到别的需求上 */
const NEED0 = () => ({ protoReady: false, protoFinal: false, docReady: false, pkgReady: false, changes: [] });
DB.needs = {
  d1: Object.assign(NEED0(), { protoReady: true }),   // d1 已生成 v2 探索稿（会话里有）
  d2: NEED0(),
  d3: Object.assign(NEED0(), { protoReady: true, protoFinal: true, docReady: true, pkgReady: true }),
  d0: Object.assign(NEED0(), { protoReady: true, protoFinal: true, docReady: true, pkgReady: true }),
};
function NS(id) {
  if (!DB.needs[id]) DB.needs[id] = NEED0();
  return DB.needs[id];
}
DB.state = DB.needs.d1;

/* 今日 */
DB.today = {
  stats: { pending: 3, drafts: 2 },
  continueList: [
    { id: 'd1', name: '登录改版', stage: 1, next: '下一步：生成原型', time: '刚刚', dot: 'brand' },
    { id: 'd2', name: '支付流程 · 退款防重', stage: 0, next: '下一步：形成结论', time: '昨天', dot: 'amber' },
    { id: 'd3', name: '会员权益页', stage: 4, next: '已交付', time: '2 天前', dot: 'gray' },
  ],
  todo: [
    { icon: '📥', color: 'brand', title: '收集箱 7 条待打标', sub: '最早一条来自 3 天前', act: '处理', go: '#/inbox' },
    { icon: '✎', color: 'amber', title: '1 条需求结论待确认', sub: '登录改版 · 2 项「还没定」', act: '查看', go: '#/make/d1?tab=decision' },
    { icon: '🔌', color: 'red', title: '飞书连接异常（1）', sub: '上次同步失败 · 权限范围变更', act: '重连', go: '#/settings' },
  ],
};

/* 议题（想清楚） */
DB.threads = {
  t1: {
    title: '登录该不该拆成两步？',
    question: '把「手机号 + 验证码」拆成两个页面，会不会掉转化率？',
    drawer: {
      sources: [
        { t: '登录页转化漏斗 · 近 30 天', lv: 'L2' },
        { t: '用户访谈 2026-09（8 人）', lv: 'L2' },
        { t: '支付流程 PRD · 3.2 二次确认', lv: 'L2' },
      ],
      related: [{ t: '需求条目 #214 · 登录验证码收不到' }],
      branches: [
        { t: '方案一：保持单页（当前）', active: true },
        { t: '方案二：拆两步 + 进度提示', active: false },
      ],
    },
    messages: [
      { role: 'me', text: '把「手机号 + 验证码」拆成两个页面，会不会掉转化率？我们现在的登录页是单页表单。' },
      {
        role: 'ai', mode: 'compare',
        models: [
          {
            name: '模型 A · GPT-5',
            text: '会掉 <span class="hl">8~12%</span>。主要流失发生在第二屏的等待期，用户看到单独一个"输入验证码"页面会认为流程变长。<b>建议</b>：加进度指示 + 保留返回，可把损失压到 3% 以内。',
            tone: 'red',
          },
          {
            name: '模型 B · Claude',
            text: '不会掉，<span class="hl">反而可能提升完读率</span>。单页表单里两个字段并列，用户容易先点验证码再回头改手机号。<b>建议</b>：拆分后用自动聚焦 + 60 秒倒计时，认知负荷明显下降。',
            tone: 'green',
          },
        ],
      },
      { role: 'me', text: '但我们现在的漏斗数据显示，62% 用户在首屏就填完了手机号。' },
      {
        role: 'ai',
        text: '那这个数据很关键：它说明你的用户已经习惯"先填手机号"，拆分带来的"流程变长"感知其实很弱。真正的收益应该落在<b>错误定位</b>——现在 18% 的重复获取验证码，本质是用户不知道验证码发没发出去。建议先做错误提示细分，观察两周再决定拆不拆。',
      },
    ],
    divergence: {
      count: 2,
      points: [
        { t: '对「第二屏流失率」的估计', a: '8~12%', b: '基本无影响' },
        { t: '拆分是否影响注册完成率', a: '会降低', b: '会提升' },
      ],
    },
  },
};

/* ===== 会话扩展：多开 / 圆桌四模式 / 状态 =====
   一个对话 = 一个议题；可搜索、可归档、可挂到一条需求上 */
Object.assign(DB.threads.t1, {
  id: 't1', needId: 'd1', updated: '刚刚', group: '今天', mode: 'solo', status: 'open',
  picked: [],
  participants: [
    { who: '你', tag: 'PM', color: '#1a1a1a' },
    { who: '助手', tag: 'AI', color: '#6b6b6b' },
  ],
});

/* ① 辩论场：正方 / 反方 / 裁判，先吵后收 */
DB.threads.t1.debate = [
  { role: 'system', text: '辩论开始 · 议题：登录该不该拆成两步 · 裁判不站队，只管收敛分歧' },
  {
    role: 'ai', side: 'con', round: 1, claim: '不拆：第二屏会掉量',
    text: '别拆。漏斗显示 62% 用户首屏就填完手机号，他们已经习惯单页。多一次页面跳转，第二屏平均流失 8~12%——为了一个不确定的收益，先亏掉确定的转化。',
  },
  {
    role: 'ai', side: 'pro', round: 1, claim: '拆：单页有结构性缺陷',
    text: '单页的问题不是长，是<b>顺序错乱</b>：两个字段并列，用户会先点验证码再回头改手机号，然后验证码失效。拆分是为了让「填手机号 → 拿验证码 → 填验证码」有先后关系，这不是审美问题。',
  },
  {
    role: 'ai', side: 'con', round: 2, claim: '先后关系不靠拆页也能做',
    text: '那就不拆页也能解决：手机号没通过校验，验证码框置灰不可点。你要的是顺序，不是多一个页面。拆页的代价是多一次渲染、多一个返回路径、多一套埋点。',
  },
  {
    role: 'ai', side: 'pro', round: 2, claim: '但错误定位单页做不到',
    text: '同意置灰。但 18% 的重复获取验证码说明用户不知道「发没发出去」——这个信息在单页里没地方放。可以退一步：不拆页，但把「已发送至 138****6688」和倒计时做成独立信息块。',
  },
  {
    role: 'ai', judge: true,
    verdict: [
      { t: '是否拆成两步', win: 'con', why: '数据支持单页：62% 首屏完成率，拆页的确定成本大于不确定收益' },
      { t: '验证码框何时可点', win: 'tie', why: '双方都认可「手机号校验通过后置为可点」，直接进结论' },
      { t: '验证码是否发出如何让用户知道', win: 'pro', why: '18% 重复获取率是硬证据，正方这一条被采纳（不拆页也能实现）' },
    ],
  },
];

/* ② 专家团：各从本专业发言，主持人收敛 */
DB.threads.t1.panel = [
  { role: 'system', text: '已邀请 4 位专家 · 主持人只做收敛，不替你拍板' },
  {
    role: 'ai', who: '用户研究', tag: '研', color: '#3370ff',
    text: '8 人访谈里 5 人提到「不知道验证码发没发出去」，都以为要等短信震动。没人主动提过「页面太长」——用户对页数不敏感，对<b>没反馈</b>很敏感。',
    suggest: '把「已发送」做成文案 + 倒计时，而不是靠页面切换暗示',
  },
  {
    role: 'ai', who: '交互设计', tag: '设', color: '#6b6b6b',
    text: '单页可以做出「准分步」：手机号失焦校验 → 通过后验证码框点亮并自动聚焦。视觉上给一条进度线，用户感觉是分步，但只有一页。',
    suggest: '用置灰 + 自动聚焦代替拆页，按钮分三态（置灰/可点/加载）',
  },
  {
    role: 'ai', who: '研发', tag: '研', color: '#25a97a',
    text: '拆页不是前端一个人的事：要多一套页面状态、多一组埋点、返回时保留上一步输入。粗估多 2 人日，且灰度期间两套流程都得维护。',
    suggest: '本期不拆页，把预算放在错误提示与频控',
  },
  {
    role: 'ai', who: '安全合规', tag: '合', color: '#c47c07',
    text: '图形验证码不建议加：短信侧已有频控（10 次/日），加图形码的转化损失大于防刷收益。但「5 次错误锁定」目前没有解锁路径，这在合规上算缺陷。',
    suggest: '定义锁定态与解锁路径（等 15 分钟 / 联系客服）',
  },
  {
    role: 'ai', host: true,
    text: '收敛结果：<b>4 条建议可进结论</b>（置灰联动、已发送文案、按钮三态、锁定解锁路径），<b>1 条分歧</b>——研发主张先做频控、安全主张先做锁定，两者不冲突但排期互斥。需要你定先后。',
    actions: ['把 4 条建议收进结论', '就分歧再开一轮辩论'],
  },
];

/* 第二个对话：退款防重（辩论已完成，等 PM 拍板） */
DB.threads.t2 = {
  id: 't2', title: '退款按钮点两次就重复提交，怎么防？', needId: 'd2',
  updated: '昨天', group: '昨天', mode: 'debate', status: 'open', picked: [],
  question: '前端禁用按钮够不够，还是必须做后端幂等？',
  participants: [
    { who: '你', tag: 'PM', color: '#1a1a1a' },
    { who: '正方', tag: '后端幂等', color: '#25a97a' },
    { who: '反方', tag: '前端禁用', color: '#e05252' },
  ],
  drawer: {
    sources: [
      { t: '支付流程 PRD v4 · 3.2 二次确认', lv: 'L2' },
      { t: '客服工单 #8821 / #8904', lv: 'L3' },
    ],
    related: [{ t: '收集箱 · 退款按钮可重复提交' }],
    branches: [{ t: '方案一：幂等键 + 前端禁用', active: true }, { t: '方案二：仅前端禁用', active: false }],
  },
  messages: [
    { role: 'me', text: '客户投诉两次了：退款按钮点两下就提交两次，钱退了两笔。怎么防？' },
    { role: 'ai', text: '这属于「看起来小、赔起来贵」的问题。建议先看两件事：一是现在有没有请求指纹，二是重复提交是点了两次还是网络重试。' },
  ],
  debate: [
    { role: 'system', text: '辩论开始 · 议题：退款防重靠前端还是后端 · 已有 2 次客诉在身，偏保守' },
    {
      role: 'ai', side: 'pro', round: 1, claim: '必须后端幂等',
      text: '前端禁用只能挡「手快」，挡不住重放、超时重试、多端同时点。真正的防重只有一条：<b>请求带幂等键</b>（订单号 + 退款请求指纹），网关侧去重。这条不做，早晚还会再赔一次。',
    },
    {
      role: 'ai', side: 'con', round: 1, claim: '前端禁用 + 二次确认就够',
      text: '后端幂等要动支付网关，排期 2 周起，而且要和财务对账口径。当前场景是「用户手抖点了两下」，前端禁用 + 二次确认能覆盖 95% 的真实情况，先上这个止血。',
    },
    {
      role: 'ai', side: 'pro', round: 2, claim: '止血挡不住已发生的场景',
      text: '工单 #8904 是弱网下用户连点三次，其中一次是客户端自动重试——前端禁用对自动重试无效。而且赔出去的是真金白银，一次 3000+。',
    },
    {
      role: 'ai', side: 'con', round: 2, claim: '那就两条一起上，分先后',
      text: '我不反对做幂等，反对的是「先做幂等」。前端今天就能上，先把客诉压住；幂等排进下个迭代，网关改造要拉财务一起评审。',
    },
    {
      role: 'ai', judge: true,
      verdict: [
        { t: '是否做后端幂等', win: 'pro', why: '自动重试与多端并发是前端挡不住的，属阻断级缺陷' },
        { t: '是否同时做前端禁用 + 二次确认', win: 'tie', why: '成本 <0.5 人日，可当天止血，双方无异议' },
        { t: '先做哪个', win: 'con', why: '前端先上止血、幂等排进下个迭代，反方的排期主张更现实' },
      ],
    },
  ],
  panel: [
    { role: 'system', text: '可邀请专家补充：研发 / 财务 / 客服 / 安全' },
    { role: 'ai', who: '研发', tag: '研', color: '#25a97a', text: '网关目前没有幂等键字段，要么在支付单上加唯一索引，要么加一层去重表。前者快、后者灵活。', suggest: '先在支付单加「订单号 + 退款批次」唯一索引' },
    { role: 'ai', who: '客服', tag: '客', color: '#3370ff', text: '两次客诉都是用户看到「没反应」又点了一次。按钮点下去 1 秒内没有任何反馈，是根因之一。', suggest: '点击后立即置 loading 并给结果页' },
  ],
};

/* 第三个对话：会员权益页（已交付归档） */
DB.threads.t3 = {
  id: 't3', title: '会员权益页要不要加套餐对比？', needId: 'd3',
  updated: '2 天前', group: '更早', mode: 'solo', status: 'done', picked: [],
  question: '权益页信息密度太高，加对比表会更清楚还是更乱？',
  participants: [{ who: '你', tag: 'PM', color: '#1a1a1a' }, { who: '助手', tag: 'AI', color: '#6b6b6b' }],
  drawer: {
    sources: [{ t: '会员转化数据 · 近 90 天', lv: 'L2' }, { t: '竞品会员页截图 · 6 家', lv: 'L1' }],
    related: [{ t: '需求 d3 · 会员权益页' }],
    branches: [{ t: '方案一：三段式对比表', active: true }],
  },
  messages: [
    { role: 'me', text: '会员权益页现在一屏塞 12 条权益，用户看完不知道买哪个档。加套餐对比表会不会更乱？' },
    { role: 'ai', text: '不会更乱，前提是对比表只比 4 项。12 条权益全塞进表格必乱——先做取舍：把「所有档都有」的 8 条降级成一句话，只把 4 项差异做成表。' },
    { role: 'me', text: '那 4 项怎么选？' },
    { role: 'ai', text: '按你的数据：转化差异最大的是「每月券数、专属客服、免运费、生日礼」。这 4 项在两档之间都不同，其余 8 项完全一致。' },
  ],
};
DB.threadOrder = ['t1', 't2', 't3'];

/* 多模型对比：每个模型给出可逐条挑选的点（挑完合成自己的第三稿） */
DB.threads.t1.messages[1].models[0].points = [
  '第二屏加进度指示 + 保留返回，把流失压到 3% 以内',
  '拆分后自动聚焦验证码输入，少一次点击',
];
DB.threads.t1.messages[1].models[1].points = [
  '验证码框在手机号校验通过后才可点（双方共识）',
  '60 秒倒计时 + 「已发送至 138****6688」，治 18% 重复获取',
  '错误提示细分 4 类，留在单页里做',
];

/* 没有结论的对话（新建对话用） */
DB.threads.t0 = {
  id: 't0', title: '新对话', needId: null, updated: '刚刚', group: '今天', mode: 'solo', status: 'open',
  picked: [], fresh: true,
  participants: [{ who: '你', tag: 'PM', color: '#1a1a1a' }, { who: '助手', tag: 'AI', color: '#6b6b6b' }],
  drawer: { sources: [], related: [], branches: [] },
  messages: [],
};

/* 结论（Decision Card） */
DB.decision = {
  id: 'dc1', title: '登录改版 · 结论', version: 'v2', from: 't1', updated: '10 分钟前',
  decided: [
    { t: '保持单页表单，不拆两步', basis: '62% 用户首屏已填完手机号，拆分收益主要在错误定位而非认知负荷', from: '对话第 3 轮 · 漏斗数据' },
    { t: '验证码框在手机号校验通过后才可点击', basis: '当前无效短信占比 18%', from: '对话第 3 轮' },
    { t: '错误提示细分为 4 类文案', basis: '两个模型在此点上无分歧，且与访谈结论一致', from: '共识 · 用户访谈' },
    { t: '登录态保留 30 天', basis: '与现状一致，本期不改', from: '历史 PRD' },
    { t: '账密登录入口本期隐藏', basis: '使用占比 <2%，保留开发成本不划算', from: '漏斗数据' },
  ],
  rejected: [
    { t: '拆成两步 + 进度指示器', why: '会多一次页面跳转；第二屏流失率无法闭环验证，风险不可控' },
    { t: '增加图形验证码', why: '移动端转化损失大于防刷收益，且短信已有频控' },
  ],
  pending: [
    { t: '连续 5 次验证码错误后是否锁定账号', owner: '你', due: '评审前' },
    { t: '错误提示是否带客服入口', owner: '设计', due: '定稿前' },
  ],
  sources: ['登录页转化漏斗 · 近 30 天', '用户访谈 2026-09（8 人）', '支付流程 PRD · 3.2'],
};

/* 结论按「对话」挂载：哪个对话聊出来的，就归哪个对话 */
DB.decisions = { t1: DB.decision };

/* 由辩论 / 专家团现场生成结论（演示用固定内容，形状与 DC1 一致） */
DB.decisionTemplates = {
  t2: {
    id: 'dc2', title: '退款防重 · 结论', version: 'v1', from: 't2', updated: '刚刚',
    decided: [
      { t: '前端禁用 + 二次确认当期上线（止血）', basis: '成本 <0.5 人日，覆盖手抖连点；两次客诉均为无反馈后重复点击', from: '辩论 · 反方主张' },
      { t: '后端做幂等：订单号 + 退款批次唯一约束', basis: '自动重试与多端并发前端挡不住，属阻断级缺陷', from: '辩论 · 正方主张' },
      { t: '点击后 1 秒内必须有 loading 反馈', basis: '客服反馈：两次客诉都是「以为没反应」', from: '专家团 · 客服' },
    ],
    rejected: [
      { t: '仅靠前端禁用', why: '挡不住客户端自动重试（工单 #8904 已发生）' },
    ],
    pending: [
      { t: '幂等键放在支付单唯一索引还是独立去重表', owner: '研发', due: '下周评审' },
    ],
    sources: ['支付流程 PRD v4 · 3.2', '客服工单 #8821 / #8904'],
  },
};

/* 需求（做出来） */
DB.deliverables = [
  {
    id: 'd1', name: '登录改版', stage: 1, owner: '小江', updated: '刚刚', biz: 'app',
    decision: 'dc1', chat: 't1', protoPages: 3, gapCount: 3, refs: ['d0'],
  },
  {
    id: 'd2', name: '支付流程 · 退款防重', stage: 1, owner: '小江', updated: '昨天', biz: 'app',
    decision: null, chat: 't2', protoPages: 0, gapCount: 0,
  },
  {
    id: 'd3', name: '会员权益页', stage: 4, owner: '小江', updated: '2 天前', biz: 'zz',
    decision: null, chat: 't3', protoPages: 4, gapCount: 0,
    archived: true,
    archive: {
      ver: '交付包 v2', at: '2026-09-18', doc: '6 章 · 21 条', pages: 4, reviewers: 5,
      decided: [
        { t: '对比表只比 4 项差异权益', why: '12 条全塞进表格必乱，其余 8 条用一句「各档均含」带过' },
        { t: '默认选中当前已购档', why: '避免老用户误点升级，客诉成本高于转化收益' },
      ],
      timeline: [
        { v: 'v1.0', at: '2026-06-02', note: '权益页首发：12 条平铺' },
        { v: 'v2.0', at: '2026-09-18', note: '加 4 项差异对比表，其余收敛成一句' },
      ],
    },
  },
  {
    id: 'd0', name: '登录改版 v1（2025）', stage: 4, owner: '小江', updated: '2025-09-18', biz: 'app',
    decision: null, chat: null, protoPages: 3, gapCount: 0,
    archived: true,
    archive: {
      ver: '交付包 v1.2', at: '2025-09-18', doc: '5 章 · 18 条', pages: 3, reviewers: 4,
      decided: [
        { t: '账密登录保留为备选入口', why: '老用户占比 12%，直接下线投诉风险高' },
        { t: '验证码有效期 60s，同号日限 10 次', why: '短信成本与撞库风险的平衡点' },
        { t: '登录态保留 30 天', why: '与客户端 session 策略对齐' },
      ],
      timeline: [
        { v: 'v1.0', at: '2025-06-12', note: '首发：单页登录 + 短信验证码' },
        { v: 'v1.1', at: '2025-07-30', note: '加 60s 倒计时与重发' },
        { v: 'v1.2', at: '2025-09-18', note: '错误提示分 2 类（格式 / 过期）' },
      ],
    },
  },
];

/* 原型元素 → 结论条目 / 文档条款 映射（原型是源头） */
DB.proto = {
  pages: ['登录页', '验证码页', '首页'],
  elements: [
    { id: 'el-h1', name: '标题「登录」', doc: null, note: '文档未描述该文案' },
    { id: 'el-phone', name: '手机号输入框', doc: '3.1', decide: 1 },
    { id: 'el-code', name: '验证码输入 + 获取', doc: '3.2', decide: 1 },
    { id: 'el-ttl', name: '「有效期 60s」提示', doc: null, note: '文档未描述该提示' },
    { id: 'el-btn', name: '登录按钮', doc: '3.4', decide: 1 },
    { id: 'el-tip', name: '错误提示（4 类）', doc: '3.3', decide: 2 },
    { id: 'el-agree', name: '协议文案', doc: null, note: '文档未描述协议入口' },
  ],
};

/* 变更项（改原型时累积） */
DB.changeSeed = [
  { id: 'c4', t: '主色由蓝改为青绿', kind: '视觉', scope: '登录页 · 按钮', time: '8 分钟前', by: '你' },
  { id: 'c3', t: '错误提示文案由 1 类拆为 4 类', kind: '交互', scope: '登录页 · 错误态', time: '1 小时前', by: '你' },
  { id: 'c2', t: '验证码增加 60s 倒计时', kind: '功能', scope: '登录页 · 验证码', time: '2 小时前', by: '你' },
  { id: 'c1', t: '生成第一版原型（探索稿）', kind: '生成', scope: '全局 · 3 屏 + 2 图', time: '昨天', by: '系统' },
];

/* 需求文档（由原型 + 结论 + 变更项生成） */
DB.doc = {
  meta: { version: 'v1', fromProto: '原型 v3（定稿）', fromDecision: 'v2', changes: 4 },
  clauses: [
    {
      no: '1', title: '背景与目标',
      src: ['结论 · 定了什么 #1', '对话第 3 轮'],
      body: [
        { type: 'p', text: '当前登录页为单页表单（手机号 + 验证码并列），存在两个问题：一是验证码输入框在手机号未填完时即可点击，导致无效短信占比 18%；二是错误提示统一为"登录失败"，无法定位原因。' },
        { type: 'p', text: '本次改版目标：把无效短信占比降到 5% 以下，错误提示可区分 4 类原因，登录成功率提升 3 个百分点。' },
      ],
    },
    {
      no: '2', title: '用户场景',
      src: ['原型 · 登录页 / 验证码页', '结论 #1'],
      body: [
        { type: 'p', text: 'S1 新用户首次登录：输入手机号 → 获取验证码 → 输入 6 位数字 → 进入首页。' },
        { type: 'p', text: 'S2 老用户快速登录：手机号自动填充 → 只输入验证码。' },
      ],
    },
    {
      no: '3', title: '功能规则',
      src: ['原型 · 元素映射', '结论 #2 #3'],
      gap: true,
      body: [
        { type: 'li', id: '3.1', text: '手机号：必填，11 位数字，仅支持中国大陆号段（1[3-9]开头）。校验时机为失焦，不实时校验。', src: '原型 · 手机号输入框' },
        { type: 'li', id: '3.2', text: '验证码：6 位数字，有效期 60 秒，60 秒内不可重复获取；同一手机号每日最多 10 次。', src: '原型 · 验证码 + 变更 c2' },
        { type: 'li', id: '3.3', text: '错误提示：区分「手机号格式错误」「验证码已过期」「验证码错误」「请求过于频繁」四类文案，展示在输入框下方。', src: '原型 · 错误提示 + 变更 c3' },
        { type: 'li', id: '3.4', text: '登录按钮：仅在两个字段均通过前端校验后置为可点击。', src: '原型 · 登录按钮' },
        { type: 'li', id: '3.5', text: '（缺口）原型里有「有效期 60s」提示，文档未描述其展示规则与刷新逻辑。', gap: true, src: '原型 · 60s 提示' },
      ],
    },
    {
      no: '4', title: '状态与边界',
      src: ['原型 · 四态', '结论 · 还没定 #1'],
      gap: true,
      body: [
        { type: 'li', id: '4.1', text: '待输入：两个字段均为空，登录按钮置灰。' },
        { type: 'li', id: '4.2', text: '校验中：请求已发出，按钮显示 loading，页面不可重复提交。' },
        { type: 'li', id: '4.3', text: '已登录：跳转首页，保留登录态 30 天。' },
        { type: 'li', id: '4.4', text: '（缺口）账号锁定：结论标为「还没定」，需评审前补齐。', gap: true, src: '结论 · 还没定 #1' },
      ],
    },
    {
      no: '5', title: '埋点',
      src: ['原型 · 交互节点'],
      body: [
        { type: 'li', id: '5.1', text: 'login_view：进入登录页，携带来源渠道。' },
        { type: 'li', id: '5.2', text: 'code_send：点击获取验证码，携带是否首次。' },
        { type: 'li', id: '5.3', text: 'login_submit：点击登录，携带成功/失败原因码。' },
      ],
    },
    {
      no: '6', title: '本期不做',
      src: ['结论 · 否了什么'],
      body: [
        { type: 'li', id: '6.1', text: '不做两步拆分（多一次跳转，第二屏流失率无法闭环验证）。' },
        { type: 'li', id: '6.2', text: '不做图形验证码（转化损失大于防刷收益）。' },
      ],
    },
  ],
  gaps: [
    { t: '「有效期 60s」提示的展示规则未描述', from: '原型 · 验证码框' },
    { t: '账号锁定流程未定义', from: '结论 · 还没定 #1' },
  ],
};

/* 图 */
DB.diagrams = {
  flow: {
    type: '流程图',
    nodes: [
      { id: 'n1', x: 40, y: 20, w: 76, h: 34, label: '开始', kind: 'start' },
      { id: 'n2', x: 40, y: 92, w: 118, h: 38, label: '输入手机号' },
      { id: 'n3', x: 40, y: 168, w: 118, h: 44, label: '校验格式', kind: 'decide' },
      { id: 'n4', x: 222, y: 168, w: 118, h: 38, label: '获取验证码' },
      { id: 'n5', x: 222, y: 244, w: 118, h: 38, label: '输入验证码' },
      { id: 'n6', x: 222, y: 320, w: 118, h: 44, label: '校验验证码', kind: 'decide' },
      { id: 'n7', x: 222, y: 404, w: 118, h: 34, label: '登录成功', kind: 'end' },
      { id: 'n8', x: 60, y: 326, w: 108, h: 34, label: '登录失败', bad: true },
      { id: 'n9', x: 392, y: 92, w: 118, h: 34, label: '风控拦截', bad: true, unattached: true },
    ],
    edges: [
      { f: 'n1', t: 'n2' }, { f: 'n2', t: 'n3' },
      { f: 'n3', t: 'n4', label: '格式正确' },
      { f: 'n3', t: 'n2', label: '格式错误', curve: true },
      { f: 'n4', t: 'n5' }, { f: 'n5', t: 'n6' },
      { f: 'n6', t: 'n7', label: '通过' },
      { f: 'n6', t: 'n8', label: '不通过' },
      { f: 'n8', t: 'n5', label: '重试（无上限）', bad: true, curve: true },
    ],
    issues: [
      { id: 'i1', node: 'n9', level: 'red', text: '「风控拦截」无人可达——没有任何连线指向它，这个状态永远不会发生' },
      { id: 'i2', node: 'n8', level: 'red', text: '「登录失败 → 重试」是环且无退出条件，缺少最大重试次数与锁定分支' },
      { id: 'i3', node: 'n4', level: 'amber', text: '「获取验证码」缺少异常分支（短信服务超时/额度用尽）' },
    ],
  },
  state: {
    type: '状态机',
    nodes: [
      { id: 's1', x: 40, y: 30, w: 108, h: 40, label: '待输入', kind: 'state' },
      { id: 's2', x: 200, y: 30, w: 108, h: 40, label: '校验中', kind: 'state' },
      { id: 's3', x: 360, y: 30, w: 108, h: 40, label: '已登录', kind: 'state' },
      { id: 's4', x: 200, y: 130, w: 108, h: 40, label: '已锁定', kind: 'state', bad: true },
    ],
    edges: [
      { f: 's1', t: 's2', label: '点登录' },
      { f: 's2', t: 's3', label: '通过' },
      { f: 's2', t: 's1', label: '失败', curve: true },
      { f: 's2', t: 's4', label: '5 次错误', bad: true },
    ],
    issues: [
      { id: 'j1', node: 's4', level: 'amber', text: '「已锁定」没有任何出边——用户将永久无法登录，缺少解锁路径' },
    ],
  },
  mind: {
    type: '思维导图',
    root: '登录改版',
    branches: [
      { t: '目标', kids: ['无效短信 <5%', '成功率 +3pt'] },
      { t: '场景', kids: ['新用户首登', '老用户快登'] },
      { t: '功能', kids: ['手机号校验', '验证码 60s', '错误分类'] },
      { t: '边界', kids: ['防重提交', '账号锁定'] },
    ],
    issues: [],
  },
};

/* 可用性测试（Quant-UX 式：原型发出去就能回收行为数据） */
DB.usertest = {
  task: '用手机号完成一次登录',
  users: 10, done: 8, avgTime: '34s',
  ab: {
    a: { name: '主稿 · 蓝色按钮', rate: 80 },
    b: { name: '分支 B · 青绿按钮', rate: 85 },
  },
  heats: [
    { x: 60, y: 76, r: 44, o: .5 },   // 登录按钮
    { x: 34, y: 50, r: 26, o: .3 },   // 验证码框
    { x: 74, y: 57, r: 18, o: .22 },  // 60s 提示
    { x: 22, y: 30, r: 14, o: .14 },  // 标题
  ],
  stuck: [
    { lv: 'red', t: '62% 的用户在「获取验证码」前停顿超过 5 秒——不知道验证码到底发没发出去', fix: '增加「已发送至 138****6688」成功提示' },
    { lv: 'amber', t: '2 人试图点击「60s」倒计时，以为点了就能重发', fix: '倒计时期间可点，点击提示「还剩 42 秒」' },
  ],
};

/* 交付包 */
DB.pkg = {
  items: [
    { t: '需求文档 (PRD)', d: '由原型 + 结论 + 变更项生成', need: 'doc' },
    { t: '原型 DSL (JSON)', d: '结构化图层，研发可直接消费', need: 'proto' },
    { t: '页面流 + 状态机', d: '与原型同源，改图即改原型', need: 'proto' },
    { t: '状态清单 + 变更说明', d: '4 个状态 + 5 项变更', need: 'proto' },
    { t: '埋点需求表', d: '标在 UI 定稿上的 4 个事件', need: 'tracking' },
  ],
  issues: [
    { lv: 'red', t: '文档 3.5 缺口：「有效期 60s」提示未描述' },
    { lv: 'amber', t: '状态清单缺「账号锁定」，结论标为待决策' },
  ],
};

/* 资料库 */
/* ===== 知识库：一个业务线 = 一个库 =====
   以前按「来源」分组（飞书 / 上传 / 网页），那是存储视角——找东西时没人记得住
   自己想要的资料当初是从哪进来的。现在按业务线建库，库内再按「资料类型」筛，
   来源降级成条目上的一个小标签。 */
DB.library = {
  biz: [
    { k: 'jy', t: '集约化', owner: '周敏', desc: '集中运营、柜面整合与分支作业标准' },
    { k: 'zz', t: '增值产品', owner: '小江', desc: '会员权益、行情与工具类付费产品' },
    { k: 'fw', t: '服务体系', owner: '李倩', desc: '适当性、客服与投诉处理标准' },
    { k: 'yx', t: '营销获客', owner: '王韬', desc: '开户活动、渠道投放与拉新转化' },
    { k: 'jr', t: '金融产品', owner: '陈立', desc: '理财、收益凭证与产品货架' },
    { k: 'jj', t: '基金投顾', owner: '赵一鸣', desc: '组合策略、调仓披露与持有体验' },
    { k: 'tg', t: '投顾管理', owner: '孙倩', desc: '投顾展业、考核与服务半径' },
    { k: 'app', t: '华彩人生APP', owner: '小江', desc: '主 App 功能、交易与首页体验' },
    { k: 'yg', t: '员工端', owner: '刘洋', desc: '员工工作台与展业工具' },
    { k: 'pt', t: '平台', owner: '张研', desc: '账户权限、消息、埋点与外部接口' },
  ],
  /* 公共库：不属于某条业务线，但每条业务线都要用 */
  common: [
    { k: 'design', t: '设计系统' },
    { k: 'need', t: '历史需求' },
  ],
  types: [
    { k: 'clause', t: '业务条款' },
    { k: 'metric', t: '指标口径' },
    { k: 'comp', t: '竞品事实' },
    { k: 'user', t: '用户证据' },
    { k: 'decision', t: '历史决策' },
  ],
  conn: { name: '飞书（私有化）', ok: true, last: '3 分钟前', interval: '3 min' },
  items: [
    /* 华彩人生APP */
    {
      id: 'l1', biz: 'app', type: 'clause', title: '支付流程 PRD v4', src: '飞书', time: '2 小时前', lv: 'L2',
      snip: '…退款需二次确认，<mark>金额 >500</mark> 走人工审核；同一订单 24 小时内重复退款请求应被拦截…',
      refs: 3, stale: true, staleNote: '源已更新，依赖它的 2 条结论可能失效',
    },
    {
      id: 'l2', biz: 'app', type: 'metric', title: '登录页转化漏斗 · 近 30 天', src: '飞书', time: '昨天', lv: 'L2',
      snip: '…首屏手机号填写完成率 62%，验证码平均填写时长 18s，<mark>重复获取率 18%</mark>…',
      refs: 5,
    },
    {
      id: 'l3', biz: 'app', type: 'user', title: '用户访谈记录 2026-09（8 人）', src: '上传', time: '3 天前', lv: 'L3',
      snip: '…受访者 5/8 提到「不知道验证码发没发出去」，<mark>对 60 秒倒计时无感知</mark>…',
      refs: 2,
    },
    /* 平台 */
    {
      id: 'l4', biz: 'pt', type: 'clause', title: '短信服务商接口文档', src: '网页', time: '上周', lv: 'L1',
      snip: '…单号码频控 10 次/日，超限返回 <mark>429 + retry_after</mark>，失败不自动重试…',
      refs: 1,
    },
    {
      id: 'l5', biz: 'pt', type: 'clause', title: '统一消息中心接入规范 v2', src: '飞书', time: '5 天前', lv: 'L2',
      snip: '…站内信 / 推送 / 短信三通道统一走消息中心，<mark>业务侧不再直连短信通道</mark>…',
      refs: 4,
    },
    {
      id: 'l6', biz: 'pt', type: 'metric', title: '埋点字典 v2 · 登录/支付', src: '飞书', time: '1 周前', lv: 'L2',
      snip: '…<mark>code_send 计入「点击获取」而非「发送成功」</mark>，与数据组漏斗口径一致…',
      refs: 6,
    },
    {
      id: 'l7', biz: 'pt', type: 'clause', title: '账户权限模型 · 角色矩阵', src: '飞书', time: '2 周前', lv: 'L3',
      snip: '…客户经理仅可见名下客户，<mark>跨分支查询需审批流</mark>，权限变更 T+1 生效…',
      refs: 2,
    },
    /* 增值产品 */
    {
      id: 'l8', biz: 'zz', type: 'clause', title: '会员权益体系 PRD v2', src: '飞书', time: '4 天前', lv: 'L2',
      snip: '…权益差异只列 4 项，其余档位统一一句「<mark>各档均含</mark>」，避免表格过长…',
      refs: 7,
    },
    {
      id: 'l9', biz: 'zz', type: 'metric', title: 'Level-2 行情付费转化 · 近 90 天', src: '飞书', time: '昨天', lv: 'L2',
      snip: '…试用 7 天转付费 <mark>11.4%</mark>，其中行情活跃用户的转化是静默用户的 3.2 倍…',
      refs: 3,
    },
    {
      id: 'l10', biz: 'zz', type: 'comp', title: '同类券商增值包定价对比', src: '网页', time: '2 周前', lv: 'L1',
      snip: '…三家主流券商 Level-2 年费区间 <mark>180–360 元</mark>，两家把 L2 打包进会员…',
      refs: 2,
    },
    /* 服务体系 */
    {
      id: 'l11', biz: 'fw', type: 'clause', title: '适当性管理双录流程规范', src: '飞书', time: '3 周前', lv: 'L3',
      snip: '…风险等级不匹配时必须<mark>双录留痕并二次确认</mark>，缺一不可开户…',
      refs: 5,
    },
    {
      id: 'l12', biz: 'fw', type: 'metric', title: '客服工单一次解决率口径', src: '飞书', time: '6 天前', lv: 'L2',
      snip: '…<mark>24 小时内无二次来电</mark>才算一次解决，转接不计入分子…',
      refs: 2, stale: true, staleNote: '口径随工单系统升级调整，旧结论需复核',
    },
    {
      id: 'l13', biz: 'fw', type: 'user', title: '客户投诉高频问题 Top20 · Q3', src: '飞书', time: '1 周前', lv: 'L2',
      snip: '…前三类占 61%：<mark>费用不清、验证码收不到、适当性重复填写</mark>…',
      refs: 4,
    },
    /* 营销获客 */
    {
      id: 'l14', biz: 'yx', type: 'clause', title: '开户活动奖励发放规则 v5', src: '飞书', time: '8 天前', lv: 'L2',
      snip: '…奖励以<mark>首次入金满 1000 元</mark>为触发点，同一身份证去重…',
      refs: 6,
    },
    {
      id: 'l15', biz: 'yx', type: 'metric', title: '渠道投放 CPA 与开户转化 · 近 30 天', src: '飞书', time: '3 天前', lv: 'L2',
      snip: '…信息流 CPA <mark>168 元</mark>，开户转化 6.2%；应用商店 CPA 92 元但次月留存低 11pt…',
      refs: 3,
    },
    {
      id: 'l16', biz: 'yx', type: 'comp', title: '竞品新客礼包对比', src: '上传', time: '1 周前', lv: 'L1',
      snip: '…两家竞品把礼包拆成<mark>开户 / 首交 / 入金三段</mark>，可提升二次激活…',
      refs: 1,
    },
    /* 金融产品 */
    {
      id: 'l17', biz: 'jr', type: 'clause', title: '收益凭证销售适当性要求', src: '飞书', time: '1 个月前', lv: 'L3',
      snip: '…R3 及以上客户方可购买，<mark>单客户单产品上限 500 万</mark>…',
      refs: 4,
    },
    {
      id: 'l18', biz: 'jr', type: 'metric', title: '产品货架在售结构 · 周报', src: '飞书', time: '昨天', lv: 'L2',
      snip: '…在售 <mark>186 只</mark>，固收类占 54%，近 30 天新上 12 只…',
      refs: 2,
    },
    {
      id: 'l19', biz: 'jr', type: 'comp', title: '理财替代类产品货架对比', src: '上传', time: '2 周前', lv: 'L1',
      snip: '…竞品把「<mark>业绩比较基准</mark>」放在卡片首行，我们放在二级页…',
      refs: 1,
    },
    /* 基金投顾 */
    {
      id: 'l20', biz: 'jj', type: 'clause', title: '基金投顾组合调仓披露规则', src: '飞书', time: '3 周前', lv: 'L3',
      snip: '…调仓需 <mark>T+1 前完成披露</mark>，单次换手超 20% 需附策略说明…',
      refs: 3,
    },
    {
      id: 'l21', biz: 'jj', type: 'metric', title: '组合持有留存与加购率', src: '飞书', time: '4 天前', lv: 'L2',
      snip: '…持有 90 天留存 <mark>68%</mark>，加购集中在调仓后 3 天内…',
      refs: 2,
    },
    {
      id: 'l22', biz: 'jj', type: 'user', title: '投顾服务满意度访谈（2026-07，10 人）', src: '上传', time: '1 个月前', lv: 'L3',
      snip: '…7/10 客户<mark>说不清自己买的是什么组合</mark>，只看收益数字…',
      refs: 3,
    },
    /* 投顾管理 */
    {
      id: 'l23', biz: 'tg', type: 'clause', title: '投顾人员展业行为管理办法', src: '飞书', time: '2 个月前', lv: 'L3',
      snip: '…禁止承诺收益，<mark>服务记录须留痕可回溯 5 年</mark>…',
      refs: 2,
    },
    {
      id: 'l24', biz: 'tg', type: 'metric', title: '投顾人均服务客户数 · 月度', src: '飞书', time: '5 天前', lv: 'L2',
      snip: '…人均在服 <mark>340 户</mark>，超过 400 户后响应时长明显上升…',
      refs: 1,
    },
    {
      id: 'l25', biz: 'tg', type: 'user', title: '投顾展业工具使用反馈', src: '上传', time: '3 周前', lv: 'L2',
      snip: '…9 位投顾提到<mark>客户画像要切三个系统查</mark>，实际只用微信备注…',
      refs: 1,
    },
    /* 员工端 */
    {
      id: 'l26', biz: 'yg', type: 'clause', title: '员工工作台改版 PRD v1', src: '飞书', time: '6 天前', lv: 'L2',
      snip: '…首页收敛为「<mark>今日待办 + 我的客户 + 快捷展业</mark>」三块…',
      refs: 5,
    },
    {
      id: 'l27', biz: 'yg', type: 'metric', title: '展业工具日活与任务完成率', src: '飞书', time: '昨天', lv: 'L2',
      snip: '…日活 <mark>2,140</mark>，任务当日完成率 47%，周五最低…',
      refs: 2,
    },
    {
      id: 'l28', biz: 'yg', type: 'user', title: '一线员工访谈 · 展业路径断点', src: '上传', time: '2 周前', lv: 'L3',
      snip: '…6/9 人<mark>在客户详情与产品页之间反复跳转</mark>，平均 4.2 次…',
      refs: 3,
    },
    /* 集约化 */
    {
      id: 'l29', biz: 'jy', type: 'clause', title: '集中运营平台 · 批量开户作业规范 v3', src: '飞书', time: '9 天前', lv: 'L2',
      snip: '…批量开户须<mark>双人复核</mark>，异常件 2 小时内回退分支…',
      refs: 4,
    },
    {
      id: 'l30', biz: 'jy', type: 'metric', title: '柜面高频流程整合率 · 月度', src: '飞书', time: '3 天前', lv: 'L2',
      snip: '…高频 12 个流程已整合 <mark>7 个</mark>，单笔平均耗时从 8.4 分钟降至 5.1 分钟…',
      refs: 1,
    },
    {
      id: 'l31', biz: 'jy', type: 'user', title: '分支机构集约化改造调研（12 家）', src: '上传', time: '1 个月前', lv: 'L3',
      snip: '…9/12 家反映<mark>系统切换期双录两次</mark>，是抵触主因…',
      refs: 2,
    },
  ],
};

/* 设置 */
DB.settings = {
  models: { providers: ['OpenAI 兼容 · 云端', '私有模型 · 内网'] },
  compliance: { l3: '私有模型', redwords: 42, audits: 18 },
};

/* 搜索索引不写死：global.js 的 liveSearchIndex() 按现有数据实时生成，
   新建的需求 / 对话 / 结论马上就能搜到 */

/* ===== 影响面检查：聊需求时自动检索历史需求 / 线上条款，找冲突 ===== */
DB.threads.t1.impact = {
  at: '刚刚',
  scope: '归档需求 2 条 · 交付包条款 21 条 · 接口文档 1 份 · 埋点字典 1 份',
  items: [
    {
      lv: 'red', kind: '冲突',
      t: '验证码置灰会打断现有漏斗口径',
      who: '登录改版 v1（2025）· 条款 3.5 / 埋点 code_send',
      whoGo: '#/make/d0?tab=decision',
      why: '线上 code_send 在「手机号未通过校验」时也会触发；新方案要求校验通过才可点，这个埋点会少约 18% 的触发量，数据组会认定指标断裂。',
      fix: '要么保留旧埋点（虚拟触发一次），要么评审前跟数据对齐口径；二选一，别留到上线后。',
    },
    {
      lv: 'amber', kind: '影响',
      t: '「已发送至 138****6688」需要后端补字段',
      who: '短信服务商接口文档 · L1 级',
      whoGo: '#/library',
      why: '当前发码接口只返回 429 + retry_after，没有脱敏手机号回执，前端拿不到可展示的号码。',
      fix: '让后端在发码接口回传 masked_phone；或把文案退成「已发送至你填写的手机号」。',
    },
    {
      lv: 'green', kind: '可复用',
      t: '登录态 30 天、错误提示分类可直接沿用',
      who: '登录改版 v1（2025）· 条款 3.3 / 3.4',
      whoGo: '#/make/d0?tab=decision',
      why: '这两条本期不变；v1.2 已把错误提示分成「格式 / 过期」两类，本次只需扩到 4 类。',
      fix: '直接沿用，原型里按 4 类文案扩展，不用重新定规则。',
    },
  ],
};

DB.threads.t2.impact = {
  at: '昨天',
  scope: '归档需求 2 条 · 支付流程 PRD v4 · 客服工单 2 条',
  items: [
    {
      lv: 'red', kind: '冲突',
      t: '加幂等键会改退款单号规则，跟财务对账口径冲突',
      who: '支付流程 PRD v4 · 3.2 二次确认',
      whoGo: '#/library',
      why: '财务按「退款单号」对账，幂等键如果参与单号生成，历史对账表就接不上；客服查单也会对不上。',
      fix: '幂等键只做去重、不进单号；单号仍按原规则生成，重复请求返回同一单号。',
    },
    {
      lv: 'amber', kind: '影响',
      t: '客服话术与工单分类要同步改',
      who: '客服工单 #8821 / #8904',
      whoGo: '#/inbox',
      why: '两条客诉都归在「退款异常」下，如果新增「重复提交已拦截」的提示，客服的归类口径要跟着改。',
      fix: '上线前给客服一份「新提示对照表」，避免用户来问时答不上。',
    },
    {
      lv: 'green', kind: '可复用',
      t: '二次确认弹窗可直接复用',
      who: '支付流程 PRD v4 · 3.2',
      whoGo: '#/library',
      why: '弹窗文案与交互在 v4 已定稿并被评审通过，本次不需要重新设计。',
      fix: '沿用即可，只在按钮态上加 loading。',
    },
  ],
};

/* ===== 设计系统：原型生成时参考的风格与资源 ===== */
DB.designSystem = {
  name: '华彩会员 v3 · 设计系统',
  from: '蓝湖 · 设计规范库',
  ver: 'v3.2',
  updated: '2026-09-12',
  owner: '设计中心 · 杨烨宇',
  sync: '2 小时前',
  colors: [
    { n: '品牌主色', v: '#5b5bea' },
    { n: '成功', v: '#25a97a' },
    { n: '警示', v: '#b8801c' },
    { n: '危险', v: '#e05252' },
  ],
  fonts: [
    { n: '标题 H1', v: '20 / 600' },
    { n: '标题 H2', v: '16 / 600' },
    { n: '正文', v: '13 / 400' },
    { n: '辅助', v: '11 / 400' },
  ],
  tokens: [
    { k: '圆角', v: '9px（按钮 / 输入框统一）' },
    { k: '间距', v: '8pt 栅格' },
    { k: '阴影', v: '0 1px 2px rgba(20,26,32,.05)' },
  ],
  comps: ['按钮（默认/悬停/按下/禁用）', '输入框（含错误态）', '验证码倒计时', '卡片', '弹层', 'Toast', '标签'],
  rules: [
    '一屏只允许一个主按钮，其余一律描边',
    '主色只用于主操作与选中态，不做装饰',
    '错误提示用「危险色 + 具体原因」，禁止只说「操作失败」',
  ],
  usage: { needs: 3, protos: 5 },
};

/* ===== UI 定稿（蓝湖链接）：需求里的第二份设计稿 ===== */
DB.deliverables[0].ui = {
  link: 'https://lanhuapp.com/link/#/invite?sid=lx0b8lXU',
  sid: 'lx0b8lXU',
  project: '#40164_华彩会员V3.0功能建设-新增线下会议权益_杨烨宇',
  owner: '杨烨宇',
  team: '🏆华西证券开发设计的团队',
  from: '20261029',
  to: '20261112',
  ver: 'UI 定稿 v1',
  at: '2026-10-30',
  shots: 3,
  note: '这是团队邀请链接；正式交付建议换成本项目画板的直链，避免过期后打不开。',
};

/* 埋点：必须标在真实 UI 稿上 */
DB.deliverables[0].tracking = {
  ready: false,
  ver: null,
  points: [
    {
      no: 1, x: 50, y: 80, el: '登录按钮', ev: 'login_click',
      trig: '点击登录且前端校验通过', params: 'source, phone_md5', owner: '前端',
      status: '新增', why: '本次把按钮拆了三态，需要区分「置灰点击」和「真实提交」',
    },
    {
      no: 2, x: 50, y: 17, el: '手机号输入框', ev: 'phone_blur',
      trig: '手机号失焦且格式合法', params: 'valid(0/1)', owner: '前端',
      status: '新增', why: '要验证「首屏 62% 填完」这个结论是否还成立',
    },
    {
      no: 3, x: 80, y: 30, el: '获取验证码', ev: 'code_send',
      trig: '点击获取验证码（含 60s 内重复点击）', params: 'retry_cnt, channel', owner: '前端',
      status: '已有·需改', why: '原埋点不区分重复点击，重复获取率 18% 算不出来',
    },
    {
      no: 4, x: 50, y: 38, el: '错误提示', ev: 'login_error',
      trig: '登录失败并展示提示', params: 'error_type(4 类)', owner: '前端',
      status: '新增', why: '错误提示从 1 类拆成 4 类，需要按类看分布',
    },
  ],
};

/* ===== 需求工作区：一条需求一条会话 =====
   改需求、生成原型、改原型、出文档，都在同一条消息流里。
   结论不是页签，是 AI 在消息里提议的一张增量卡（点 ✓ 才进结论）。 */
DB.needChat = {
  d1: {
    ver: 2, docReady: false, openDelta: false,
    msgs: [
      { role: 'sys', text: '2026-10-30 · 从对话「登录该不该拆成两步」转成需求' },
      {
        role: 'me', at: '10:34',
        text: '登录改版：验证码经常收不到，无效短信占 18%。想先把错误提示说清楚，再决定要不要拆成两步。',
      },
      {
        role: 'ai',
        text: '先把三件事定下来，剩下我来推：<br>1. <b>不改会怎样</b>——用户收不到码只能重复点，无效短信继续涨，客服工单每周 6 条；<br>2. <b>这期做到什么程度</b>——降到 5% 以内，还是先止住投诉；<br>3. <b>「收不到」是没发出去，还是发出去没收到</b>——这两件事要分开处理。',
      },
      {
        kind: 'delta', accepted: true, v: 2,
        decided: [
          { t: '保持单页表单，不拆两步', basis: '62% 用户首屏已填完手机号' },
          { t: '验证码框在手机号校验通过后才可点击', basis: '无效短信占比 18%' },
          { t: '错误提示细分为 4 类文案', basis: '与访谈结论一致' },
        ],
        pending: [{ t: '连续 5 次验证码错误是否锁定账号' }],
      },
      { role: 'me', at: '10:42', text: '生成原型' },
      {
        kind: 'proto', ver: 1, at: '10:42',
        changes: ['首版 · 3 屏：登录页 / 验证码页 / 登录后首页', '按 L2 高保真，套设计系统'],
        gaps: 3,
      },
      {
        kind: 'ai',
        text: '这版<br>① 验证码还是 6 位，和你的说法对不上——是我按现状画的，要改成 4 位吗？<br>② 错误提示还没分类，等你把 4 类文案给我。<br>直接说怎么改，我改完给你看 diff。',
      },
      {
        role: 'me', at: '10:51',
        text: '验证码改成 4 位，错误提示拆 4 类，另外按钮要有 loading 态',
      },
      {
        kind: 'proto', ver: 2, at: '10:51',
        changes: [
          '验证码输入框：6 位 → 4 位，提示文案同步改',
          '错误提示：1 类 → 4 类（过期 / 错误 / 频控 / 网络）',
          '登录按钮：加 loading 态，防重复提交',
        ],
        gaps: 1,
      },
      {
        kind: 'ai',
        text: '改完了，剩 1 处还要你定：<b>账号锁定</b>没定，原型里只能标「待决策」。<br>要先出文档，还是先把这条定下来？',
      },
    ],
  },
};

/* 新建需求时的空会话 */
DB.needChatEmpty = {
  ver: 0, docReady: false, openDelta: false,
  msgs: [
    {
      role: 'ai',
      text: '这条需求刚建，还没聊过。<br>直接说你想解决什么问题——改需求、出原型、改原型、出文档，都在这一个框里，不用换页面。',
      empty: true,
    },
  ],
};
