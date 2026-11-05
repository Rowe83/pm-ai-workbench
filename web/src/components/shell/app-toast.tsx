"use client"

import { toast } from "sonner"

export const appToast = {
  success: (title: string, description?: string) => {
    toast.success(title, description ? { description } : undefined)
  },
  info: (title: string, description?: string) => {
    toast.message(title, description ? { description } : undefined)
  },
  error: (title: string, description?: string) => {
    toast.error(title, description ? { description } : undefined)
  },
}
