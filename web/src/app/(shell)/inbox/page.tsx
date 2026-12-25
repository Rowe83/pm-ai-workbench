import { redirect } from "next/navigation"

export default function InboxPage() {
  redirect("/needs?tab=pending")
}