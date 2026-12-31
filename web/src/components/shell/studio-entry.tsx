"use client"

import { useEffect, useState, type ReactNode } from "react"
import { getStudioClient } from "@/lib/studio/wiring"

export function StudioEntry({ studio, legacy }: { studio: ReactNode; legacy: ReactNode }) {
  const [enabled, setEnabled] = useState<boolean | null>(null)

  useEffect(() => {
    let active = true
    getStudioClient().capabilities()
      .then((capabilities) => { if (active) setEnabled(capabilities.studio) })
      .catch(() => { if (active) setEnabled(false) })
    return () => { active = false }
  }, [])

  if (enabled === null) return null
  return enabled ? studio : legacy
}
