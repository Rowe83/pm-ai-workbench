export type DeepTabKey =
  | "decision"
  | "evidence"
  | "progress"
  | "ui"
  | "diagram"
  | "doc"
  | "pkg"

const DEEP_TABS: DeepTabKey[] = [
  "decision",
  "evidence",
  "progress",
  "ui",
  "diagram",
  "doc",
  "pkg",
]

export const isDeepTab = (value: string | undefined): value is DeepTabKey =>
  Boolean(value && DEEP_TABS.includes(value as DeepTabKey))