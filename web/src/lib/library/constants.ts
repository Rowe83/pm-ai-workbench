export const LIBRARY_TYPES = [
  { key: "clause", title: "业务条款" },
  { key: "metric", title: "指标口径" },
  { key: "comp", title: "竞品事实" },
  { key: "user", title: "用户证据" },
  { key: "decision", title: "历史决策" },
] as const

export const SOURCE_KIND_LABEL: Record<string, string> = {
  feishu: "飞书",
  upload: "上传",
  web: "网页",
  system: "系统",
}

export const typeTitle = (key: string): string =>
  LIBRARY_TYPES.find((item) => item.key === key)?.title ?? key
