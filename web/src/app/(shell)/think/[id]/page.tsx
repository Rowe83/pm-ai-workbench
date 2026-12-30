import { StudioConversationPage } from "@/components/shell/studio-conversation-page"

type ThinkThreadPageProps = {
  params: Promise<{ id: string }>
  searchParams: Promise<{ messageId?: string; artifactId?: string }>
}

export default async function ThinkThreadPage({
  params,
  searchParams,
}: ThinkThreadPageProps) {
  const { id } = await params
  const { messageId, artifactId } = await searchParams
  return (
    <StudioConversationPage
      routeThreadId={id}
      initialMessageId={messageId}
      initialArtifactId={artifactId}
    />
  )
}
