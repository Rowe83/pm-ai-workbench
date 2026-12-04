"use client"

import { useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { appToast } from "@/components/shell/app-toast"
import { ApiError } from "@/lib/api"
import {
  LIBRARY_TYPES,
  createLibraryItem,
  uploadLibraryItem,
  type LibraryNavBiz,
} from "@/lib/library"

type UploadSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  bizLines: LibraryNavBiz[]
  defaultBizCode?: string
  onCreated: () => void
}

export const UploadSheet = ({
  open,
  onOpenChange,
  bizLines,
  defaultBizCode,
  onCreated,
}: UploadSheetProps) => {
  const [mode, setMode] = useState<"upload" | "manual">("upload")
  const [title, setTitle] = useState("")
  const [type, setType] = useState("clause")
  const [level, setLevel] = useState("L2")
  const [bizCode, setBizCode] = useState(defaultBizCode || bizLines[0]?.code || "")
  const [snippet, setSnippet] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setBizCode(defaultBizCode || bizLines[0]?.code || "")
  }, [open, defaultBizCode, bizLines])

  const reset = () => {
    setTitle("")
    setType("clause")
    setLevel("L2")
    setBizCode(defaultBizCode || bizLines[0]?.code || "")
    setSnippet("")
    setFile(null)
    setMode("upload")
  }

  const handleSubmit = async () => {
    if (!title.trim()) {
      appToast.info("缺少标题", "请填写条目标题")
      return
    }
    if (!bizCode) {
      appToast.info("缺少业务线", "请选择业务线库")
      return
    }
    setSaving(true)
    try {
      if (mode === "upload") {
        if (!file) {
          appToast.info("缺少文件", "请选择要上传的文件")
          setSaving(false)
          return
        }
        const form = new FormData()
        form.set("title", title.trim())
        form.set("type", type)
        form.set("biz_code", bizCode)
        form.set("level", level)
        form.set("file", file)
        await uploadLibraryItem(form)
      } else {
        await createLibraryItem({
          title: title.trim(),
          type,
          biz_code: bizCode,
          level,
          snippet: snippet.trim(),
          body_text: snippet.trim() || undefined,
          source_kind: "upload",
        })
      }
      appToast.info("已入库", title.trim())
      reset()
      onOpenChange(false)
      onCreated()
    } catch (error) {
      const detail = error instanceof ApiError ? error.detail : "请稍后重试"
      appToast.info("保存失败", detail)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>加入知识库</SheetTitle>
          <SheetDescription>
            上传文件或手建条目；密级与业务线会写入鉴权语料。
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={mode === "upload" ? "default" : "outline"}
            onClick={() => setMode("upload")}
          >
            上传文件
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "manual" ? "default" : "outline"}
            onClick={() => setMode("manual")}
          >
            手建条目
          </Button>
        </div>

        <div className="mt-5 space-y-4">
          <Field label="标题">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如：短信频控说明"
              aria-label="条目标题"
            />
          </Field>

          <Field label="业务线">
            <select
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              value={bizCode}
              onChange={(event) => setBizCode(event.target.value)}
              aria-label="业务线"
            >
              {bizLines.map((line) => (
                <option key={line.code} value={line.code}>
                  {line.name}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="类型">
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                value={type}
                onChange={(event) => setType(event.target.value)}
                aria-label="条目类型"
              >
                {LIBRARY_TYPES.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="密级">
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                value={level}
                onChange={(event) => setLevel(event.target.value)}
                aria-label="密级"
              >
                <option value="L1">L1</option>
                <option value="L2">L2</option>
                <option value="L3">L3</option>
              </select>
            </Field>
          </div>

          {mode === "upload" ? (
            <Field label="文件">
              <Input
                type="file"
                accept=".pdf,.txt,.md,.markdown,.docx,application/pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                aria-label="上传文件"
              />
              <p className="mt-1.5 text-[11.5px] text-muted-foreground">
                支持 PDF（文本型）、TXT、Markdown、Word(.docx)；上传后自动提取摘要与关键词
              </p>
            </Field>
          ) : (
            <Field label="摘要 / 正文">
              <textarea
                className="min-h-[120px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                value={snippet}
                onChange={(event) => setSnippet(event.target.value)}
                placeholder="粘贴条款要点…"
                aria-label="摘要正文"
              />
            </Field>
          )}
        </div>

        <SheetFooter className="mt-6">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            取消
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={saving}>
            {saving ? "保存中…" : "保存"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

const Field = ({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) => (
  <div className="space-y-1.5">
    <Label className="text-[12px] text-muted-foreground">{label}</Label>
    {children}
  </div>
)
