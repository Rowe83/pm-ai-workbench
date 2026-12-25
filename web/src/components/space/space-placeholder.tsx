import Link from "next/link"
import { ShellPage } from "@/components/shell/shell-page"

export const SpacePlaceholder = () => (
  <ShellPage>
    <div className="text-[14px] font-medium text-[#5e6c81]">
      <Link href="/today" className="hover:text-primary">
        首页
      </Link>
      {" / 业务空间"}
    </div>
    <h1 className="mt-1 text-[28px] font-semibold tracking-tight">业务空间</h1>
    <p className="mt-1.5 text-[15px] text-muted-foreground">
      先接入项目，再查规则、版本和依据。
    </p>
    <div className="mt-8 rounded-[18px] border border-border bg-white px-6 py-10 text-center shadow-sm">
      <h2 className="text-[16px] font-semibold">业务空间尚未接入</h2>
      <p className="mt-2 text-[14px] text-muted-foreground">
        接入项目、全景图和规则问答会在下一阶段提供。现在可以先去聊需求或处理待判断。
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Link
          href="/needs?tab=pending"
          className="inline-flex h-9 items-center rounded-[10px] bg-primary px-4 text-[14px] font-medium text-primary-foreground"
        >
          查看待判断
        </Link>
        <Link
          href="/think"
          className="inline-flex h-9 items-center rounded-[10px] border border-border bg-white px-4 text-[14px]"
        >
          去聊需求
        </Link>
      </div>
    </div>
  </ShellPage>
)