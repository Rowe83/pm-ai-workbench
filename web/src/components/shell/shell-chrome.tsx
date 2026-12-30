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
    <div className="flex h-dvh flex-col-reverse overflow-hidden md:flex-row">
      <Sidebar onOpenSearch={() => setSearchOpen(true)} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main id="app" className="flex min-h-0 flex-1 flex-col overflow-auto">
          {children}
        </main>
      </div>
      <CommandSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
