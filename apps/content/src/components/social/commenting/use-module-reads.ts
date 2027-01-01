import * as React from "react"

import type { ModuleView } from "@/components/social/commenting/commenting-types"
import type { ScopeProject } from "@/lib/content-app/every-project"
import { useKeptState } from "@/lib/hooks/use-kept-state"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often to ask what the queue is doing, while it is doing something. */
const POLL_MS = 2_000
/** How often to look whether the browser program has started, while jobs wait for it. */
const IDLE_POLL_MS = 10_000

type Lists<List> = { key: string; error: string | null; list: List }

/**
 * What X's, LinkedIn's and Medium's lists read: each project's accounts and
 * counts side by side, the list showing, and the open post. All three ask again
 * while the browser has work, because it finishes without telling anybody.
 *
 * The last read is kept for this tab by the projects shown, so coming back
 * draws it at once and reads again behind it.
 */
export function useModuleReads<View extends ModuleView, List, Detail>({
  network,
  scope,
  listKey,
  empty,
  off = false,
  readView,
  readList,
  openPost,
  readPost,
  describeError,
  onChanged,
}: {
  network: string
  /** The projects whose lists show. */
  scope: readonly ScopeProject[]
  /** Which tab, keyword, search and list the rows are for. Another key means they are on their way. */
  listKey: string
  empty: List
  /** Nothing is read, for a guest who does not work this network. */
  off?: boolean
  readView: (projectId: string) => Promise<View>
  readList: () => Promise<List>
  /** The post open on the right, or null. */
  openPost: string | null
  readPost: ((id: string) => Promise<Detail>) | null
  describeError: (error: unknown) => string
  /** Reads the page round the list again, so its counts follow. */
  onChanged: () => Promise<void>
}) {
  const scopeKey = scope.map((project) => project.id).join(",")
  const [views, setViews] = useKeptState<Record<string, View>>(`${network}-views:${scopeKey}`, {})
  const [viewError, setViewError] = React.useState<string | null>(null)
  const [read, setRead] = useKeptState<Lists<List>>(`${network}-list:${scopeKey}`, { key: "", error: null, list: empty })
  const [detail, setDetail] = React.useState<{ id: string; post: Detail | null }>({ id: "", post: null })

  const refreshView = React.useCallback(
    (): Promise<void> =>
      off
        ? Promise.resolve()
        : Promise.all(scope.map(async (project) => [project.id, await readView(project.id)] as const)).then(
            (next) => {
              setViews(Object.fromEntries(next) as Record<string, View>)
              setViewError(null)
            },
            (failure: unknown) => setViewError(describeError(failure))
          ),
    // `scopeKey` stands for the projects read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [off, scopeKey, readView, describeError]
  )

  // The newest list asked for. A slower answer to an older ask is dropped, so typing "a" then "ab" never ends on
  // the "a" posts.
  const latest = React.useRef("")
  const refreshList = React.useCallback(async () => {
    if (off) return
    latest.current = listKey
    try {
      const list = await readList()
      if (latest.current === listKey) setRead({ key: listKey, error: null, list })
    } catch (failure) {
      if (latest.current === listKey) setRead((current) => ({ key: listKey, error: describeError(failure), list: current.key === listKey ? current.list : empty }))
    }
    // `listKey` stands for everything `readList` and `empty` close over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off, listKey, scopeKey, readList])

  // The post whose read last failed, so the asking says so once, not every two seconds.
  const failed = React.useRef<string | null>(null)
  const refreshPost = React.useCallback(
    (): Promise<void> =>
      !openPost || !readPost || off
        ? Promise.resolve()
        : readPost(openPost).then(
            (post) => {
              failed.current = null
              setDetail({ id: openPost, post })
            },
            (failure: unknown) => {
              setDetail({ id: openPost, post: null })
              if (failed.current !== openPost) showErrorToast(describeError(failure))
              failed.current = openPost
            }
          ),
    [off, openPost, readPost, describeError]
  )

  React.useEffect(() => {
    void refreshView()
  }, [refreshView])
  React.useEffect(() => {
    void refreshList()
  }, [refreshList])
  React.useEffect(() => {
    void refreshPost()
  }, [refreshPost])

  const refresh = React.useCallback(async () => {
    await Promise.all([refreshView(), refreshList(), refreshPost(), onChanged()])
  }, [onChanged, refreshList, refreshPost, refreshView])

  /** Any project's: the queue and the search accounts are every project's alike. */
  const anyView = Object.values(views)[0] ?? null
  const working = anyView ? anyView.jobs.queued + anyView.jobs.running > 0 : false
  const programRunning = anyView?.jobs.programRunning ?? false
  // With the browser program stopped nothing can change, so it only looks whether the program has started.
  React.useEffect(() => {
    if (!working) return
    const timer = programRunning
      ? setInterval(() => void Promise.all([refreshView(), refreshList(), refreshPost()]), POLL_MS)
      : setInterval(() => void refreshView(), IDLE_POLL_MS)
    return () => clearInterval(timer)
  }, [programRunning, refreshList, refreshPost, refreshView, working])

  return {
    views,
    /** Each project's, in the order the projects are in. */
    scopeViews: scope.flatMap((project) => (views[project.id] ? [views[project.id]] : [])),
    anyView,
    viewError,
    list: read.list,
    /** The key the rows drawn are for. */
    readKey: read.key,
    listError: read.key === listKey ? read.error : null,
    loading: read.key !== listKey,
    post: openPost && detail.id === openPost ? detail.post : null,
    postLoading: openPost !== null && detail.id !== openPost,
    refreshView,
    refreshList,
    refreshPost,
    refresh,
  }
}
