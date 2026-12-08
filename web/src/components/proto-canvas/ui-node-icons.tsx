const BACK_ICONS = new Set([
  "chevron-left",
  "arrow-left",
  "back",
  "left",
  "<",
  "←",
  "‹",
  "return",
])

const isBackIcon = (icon: string, ariaLabel: string): boolean => {
  const normalized = icon.trim().toLowerCase()
  if (!normalized || normalized === "dot" || normalized === "●") {
    return /返回|back|prev|上一/i.test(ariaLabel) || !icon.trim()
  }
  return BACK_ICONS.has(normalized)
}

export const IconGlyph = ({
  icon,
  ariaLabel,
}: {
  icon: string
  ariaLabel: string
}) => {
  if (isBackIcon(icon, ariaLabel)) {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
    )
  }
  return <span aria-hidden className="text-[12px]">●</span>
}