import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ClipboardCheckIcon, Loader2Icon } from "lucide-react"

import { PlaceSearch } from "@/components/newsletters/place-search"
import { DropdownView, DropdownViews, DropdownViewsContent } from "@/components/shared/dropdown-view"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import type { NewsletterDetails, PlaceChange } from "@/lib/api/newsletters/newsletters"
import { searchNewsletterPages } from "@/lib/api/newsletters/open-draft"
import type { BroadcastBlock } from "@/lib/broadcasts/blocks"
import { placesIn } from "@/lib/newsletters/block-types"
import { bannedWordsIn, footerProblem, GMAIL_LIMIT, settleName, takeWordsOut, unknownNames, withoutPlace, withWhoIsWriting, type MarkedWords } from "@/lib/newsletters/check"
import { whoIsWriting } from "@/lib/newsletters/settings"

const WITHOUT_AI: Record<NonNullable<NewsletterDetails["withoutAi"]>, string> = {
  "no-key": "No AI key is saved. Add a key in Settings → AI first.",
  cap: "The month's AI cap was reached.",
  allowance: "The month's AI allowance was used up.",
  failed: "The AI did not answer.",
}

/** Puts a block, or one place in it, in the middle of the panel. */
export function showInEmail(blockId: string, place?: string | null) {
  const block = document.querySelector(`[data-newsletter-block="${CSS.escape(blockId)}"]`)
  const row = place ? block?.querySelector(`[data-newsletter-place="${CSS.escape(place)}"]`) : null
  ;(row ?? block)?.scrollIntoView({ block: "center", behavior: "smooth" })
  return Boolean(block)
}

type ToCheckProps = {
  blocks: BroadcastBlock[]
  /** Read when the draft opened. A place taken out since is left off. */
  changes: PlaceChange[]
  banned: readonly string[]
  who: { businessName: string; address: string } | null
  withoutAi: NewsletterDetails["withoutAi"]
  /** The size of the email as it is sent, in bytes. */
  bytes: number
  writing: boolean
  /** The AI is writing or filling some of the draft, so nothing here can change it until that is in. */
  busy: boolean
  changeBlocks: (update: (blocks: BroadcastBlock[]) => BroadcastBlock[]) => void
  onFillAgain: (blockId: string) => void
  onWriteWithAi: () => void
}

/**
 * What to look at before a draft goes out (task newsletters/01, Parts 34, 42, 43,
 * 47 and 53). It is worked out from the email as it is typed, so a line goes the
 * moment it is put right, and the card goes with the last one.
 */
