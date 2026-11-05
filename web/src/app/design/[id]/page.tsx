import { CanvasWorkspace } from "@/components/proto-canvas/canvas-workspace"

type DesignPageProps = {
  params: Promise<{ id: string }>
}

export default async function DesignPage({ params }: DesignPageProps) {
  const { id } = await params
  return <CanvasWorkspace needId={id} />
}
