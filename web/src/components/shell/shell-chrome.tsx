"use client"

import { useEffect, useState } from "react"
import {
  CommandSearch,
  OPEN_SEARCH_EVENT,
} from "@/components/shell/command-search"
import { Sidebar } from "@/components/shell/sidebar"

type ShellChromeProps = {
  children: React.ReactNode
}

export const ShellChrome = ({ children }: ShellChromeProps) => {
  const [searchOpen, setSearchOpen] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (event.key.toLowerCase() !== "k") return
      event.preventDefault()
      setSearchOpen(true)
    }
    const handleOpen = () => setSearchOpen(true)
    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener(OPEN_SEARCH_EVENT, handleOpen)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener(OPEN_SEARCH_EVENT, handleOpen)
    }
  }, [])

  return (
    <div className="flex h-dvh overflow-hidden bg-sidebar">
      <Sidebar onOpenSearch={() => setSearchOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main
          id="app"
          className="flex min-h-0 flex-1 flex-col overflow-auto rounded-tl-[11px] bg-background shadow-[-1px_-1px_0_rgba(20,26,32,0.03)]"
        >
          {children}
        </main>
      </div>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
