import { ThinkWorkspace } from "@/components/think/think-workspace"

type ThinkThreadPageProps = {
  params: Promise<{ id: string }>
}

export default async function ThinkThreadPage({
  params,
}: ThinkThreadPageProps) {
  const { id } = await params
  return <ThinkWorkspace threadId={id} />
}
