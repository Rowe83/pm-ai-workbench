import { Sidebar } from "@/components/shell/sidebar"

export default function ShellLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex h-dvh overflow-hidden bg-sidebar">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <main
          id="app"
          className="min-h-0 flex-1 overflow-auto rounded-tl-[11px] bg-background shadow-[-1px_-1px_0_rgba(20,26,32,0.03)]"
        >
          {children}
        </main>
      </div>
    </div>
  )
}
