import * as React from "react"
import { AudioLinesIcon, BanIcon, ClockIcon, Loader2Icon, MessageSquareQuoteIcon, SparklesIcon, TypeIcon, UsersIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getVoiceErrorMessage, loadTryPosts, saveVoice, tryVoiceOn, type VoiceView } from "@/lib/api/social/voices"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { voiceUsersList } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

type Words = { name: string; voice: string; commentRules: string }

/**
 * One voice on the right panel (Tyler, 12 Nov 2026): its name, how it sounds,
 * the lines it must not cross and who uses it, each line saving itself 700ms
 * after the last letter, then Try it. What you make is the project's
 * description. Saving changes every account using it. Delete is in the footer.
 */
export function VoiceRecord({
  voice,
  actions,
  onSaved,
}: {
  voice: VoiceView
  actions: RecordAction[]
  /** The list behind reads again, so its name and first line follow. */
  onSaved: () => void
}) {
  const draft = useAutoSave<Words>(
    { name: voice.name, voice: voice.voice, commentRules: voice.commentRules },
    {
      save: async (words) => {
        await saveVoice(voice.id, words)
        onSaved()
      },
      describeError: getVoiceErrorMessage,
      blockedReason: (words) => (words.name.trim() ? null : "Give the voice a name first."),
    }
  )
  const set = (key: keyof Words) => (next: string) => draft.change((current) => ({ ...current, [key]: next }))

  return (
    <RecordFrame
      avatar={<MessageSquareQuoteIcon aria-hidden />}
      title={draft.value.name.trim() || "Untitled voice"}
      hideLabel="Hide the voice"
      body={
        <>
          <RecordDetails storageId="content-voice-details">
            <PropertyRows>
              <PropertyTextRow
                icon={<TypeIcon />}
                label="Name"
                value={draft.value.name}
                tone={draft.value.name.trim() ? "plain" : "missing"}
                placeholder="Main voice"
                onType={set("name")}
              />
              <PropertyTextRow
                icon={<AudioLinesIcon />}
                label="How it sounds"
                value={draft.value.voice}
                multiline
                placeholder="Plain and direct. I have run a small agency for six years, so I answer from experience rather than theory."
                onType={set("voice")}
              />
              <PropertyTextRow
                icon={<BanIcon />}
                label="Never say"
                name="Lines the AI must not cross"
                value={draft.value.commentRules}
                multiline
                placeholder="Never pretend to be a customer. Never claim a number I have not given you."
                onType={set("commentRules")}
              />
              <PropertyFact
                icon={<UsersIcon />}
                label="Used by"
                value={voice.usedBy.length ? voiceUsersList(voice.usedBy) : "None"}
                tone={voice.usedBy.length ? "plain" : "empty"}
                tip="A change here changes how every one of them drafts."
              />
              <PropertyFact icon={<ClockIcon />} label="Last edited" value={<PropertyDate value={voice.updatedAt} time />} />
            </PropertyRows>
          </RecordDetails>
          <TryVoice voice={voice} words={draft.value} />
        </>
      }
      footer={<RecordFooter kind="content-voice" defaults={["delete"]} label="More for this voice" actions={actions} />}
    />
  )
}

/**
 * Two drafts in this voice for a real post already found, so a voice is
 * tuned in a minute: change its words in Details, try again, compare. Uses the
 * words on screen even before they are saved. Nothing is stored or sent.
 */
function TryVoice({ voice, words }: { voice: VoiceView; words: Words }) {
  const [posts, setPosts] = React.useState<Array<{ id: string; title: string; subreddit: string }> | null>(null)
  const [postId, setPostId] = React.useState("")
  const [drafts, setDrafts] = React.useState<string[]>([])
  const [trying, setTrying] = React.useState(false)

  React.useEffect(() => {
    let live = true
    loadTryPosts().then(
      (rows) => {
        if (!live) return
        setPosts(rows)
        setPostId((current) => current || rows[0]?.id || "")
      },
      () => {
        if (live) setPosts([])
      }
    )
    return () => {
      live = false
    }
  }, [])

  return (
    <PanelCard icon={<SparklesIcon />} storageId="content-voice-try" title="Try it">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {posts === null ? (
        <LoadingRow label="Reading the newest posts" />
      ) : !posts.length ? (
        <p className="text-sm text-muted-foreground">
          No posts found yet. Run a keyword on a project&apos;s page, then try the voice on one of its posts.
        </p>
      ) : (
        <>
          <div className="grid gap-2">
            <Label htmlFor="voice-try-post">On this post</Label>
            <Select value={postId} onValueChange={setPostId}>
              <SelectTrigger id="voice-try-post" className="w-full min-w-0 [&>span]:truncate">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {posts.map((post) => (
                  <SelectItem key={post.id} value={post.id}>
                    r/{post.subreddit} · {post.title.slice(0, 80)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={trying}
            onClick={async () => {
              setTrying(true)
              try {
                setDrafts(
                  await tryVoiceOn({
                    voiceId: voice.id,
                    findId: postId,
                    voice: words.voice,
                    commentRules: words.commentRules,
                  })
                )
              } catch (error) {
                showErrorToast(getVoiceErrorMessage(error))
              } finally {
                setTrying(false)
              }
            }}
          >
            {trying ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
            {drafts.length ? "Try again" : "Write two drafts"}
          </Button>
          {drafts.map((draft, index) => (
            <p key={index} className="rounded-lg border p-3 text-sm whitespace-pre-wrap">
              {draft}
            </p>
          ))}
        </>
      )}
      </div>
    </PanelCard>
  )
}
