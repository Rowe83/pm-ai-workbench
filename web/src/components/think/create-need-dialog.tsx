"use client"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { BizLine } from "@/lib/library"

type CreateNeedDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  needTitle: string
  onNeedTitleChange: (value: string) => void
  bizLines: BizLine[]
  selectedBizCode: string | null
  onSelectBizCode: (code: string) => void
  threadTitle: string
  pickedCount: number
  attaching: boolean
  onConfirm: () => void
}

export const CreateNeedDialog = ({
  open,
  onOpenChange,
  needTitle,
  onNeedTitleChange,
  bizLines,
  selectedBizCode,
  onSelectBizCode,
  threadTitle,
  pickedCount,
  attaching,
  onConfirm,
}: CreateNeedDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>生成需求</DialogTitle>
        <DialogDescription>
          会新建一条需求，并把当前挑点写入结论初稿。之后结论跟着需求走。
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3 py-1">
        <Input
          value={needTitle}
          onChange={(event) => onNeedTitleChange(event.target.value)}
          aria-label="需求标题"
          disabled={attaching}
        />
        <div className="space-y-1.5">
          <label
            className="text-[12px] font-medium text-foreground"
            htmlFor="attach-need-biz"
          >
            业务线
          </label>
          <select
            id="attach-need-biz"
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
            value={selectedBizCode ?? ""}
            onChange={(event) => onSelectBizCode(event.target.value)}
            aria-label="需求业务线"
            disabled={attaching || bizLines.length === 0}
          >
            {bizLines.map((line) => (
              <option key={line.id} value={line.code}>
                {line.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5 rounded-lg bg-muted px-3 py-2.5 text-[12px] text-muted-foreground">
          <div className="flex justify-between gap-3">
            <span>来源对话</span>
            <b className="text-foreground">{threadTitle}</b>
          </div>
          <div className="flex justify-between gap-3">
            <span>你挑中的点</span>
            <b className="text-foreground">{pickedCount} 个</b>
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
          disabled={attaching}
        >
          取消
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          disabled={attaching || !selectedBizCode}
        >
          {attaching ? "创建中…" : "创建需求"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)
