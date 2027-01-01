import * as React from "react"
import { ExternalLinkIcon, Loader2Icon, MegaphoneIcon, SparklesIcon } from "lucide-react"

import { CopyLabel } from "@/components/content-app/copy-label"
import { TextLink } from "@/components/content-app/text-link"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { ProjectChoice } from "@/components/content-app/record-picture"
import { FormSection, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { PropertyFact } from "@/components/shared/property-rows"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import {
  loadPromoPostPrice,
  loadPromoProjects,
  loadVaultPosts,
  sendPromoPostFn,
  writePromoPostFn,
} from "@/lib/api/viral/viral-promo"
import { useLoad } from "@/lib/hooks/use-load"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import {
  PROMO_POST_LIMITS,
  PROMO_POST_NETWORK_NAMES,
  PROMO_POST_NETWORKS,
  REDDIT_TITLE_LIMIT,
  sendsToPromo,
  type PromoPostNetwork,
  type PromoPostSend,
  type VaultPost,
} from "@/lib/viral/promo-link"
import { writerPriceWords } from "@/lib/viral/writers"
/**
 * Post for a project (`workspace/docs/promo-connection.md`), a footer button on
 * a vault idea whose dropdown writes a post from it. Pick X, Threads, LinkedIn
 * or Reddit and click Write; the AI writes it from the idea's analysis and
 * notes. The words can be changed, then Add to project leaves them as a draft
 * in the Promote of the project picked. Nothing is posted until somebody
 * clicks Post there. A Threads post is for Copy only, because Promote takes
 * none from here.
 */
export const postAction = (itemId: string): RecordAction => ({
  tick: "post",
  label: "Post for a project",
  short: "Post",
  icon: MegaphoneIcon,
  width: WIDE_DROPDOWN,
  view: (dropdown) => <PostView {...dropdown} itemId={itemId} />,
})

function PostView({ back, onLeave, onClose, itemId }: ActionView & { itemId: string }) {
  const [network, setNetwork] = React.useState<PromoPostNetwork>("x")
  const [written, setWritten] = React.useState<PromoPostSend | null>(null)
  const [title, setTitle] = React.useState("")
  const [pieces, setPieces] = React.useState<string[]>([])
  const [picked, setPicked] = React.useState("")
  const [busy, setBusy] = React.useState<"write" | "send" | null>(null)
  // A network picked while the written words hold edits, waiting on "Discard changes?".
  const [askingFor, setAskingFor] = React.useState<PromoPostNetwork | null>(null)
  const price = useLoad(loadPromoPostPrice, getViralErrorMessage).data
  const projects = useLoad(loadPromoProjects, getViralErrorMessage)
  const projectId = projects.data?.some((one) => one.id === picked) ? picked : (projects.data?.[0]?.id ?? "")
  const { copied, flash } = useCopiedFlash()

  const sent = written?.status === "sent"
  // Words changed by hand since the AI wrote them, and not yet sent.
  const edited =
    written !== null &&
    !sent &&
    (title !== written.title || pieces.length !== written.pieces.length || pieces.some((piece, index) => piece !== written.pieces[index]))

  /** Another network starts again: the words written for the old one go. */
  function switchNetwork(next: PromoPostNetwork) {
    setNetwork(next)
    setWritten(null)
    setTitle("")
    setPieces([])
  }

  async function doing(what: "write" | "send", job: () => Promise<void>) {
    setBusy(what)
    dismissErrorToast()
    try {
      await job()
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }
  const write = () =>
    doing("write", async () => {
      const next = await writePromoPostFn(itemId, network)
      setWritten(next)
      setTitle(next.title)
      setPieces(next.pieces)
    })
  const send = () => {
    if (!written) return
    if (!projectId) return showErrorToast("Pick the project it goes to first.")
    void doing("send", async () => setWritten(await sendPromoPostFn({ sendId: written.id, promoProjectId: projectId, title, pieces })))
  }

  async function copy() {
    const words = [network === "reddit" ? title : "", ...pieces].filter(Boolean).join("\n\n")
    try {
      await navigator.clipboard.writeText(words)
      flash()
    } catch {
      showErrorToast("The browser wouldn't copy it. Select the words and copy them by hand.")
    }
  }

  if (askingFor) {
    return (
      <QuestionView
        title="Discard changes?"
        description="You changed the written words. Picking another network throws them away. Click Write again for the new one."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        holdOpen
        onLeave={() => setAskingFor(null)}
        onConfirm={() => {
          switchNetwork(askingFor)
          setAskingFor(null)
        }}
      />
    )
  }

  const limit = PROMO_POST_LIMITS[network]
  const toPromo = sendsToPromo(network)
  return (
    <DropdownView
      title="Post for a project"
      tip="The AI turns this idea into a post. It goes to a project's Promote as a draft, and nothing is posted until you click Post there."
      back={back}
      dirty={written !== null && !sent}
      busy={busy !== null}
      onLeave={onLeave}
      footer={
        sent ? (
          <>
            {written?.draftUrl ? (
              <Button variant="outline" size="sm" asChild>
                <a href={written.draftUrl} target="_blank" rel="noreferrer noopener">
                  <ExternalLinkIcon />
                  Open in Promote
                </a>
              </Button>
            ) : null}
            <Button type="button" size="sm" onClick={onClose}>
              Done
            </Button>
          </>
        ) : written ? (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
              <CopyLabel label="Copy" copied={copied} />
            </Button>
            {toPromo ? (
              <Button type="button" size="sm" disabled={busy !== null} onClick={send}>
                {busy === "send" ? <Loader2Icon className="animate-spin" /> : null}
                Add to project
              </Button>
            ) : null}
          </>
        ) : (
          <Button type="button" size="sm" disabled={busy !== null} onClick={() => void write()}>
            {busy === "write" ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            Write
          </Button>
        )
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="viral-promo-network">Write it for</Label>
        <Select
          value={network}
          onValueChange={(value) => {
            const next = value as PromoPostNetwork
            if (next === network) return
            if (edited) setAskingFor(next)
            else switchNetwork(next)
          }}
        >
          <SelectTrigger id="viral-promo-network" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROMO_POST_NETWORKS.map((one) => (
              <SelectItem key={one} value={one}>
                {PROMO_POST_NETWORK_NAMES[one]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-sm text-muted-foreground">
          {toPromo ? "" : "A Threads post can't be added to a project from here, so it is for Copy. "}
          {price ? `Writing costs ${writerPriceWords(price)}.` : "Writing costs about 1¢."}
        </p>
      </div>

      {written ? (
        <FormSection title="The post">
          {network === "reddit" ? (
            <div className="grid gap-2">
              <Label htmlFor="viral-promo-title">Title</Label>
              <Input id="viral-promo-title" value={title} maxLength={REDDIT_TITLE_LIMIT} disabled={sent} onChange={(event) => setTitle(event.target.value)} />
            </div>
          ) : null}
          {pieces.map((piece, index) => (
            <div key={index} className="grid gap-2">
              <Label htmlFor={`viral-promo-piece-${index}`}>
                {pieces.length > 1 ? `Post ${index + 1} of ${pieces.length}` : network === "reddit" ? "Body" : "Words"}
              </Label>
              <Textarea
                id={`viral-promo-piece-${index}`}
                rows={network === "x" ? 3 : 6}
                value={piece}
                disabled={sent}
                aria-invalid={piece.length > limit || undefined}
                onChange={(event) => setPieces((current) => current.map((one, at) => (at === index ? event.target.value : one)))}
              />
              <p className={piece.length > limit ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
                {piece.length.toLocaleString("en-US")} of {limit.toLocaleString("en-US")} <span className="sr-only">characters</span>
              </p>
            </div>
          ))}
        </FormSection>
      ) : null}

      {written && toPromo ? (
        <FormSection title="Project">
          {projects.error ? (
            <ErrorRow message={projects.error} onRetry={projects.retry} />
          ) : !projects.data ? (
            <LoadingRow label="Reading the projects" />
          ) : projects.data.length ? (
            <div className="grid gap-2">
              <Label htmlFor="viral-promo-project">Leave the draft in</Label>
              <Select value={projectId} disabled={sent} onValueChange={setPicked}>
                <SelectTrigger id="viral-promo-project" className="w-full">
                  <SelectValue placeholder="Pick a project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.data.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      <ProjectChoice projectId={project.id} name={project.name} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">There are no projects yet. Make one on the Projects dashboard first.</p>
          )}
          {written.status === "failed" && written.error ? <ErrorRow message={`It wasn't added: ${written.error}`} /> : null}
          {sent ? (
            <p className="text-sm text-muted-foreground">
              It's a draft in the project's Promote. Click Post there when it's ready, and this idea says when it's up.
            </p>
          ) : null}
        </FormSection>
      ) : null}
    </DropdownView>
  )
}

const NETWORK_WORDS: Record<string, string> = { x: "X", linkedin: "LinkedIn", tiktok: "TikTok", instagram: "Instagram", reddit: "Reddit" }

/**
 * How your version did (task part 21): your own posts of the idea, as Promo
 * reported them, each with its latest views beside the original's numbers.
 * Nothing shows until Promo has reported a post.
 */
export function YourPostRows({ itemId, refreshKey }: { itemId: string; refreshKey?: unknown }) {
  const [posts, setPosts] = React.useState<VaultPost[]>([])
  React.useEffect(() => {
    let live = true
    loadVaultPosts(itemId).then(
      (list) => {
        if (live) setPosts(list)
      },
      () => undefined
    )
    return () => {
      live = false
    }
  }, [itemId, refreshKey])

  return posts.flatMap((post) =>
    yourFigures(post).map((figure, index) => (
      <PropertyFact
        key={`${post.id}-${figure.label}`}
        icon={<MegaphoneIcon />}
        label={figure.label}
        value={
          // The first line of each post links to it.
          index === 0 ? (
            <TextLink href={post.url}>{formatCount(figure.value)}</TextLink>
          ) : (
            formatCount(figure.value)
          )
        }
      />
    ))
  )
}

/**
 * The lines one of your posts shows. Reddit has no views, so a Reddit post
 * shows its upvotes and comments in Reddit's words. Every other network shows
 * its views.
 */
function yourFigures(post: VaultPost): { label: string; value: number | null }[] {
  if (post.network === "reddit") {
    return [
      { label: "Your Reddit upvotes", value: post.likes },
      { label: "Your Reddit comments", value: post.comments },
    ]
  }
  return [{ label: `Your ${NETWORK_WORDS[post.network] ?? post.network} views`, value: post.views }]
}
