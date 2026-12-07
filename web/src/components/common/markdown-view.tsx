"use client"

import type { Components } from "react-markdown"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"

type MarkdownViewProps = {
  content: string
  className?: string
  streaming?: boolean
}

const ALLOWED_SCHEMES = new Set(["http:", "https:", "mailto:"])

const components: Components = {
  a: ({ href, children, ...rest }) => {
    if (href) {
      try {
        const url = new URL(href, "https://example.invalid")
        if (!ALLOWED_SCHEMES.has(url.protocol)) {
          return <span>{children}</span>
        }
      } catch {
        return <span>{children}</span>
      }
    }
    return (
      <a
        href={href}
        rel="noopener noreferrer"
        target="_blank"
        className="font-medium text-foreground underline underline-offset-2"
        {...rest}
      >
        {children}
      </a>
    )
  },
}

export const MarkdownView = ({
  content,
  className,
  streaming = false,
}: MarkdownViewProps) => {
  if (!content.trim() && !streaming) {
    return (
      <p className={cn("text-[12.8px] text-muted-foreground", className)}>
        （无正文）
      </p>
    )
  }

  return (
    <div
      className={cn(
        "max-w-none text-[12.8px] leading-relaxed text-foreground",
        "[&_h1]:mt-4 [&_h1]:text-[15px] [&_h1]:font-semibold",
        "[&_h2]:mt-3 [&_h2]:text-[14px] [&_h2]:font-semibold",
        "[&_h3]:mt-2 [&_h3]:text-[13px] [&_h3]:font-medium",
        "[&_p]:my-2 [&_ul]:my-2 [&_ol]:my-2 [&_ul]:list-disc [&_ul]:pl-5",
        "[&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1",
        "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3",
        "[&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-md [&_table]:border [&_table]:border-border",
        "[&_th]:border [&_th]:border-border [&_th]:bg-muted/60 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold",
        "[&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1.5",
        "[&_tr:nth-child(even)_td]:bg-muted/30",
        className
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content || (streaming ? "…" : "")}
      </ReactMarkdown>
    </div>
  )
}