import { ViewsTab } from "@/components/directory/views-tab"
import { getPostErrorMessage, loadPostViews } from "@/lib/api/posts/posts"

export function PostViewsTab({ postId }: { postId: string }) {
  return <ViewsTab id={postId} load={loadPostViews} message={getPostErrorMessage} />
}