export function ToCheck({ blocks, changes, banned, who, withoutAi, bytes, writing, busy, changeBlocks, onFillAgain, onWriteWithAi }: ToCheckProps) {
  const places = new Map(placesIn(blocks).map((each) => [each.place.key, each]))
  const changed = changes.flatMap((change) => {
    const at = places.get(change.key)
    return at ? [{ ...change, ...at }] : []
  })
  const names = unknownNames(blocks)
  const words = bannedWordsIn(blocks, banned)
  const footer = footerProblem(blocks)
  const over = bytes - GMAIL_LIMIT
  const lines = [
    withoutAi ? (
      <CheckLine key="ai" title="Written without the AI" line={WITHOUT_AI[withoutAi]}>
        {/* Its words go on two lines in the narrowest panel rather than past the panel's edge. */}
        <Button type="button" variant="outline" size="sm" className="h-auto min-h-7 max-w-full text-left whitespace-normal" aria-disabled={busy} onClick={() => !busy && onWriteWithAi()}>
          {writing ? <Loader2Icon className="size-4 animate-spin" /> : null}
          Write it with the AI
        </Button>
      </CheckLine>
    ) : null,
    ...changed.map(({ key, what, place, blockId }) => (
      <CheckLine key={`change-${key}`} busy={busy} title={`${place.name} ${what}`} onShow={() => showInEmail(blockId, key)}>
        <LineButton onClick={() => changeBlocks((all) => withoutPlace(all, key))}>Remove</LineButton>
        <LineButton onClick={() => onFillAgain(blockId)}>Fill again</LineButton>
      </CheckLine>
    )),
    ...names.map((name) => (
      <CheckLine key={`name-${name.blockId}-${name.key ?? ""}-${name.words}`} busy={busy} title={`${name.words} matches nothing on the site`} onShow={() => showInEmail(name.blockId, name.key)}>
        <LinkName name={name} onPick={(href) => changeBlocks((all) => settleName(all, name, href))} />
        <LineButton onClick={() => changeBlocks((all) => takeWordsOut(all, name))}>Remove the name</LineButton>
        <LineButton onClick={() => changeBlocks((all) => settleName(all, name, ""))}>It&apos;s fine</LineButton>
      </CheckLine>
    )),
    ...words.map((word) => (
      <CheckLine key={`word-${word.blockId}-${word.key ?? ""}-${word.words}`} busy={busy} title={`"${word.words}" is on your banned words list`} onShow={() => showInEmail(word.blockId, word.key)}>
        <LineButton onClick={() => changeBlocks((all) => takeWordsOut(all, word))}>Take it out</LineButton>
      </CheckLine>
    )),
    over > 0 ? (
      <CheckLine key="long" title={`Too long for Gmail by ${Math.ceil(over / 1000)} KB`} line="Gmail hides the end of it behind a link. Show fewer places, or take a block out." />
    ) : null,
    who && !whoIsWriting(who) ? (
      <CheckLine key="who" title="Nobody is named as the sender" line="Add who is writing and a mailing address in Settings → Newsletters first.">
        <Button asChild variant="outline" size="sm">
          <Link to="/admin/settings/$tab" params={{ tab: "newsletters" }}>
            Open Settings
          </Link>
        </Button>
      </CheckLine>
    ) : footer && who ? (
      <CheckLine key="footer" busy={busy} title="The Footer is not finished" line={footer}>
        {blocks.some((block) => block.kind === "footer") ? <LineButton onClick={() => changeBlocks((all) => withWhoIsWriting(all, who))}>Fill it in</LineButton> : null}
      </CheckLine>
    ) : null,
  ].filter(Boolean)

  if (!lines.length) return null
  return (
    <PanelCard icon={<ClipboardCheckIcon />} storageId="newsletters-to-check" title="To check" meta={String(lines.length)}>
      <ul className="grid divide-y">{lines}</ul>
    </PanelCard>
  )
}

function CheckLine({ title, line, busy, onShow, children }: { title: string; line?: string; busy?: boolean; onShow?: () => void; children?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-2 py-2.5 text-sm first:pt-0 last:pb-0">
      <span className="flex min-w-0 items-start gap-2">
        <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" />
        <span className="grid min-w-0 gap-0.5">
          {onShow ? (
            <button type="button" className="cursor-pointer rounded-sm text-left hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" onClick={onShow}>
              {title}
            </button>
          ) : (
            title
          )}
          {line ? <span className="text-xs text-muted-foreground">{line}</span> : null}
        </span>
      </span>
      {children ? (
        <fieldset disabled={busy} className="flex min-w-0 flex-wrap gap-1.5 pl-3.5 empty:hidden">
          {children}
        </fieldset>
      ) : null}
    </li>
  )
}

const LineButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <Button type="button" variant="outline" size="sm" onClick={onClick}>
    {children}
  </Button>
)

/** "Link it": a search of the whole site, and the page picked is where the name leads. */
function LinkName({ name, onPick }: { name: MarkedWords; onPick: (href: string) => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <DropdownViews open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          Link it
        </Button>
      </PopoverTrigger>
      <DropdownViewsContent align="start" aria-label={`Link ${name.words}`}>
        <DropdownView back={false} title={`Link ${name.words}`} tip="Pick what the name should lead to." onLeave={() => setOpen(false)}>
          <PlaceSearch
            label="Find a page"
            empty="Nothing is on the site yet."
            search={searchNewsletterPages}
            onPick={(place) => {
              setOpen(false)
              onPick(place.href)
            }}
          />
        </DropdownView>
      </DropdownViewsContent>
    </DropdownViews>
  )
}
