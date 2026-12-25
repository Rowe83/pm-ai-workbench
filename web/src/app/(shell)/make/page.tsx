import { redirect } from "next/navigation"

export default function MakePage() {
  redirect("/needs?tab=confirmed")
}