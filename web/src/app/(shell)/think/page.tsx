import { StudioConversationPage } from "@/components/shell/studio-conversation-page"

import { StudioEntry } from "@/components/shell/studio-entry"
import { ThinkIndex } from "@/components/think/think-index"

export default function ThinkIndexPage() {
  return <StudioEntry studio={<StudioConversationPage />} legacy={<ThinkIndex />} />
}
