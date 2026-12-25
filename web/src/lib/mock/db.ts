import { emptyNeedState } from "./stage"
import type { MockDb, NeedPipelineState } from "./types"
import { STAGES } from "./types"

const withState = (
  patch: Partial<NeedPipelineState> = {}
): NeedPipelineState => ({
  ...emptyNeedState(),
  ...patch,
})

/**
 * Wave U demo store — trimmed from docs/prototype-workbuddy/js/data.js.
 * Each need keeps an independent pipeline state in `needStates`.
 */
export const createMockDb = (): MockDb => ({
  me: { name: "小江", role: "效率型 PM · 背 2 条产品线" },
  stages: STAGES,

  needStates: {
    d1: withState({ protoReady: true }),
    d2: withState(),
    d3: withState({
      protoReady: true,
      protoFinal: true,
      docReady: true,
      pkgReady: true,
    }),
    d0: withState({
      protoReady: true,
      protoFinal: true,
      docReady: true,
      pkgReady: true,
    }),
  },

  today: {
    stats: { pending: 3, drafts: 2 },
    continueList: [
      {
        id: "d1",
        name: "登录改版",
        stage: 1,
        next: "下一步：生成原型",
        time: "刚刚",
        dot: "brand",
      },
      {
        id: "d2",
        name: "支付流程 · 退款防重",
        stage: 0,
        next: "下一步：形成结论",
        time: "昨天",
        dot: "amber",
      },
      {
        id: "d3",
        name: "会员权益页",
        stage: 4,
        next: "已交付",
        time: "2 天前",
        dot: "gray",
      },
    ],
    todo: [
      {
        id: "todo-inbox",
        title: "待判断线索待处理",
        sub: "最早一条来自 3 天前",
        act: "处理",
        href: "/needs?tab=pending",
        tone: "brand",
      },
      {
        id: "todo-decision",
        title: "1 条需求结论待确认",
        sub: "登录改版 · 2 项「还没定」",
        act: "查看",
        href: "/make/d1?tab=decision",
        tone: "amber",
      },
      {
        id: "todo-feishu",
        title: "飞书连接异常（1）",
        sub: "上次同步失败 · 权限范围变更",
        act: "重连",
        href: "/settings",
        tone: "red",
      },
    ],
  },

  threads: {
    t1: {
      id: "t1",
      title: "登录该不该拆成两步？",
      question: "把「手机号 + 验证码」拆成两个页面，会不会掉转化率？",
      needId: "d1",
      updated: "刚刚",
      group: "今天",
      mode: "solo",
      status: "open",
      picked: [],
      drawer: {
        sources: [
          { title: "登录页转化漏斗 · 近 30 天", level: "L2" },
          { title: "用户访谈 2026-09（8 人）", level: "L2" },
        ],
        related: [{ title: "需求条目 #214 · 登录验证码收不到" }],
        branches: [
          { title: "方案一：保持单页（当前）", active: true },
          { title: "方案二：拆两步 + 进度提示", active: false },
        ],
      },
      messages: [
        {
          role: "me",
          text: "把「手机号 + 验证码」拆成两个页面，会不会掉转化率？我们现在的登录页是单页表单。",
        },
        {
          role: "ai",
          text: "那这个数据很关键：它说明用户已经习惯「先填手机号」，拆分带来的「流程变长」感知其实很弱。真正的收益应该落在错误定位——现在 18% 的重复获取验证码，本质是用户不知道验证码发没发出去。建议先做错误提示细分，观察两周再决定拆不拆。",
        },
      ],
    },
    t2: {
      id: "t2",
      title: "退款按钮点两次就重复提交，怎么防？",
      question: "前端禁用按钮够不够，还是必须做后端幂等？",
      needId: "d2",
      updated: "昨天",
      group: "昨天",
      mode: "solo",
      status: "open",
      picked: [],
      drawer: {
        sources: [
          { title: "支付流程 PRD v4 · 3.2 二次确认", level: "L2" },
          { title: "客服工单 #8821 / #8904", level: "L3" },
        ],
        related: [{ title: "待判断 · 退款按钮可重复提交" }],
        branches: [
          { title: "方案一：幂等键 + 前端禁用", active: true },
          { title: "方案二：仅前端禁用", active: false },
        ],
      },
      messages: [
        {
          role: "me",
          text: "客户投诉两次了：退款按钮点两下就提交两次，钱退了两笔。怎么防？",
        },
        {
          role: "ai",
          text: "这属于「看起来小、赔起来贵」的问题。建议先看两件事：一是现在有没有请求指纹，二是重复提交是点了两次还是网络重试。",
        },
      ],
    },
    t0: {
      id: "t0",
      title: "新对话",
      needId: null,
      updated: "刚刚",
      group: "今天",
      mode: "solo",
      status: "open",
      picked: [],
      drawer: { sources: [], related: [], branches: [] },
      messages: [],
    },
  },
  threadOrder: ["t1", "t2", "t0"],

  decisions: {
    t1: {
      id: "dc1",
      title: "登录改版 · 结论",
      version: "v2",
      from: "t1",
      updated: "10 分钟前",
      decided: [
        {
          text: "保持单页表单，不拆两步",
          basis: "62% 用户首屏已填完手机号",
          from: "对话第 3 轮 · 漏斗数据",
        },
        {
          text: "验证码框在手机号校验通过后才可点击",
          basis: "当前无效短信占比 18%",
          from: "对话第 3 轮",
        },
        {
          text: "错误提示细分为 4 类文案",
          basis: "与访谈结论一致",
          from: "共识 · 用户访谈",
        },
      ],
      rejected: [
        {
          text: "拆成两步 + 进度指示器",
          why: "多一次页面跳转；第二屏流失率无法闭环验证",
        },
      ],
      pending: [
        {
          text: "连续 5 次验证码错误后是否锁定账号",
          owner: "你",
          due: "评审前",
        },
        {
          text: "错误提示是否带客服入口",
          owner: "设计",
          due: "定稿前",
        },
      ],
      sources: [
        "登录页转化漏斗 · 近 30 天",
        "用户访谈 2026-09（8 人）",
        "支付流程 PRD · 3.2",
      ],
    },
  },

  needs: [
    {
      id: "d1",
      name: "登录改版",
      stage: 1,
      owner: "小江",
      updated: "刚刚",
      biz: "app",
      decisionId: "dc1",
      chatId: "t1",
      protoPages: 3,
      gapCount: 3,
      refs: ["d0"],
      ui: {
        link: "https://lanhuapp.com/link/#/invite?sid=lx0b8lXU",
        project: "华彩会员 V3 · 登录改版",
        owner: "杨烨宇",
        version: "UI 定稿 v1",
        at: "2026-10-30",
      },
      tracking: { ready: false, version: null },
    },
    {
      id: "d2",
      name: "支付流程 · 退款防重",
      stage: 1,
      owner: "小江",
      updated: "昨天",
      biz: "app",
      decisionId: null,
      chatId: "t2",
      protoPages: 0,
      gapCount: 0,
    },
    {
      id: "d3",
      name: "会员权益页",
      stage: 4,
      owner: "小江",
      updated: "2 天前",
      biz: "zz",
      decisionId: null,
      chatId: "t3",
      protoPages: 4,
      gapCount: 0,
      archived: true,
      archive: {
        version: "交付包 v2",
        at: "2026-09-18",
        doc: "6 章 · 21 条",
        pages: 4,
        reviewers: 5,
        decided: [
          {
            text: "对比表只比 4 项差异权益",
            why: "12 条全塞进表格必乱",
          },
        ],
        timeline: [
          {
            version: "v2.0",
            at: "2026-09-18",
            note: "加 4 项差异对比表",
          },
        ],
      },
    },
    {
      id: "d0",
      name: "登录改版 v1（2025）",
      stage: 4,
      owner: "小江",
      updated: "2025-09-18",
      biz: "app",
      decisionId: null,
      chatId: null,
      protoPages: 3,
      gapCount: 0,
      archived: true,
      archive: {
        version: "交付包 v1.2",
        at: "2025-09-18",
        doc: "5 章 · 18 条",
        pages: 3,
        reviewers: 4,
        decided: [
          {
            text: "账密登录保留为备选入口",
            why: "老用户占比 12%",
          },
        ],
        timeline: [
          {
            version: "v1.2",
            at: "2025-09-18",
            note: "错误提示分 2 类",
          },
        ],
      },
    },
  ],

  proto: {
    pages: ["登录页", "验证码页", "首页"],
    fidelity: "L2",
    draftKind: "explore",
    elements: [
      {
        id: "el-phone",
        name: "手机号输入框",
        doc: "3.1",
        decide: 1,
      },
      {
        id: "el-code",
        name: "验证码输入 + 获取",
        doc: "3.2",
        decide: 1,
      },
      {
        id: "el-ttl",
        name: "「有效期 60s」提示",
        doc: null,
        note: "文档未描述该提示",
      },
      {
        id: "el-btn",
        name: "登录按钮",
        doc: "3.4",
        decide: 1,
      },
    ],
  },

  doc: {
    meta: {
      version: "v1",
      fromProto: "原型 v3（定稿）",
      fromDecision: "v2",
      changes: 4,
    },
    gaps: [
      {
        text: "「有效期 60s」提示的展示规则未描述",
        from: "原型 · 验证码框",
      },
      {
        text: "账号锁定流程未定义",
        from: "结论 · 还没定 #1",
      },
    ],
  },

  library: {
    biz: [
      {
        key: "app",
        title: "华彩人生APP",
        owner: "小江",
        desc: "主 App 功能、交易与首页体验",
      },
      {
        key: "zz",
        title: "增值产品",
        owner: "小江",
        desc: "会员权益、行情与工具类付费产品",
      },
      {
        key: "pt",
        title: "平台",
        owner: "张研",
        desc: "账户权限、消息、埋点与外部接口",
      },
      {
        key: "fw",
        title: "服务体系",
        owner: "李倩",
        desc: "适当性、客服与投诉处理标准",
      },
    ],
    common: [
      { key: "design", title: "设计系统" },
      { key: "need", title: "历史需求" },
    ],
    types: [
      { key: "clause", title: "业务条款" },
      { key: "metric", title: "指标口径" },
      { key: "comp", title: "竞品事实" },
      { key: "user", title: "用户证据" },
      { key: "decision", title: "历史决策" },
    ],
    conn: {
      name: "飞书（私有化）",
      ok: true,
      last: "3 分钟前",
      interval: "3 min",
    },
    items: [
      {
        id: "l1",
        biz: "app",
        type: "clause",
        title: "支付流程 PRD v4",
        src: "飞书",
        time: "2 小时前",
        level: "L2",
        snip: "退款需二次确认；同一订单 24 小时内重复退款请求应被拦截",
        refs: 3,
        stale: true,
        staleNote: "源已更新，依赖它的 2 条结论可能失效",
      },
      {
        id: "l2",
        biz: "app",
        type: "metric",
        title: "登录页转化漏斗 · 近 30 天",
        src: "飞书",
        time: "昨天",
        level: "L2",
        snip: "首屏手机号填写完成率 62%，重复获取率 18%",
        refs: 5,
      },
      {
        id: "l3",
        biz: "app",
        type: "user",
        title: "用户访谈记录 2026-09（8 人）",
        src: "上传",
        time: "3 天前",
        level: "L3",
        snip: "5/8 提到「不知道验证码发没发出去」",
        refs: 2,
      },
      {
        id: "l4",
        biz: "pt",
        type: "clause",
        title: "短信服务商接口文档",
        src: "网页",
        time: "上周",
        level: "L1",
        snip: "单号码频控 10 次/日，超限返回 429 + retry_after",
        refs: 1,
      },
      {
        id: "l8",
        biz: "zz",
        type: "clause",
        title: "会员权益体系 PRD v2",
        src: "飞书",
        time: "4 天前",
        level: "L2",
        snip: "权益差异只列 4 项，其余档位统一「各档均含」",
        refs: 7,
      },
      {
        id: "l11",
        biz: "fw",
        type: "clause",
        title: "适当性管理双录流程规范",
        src: "飞书",
        time: "3 周前",
        level: "L3",
        snip: "风险等级不匹配时必须双录留痕并二次确认",
        refs: 5,
      },
      {
        id: "l12",
        biz: "fw",
        type: "metric",
        title: "客服工单一次解决率口径",
        src: "飞书",
        time: "6 天前",
        level: "L2",
        snip: "24 小时内无二次来电才算一次解决",
        refs: 2,
        stale: true,
        staleNote: "口径随工单系统升级调整，旧结论需复核",
      },
    ],
  },

  designSystem: {
    name: "华彩会员 v3 · 设计系统",
    version: "v3.2",
    from: "蓝湖 · 设计规范库",
    owner: "设计中心 · 杨烨宇",
    updated: "2026-09-12",
    sync: "2 小时前",
    colors: [
      { name: "品牌主色", value: "#5b5bea" },
      { name: "成功", value: "#25a97a" },
      { name: "警示", value: "#b8801c" },
      { name: "危险", value: "#e05252" },
    ],
    fonts: [
      { name: "标题 H1", value: "20 / 600" },
      { name: "标题 H2", value: "16 / 600" },
      { name: "正文", value: "13 / 400" },
      { name: "辅助", value: "11 / 400" },
    ],
    tokens: [
      { key: "圆角", value: "9px（按钮 / 输入框统一）" },
      { key: "间距", value: "8pt 栅格" },
      { key: "阴影", value: "0 1px 2px rgba(20,26,32,.05)" },
    ],
    comps: [
      "按钮（默认/悬停/按下/禁用）",
      "输入框（含错误态）",
      "验证码倒计时",
      "卡片",
      "弹层",
      "Toast",
      "标签",
    ],
    rules: [
      "一屏只允许一个主按钮，其余一律描边",
      "主色只用于主操作与选中态，不做装饰",
      "错误提示用「危险色 + 具体原因」，禁止只说「操作失败」",
    ],
    usage: { needs: 3, protos: 5 },
  },

  inbox: [
    {
      id: "in1",
      title: "登录验证码收不到",
      source: "产品-需求群 · 张研发",
      tag: "体验",
      rice: "R 8 · I 6 · C 5 · E 3",
    },
    {
      id: "in2",
      title: "退款按钮可重复提交",
      source: "客服工单 #8821",
      tag: "缺陷",
      rice: "R 9 · I 8 · C 4 · E 2",
      chatId: "t2",
    },
    {
      id: "in3",
      title: "会员权益页希望加对比",
      source: "用户访谈 2026-09",
      tag: "增长",
      rice: "R 5 · I 4 · C 6 · E 5",
    },
    {
      id: "in4",
      title: "导出报表支持 CSV",
      source: "销售侧反馈",
      tag: "内部",
      rice: "R 4 · I 3 · C 8 · E 2",
    },
  ],

  settings: {
    models: {
      providers: ["OpenAI 兼容 · 云端", "私有模型 · 内网"],
    },
    compliance: {
      l3: "私有模型",
      redwords: 42,
      audits: 18,
    },
    connector: {
      status: "warn",
      detail: "上次同步失败：应用权限范围变更",
      scope: "产品空间 · 多维表格（3 张）",
    },
  },

  needChats: {
    d1: {
      version: 2,
      docReady: false,
      msgs: [
        {
          role: "sys",
          text: "2026-10-30 · 从对话「登录该不该拆成两步」转成需求",
        },
        {
          role: "me",
          at: "10:34",
          text: "登录改版：验证码经常收不到，无效短信占 18%。想先把错误提示说清楚，再决定要不要拆成两步。",
        },
        {
          kind: "delta",
          accepted: true,
          version: 2,
          decided: [
            {
              text: "保持单页表单，不拆两步",
              basis: "62% 用户首屏已填完手机号",
            },
            {
              text: "验证码框在手机号校验通过后才可点击",
              basis: "无效短信占比 18%",
            },
          ],
          pending: [{ text: "连续 5 次验证码错误是否锁定账号" }],
        },
        {
          kind: "proto",
          version: 2,
          at: "10:51",
          changes: [
            "验证码输入框：6 位 → 4 位",
            "错误提示：1 类 → 4 类",
            "登录按钮：加 loading 态",
          ],
          gaps: 1,
        },
      ],
    },
  },
})

/** Module-level demo store for Wave U pages (mutable in session). */
export const mockDb: MockDb = createMockDb()
