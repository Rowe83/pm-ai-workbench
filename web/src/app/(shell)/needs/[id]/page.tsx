import { StudioNeedDetailPage } from "@/components/shell/studio-need-detail-page"

type NeedDetailPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{
    threadId?: string
    messageId?: string
    artifactId?: string
  }>
}

export default async function NeedDetailPage({
  params,
  searchParams,
}: NeedDetailPageProps) {
  const { id } = await params
  const { threadId, messageId, artifactId } = await searchParams
  return (
    <StudioNeedDetailPage
      needId={id}
      threadId={threadId}
      messageId={messageId}
      artifactId={artifactId}
    />
  )
}
