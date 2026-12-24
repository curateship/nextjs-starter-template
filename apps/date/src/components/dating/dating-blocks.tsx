import * as React from "react"
import {
  BellRingIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  EyeOffIcon,
  HeartIcon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  Loader2Icon,
  MonitorSmartphoneIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  Trash2Icon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"

import { FoldingMenu, MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows, type SideRow } from "@/components/shared/notes/side-rows"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import type { SinceLooked } from "@/lib/api/dating/leads"
import { blockIsForApps, DATING_BLOCK_NODES, DATING_SECTIONS_NODE, type DatingSections } from "@/lib/dating/dating-page"
import { LEAD_GROUP_WORDS, LEAD_TAB_WORDS, LEAD_TABS, leadGroupCounts, leadHalves, type LeadGroup, type LeadTab } from "@/lib/dating/leads"
import { DATING_APP_WORDS, pausedWords, SECOND_LOOK_POINTS, stopReasonWords, type DatingApp, type PauseOf } from "@/lib/dating/options"
import { orderSections } from "@/lib/layout/styling-values"

import { AppMark } from "./apps"
import { appsOnPhone, appsToAdd, type AppOnDashboard } from "./phone-apps"
import { LEAD_DOT, needsWords } from "./lead-status-style"
import { newsWords, whenWords } from "./words"

/**
 * The Dating dashboard's own "/" blocks on its left page (task
 * "features/07-three-panel-design"). They keep no values of their own: the
 * dashboard hands everything down through `DatingBlocksProvider`, so the
 * blocks read the same rows the list and the right panel do. Their counts are
 * always every app's together, whichever app's tab the list is on.
 *
 * - **Dashboards**, fixed: Overview, Leads, Matches and Dates, each with its count.
 * - **Needs you**: what came while the member was away, then every lead waiting on them, each opening that lead.
 * - **Phone**: one line per paired phone, opening the Phone panel.
 * - **Apps**: every app set up, each narrowing the list to its leads, with its Pause and Delete.
 * - **Leads**: the groups, each narrowing the list in place.
 * - **Second Look** (with Facebook Dating set up): near misses, each opening its card, with Like.
 * - **My Tinder profile** (with Tinder set up): opens the member's own profile.
 */
export type DatingBlocks = {
  data: DatingDashboard
  section: LeadTab
  onPickSection: (section: LeadTab) => void
  /** Overview counts its widgets; null while that is read. */
  widgetCount: number | null
  /** The rows of each list section, as the list would show them unfiltered. */
  sectionCounts: Record<Exclude<LeadTab, "overview">, number>
  /** Null while they are read. */
  sections: DatingSections | null
  onHiddenSectionsChange: (hidden: Exclude<LeadTab, "overview">[]) => void
  onSectionOrderChange: (order: string[]) => void
  group: LeadGroup | undefined
  onGroup: (group: LeadGroup) => void
  /** The app the list is narrowed to, by its tab or its row here. */
  app: DatingApp | undefined
  onPickApp: (app: DatingApp) => void
  onAddApp: () => void
  onDeleteApp: (app: DatingApp) => void
  /** Pause and Resume, of one app or of everything. Pause asks until when first. */
  onPause: (what: PauseOf, paused: boolean) => void
  /** What the right panel shows: a lead's id, `phone` or `me`. */
  openId: string | undefined
  onOpen: (id: string) => void
  busy: string | null
  onSecondLookLike: (cardId: string) => void
  /** What came while the member was away, or null. */
  news: SinceLooked | null
}

const DatingBlocksContext = React.createContext<DatingBlocks | null>(null)

export const DatingBlocksProvider = DatingBlocksContext.Provider

function useDatingBlocks(): DatingBlocks | null {
  return React.useContext(DatingBlocksContext)
}

/** What a block says away from the Dating dashboard, where it has nothing to read. */
function Elsewhere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Dating dashboard.</p>
}

/** The groups the Leads block lists, in the order a lead needs the member. */
const GROUPS: LeadGroup[] = ["waiting", "new", "liked", "matched", "chatting", "date", "dated"]

/**
 * The fixed Dashboards block: Overview, Leads, Matches and Dates (task
 * "features/07-three-panel-design": the middle header's tabs became these
 * rows). Its ⋮ hides or shows each row and drags them into a new order, as
 * every Dashboards block does (Tyler, 11 Nov 2026: "add this same feature for
 * all apps that has dashboards block"). Overview stays first.
 */
export function DatingSectionsBlock() {
  const blocks = useDatingBlocks()
  const hidden = blocks?.sections?.hidden ?? []
  const change = blocks?.onHiddenSectionsChange
  const ordered = orderSections(LEAD_TABS, blocks?.sections?.order)
  useBlockMenu(
    change
      ? ordered
          .filter((tab): tab is Exclude<LeadTab, "overview"> => tab !== "overview")
          .map((tab) => {
            const isHidden = hidden.includes(tab)
            return {
              label: LEAD_TAB_WORDS[tab],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${LEAD_TAB_WORDS[tab]}`,
              muted: isHidden,
              keepOpen: true,
              end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
              sortKey: tab,
              onSelect: () => change(isHidden ? hidden.filter((other) => other !== tab) : [...hidden, tab]),
            }
          })
      : undefined,
    blocks?.onSectionOrderChange
  )
  if (!blocks) return <Elsewhere />
  return (
    <DashboardsRows
      current={blocks.section}
      onPick={blocks.onPickSection}
      sections={ordered
        .filter((tab) => tab === blocks.section || tab === "overview" || !(hidden as string[]).includes(tab))
        .map((tab) => ({
          key: tab,
          label: LEAD_TAB_WORDS[tab],
          value:
            tab === "overview"
              ? blocks.widgetCount === null
                ? undefined
                : blocks.widgetCount.toLocaleString()
              : blocks.sectionCounts[tab].toLocaleString(),
        }))}
    />
  )
}

/**
 * Needs you: every lead waiting on the member (part 3), the same rule as the
 * list's Waiting on you, because the list's Needs column only shows once the
 * middle is wide. With two apps set up each row starts with its app's mark.
 * Five, then "Show all". After 30 minutes away, one line above them says what
 * came since (part 26 of "features/10"): his rule is no notices anywhere, so
 * the dashboard is where news arrives. It is gone on the next visit.
 */
export function NeedsYouBlock() {
  const blocks = useDatingBlocks()
  const waiting = blocks ? blocks.data.leads.filter((lead) => lead.waiting !== null && lead.status !== "over") : []
  useBlockCount(blocks ? waiting.length : undefined)
  if (!blocks) return <Elsewhere />
  const rows: SideRow[] = waiting.map((lead) => {
    const needs = needsWords(lead)
    return {
      key: lead.id,
      name:
        blocks.data.apps.length > 1 ? (
          <span className="flex min-w-0 items-center gap-1">
            {lead.apps.map((app) => (
              <AppMark key={app} app={app} />
            ))}
            <span className="truncate">{lead.name}</span>
          </span>
        ) : (
          lead.name
        ),
      line: needs?.short,
      dot: needs?.urgent ? "bg-red-500" : LEAD_DOT.waiting,
      picked: blocks.openId === lead.id,
      onPress: () => blocks.onOpen(lead.id),
    }
  })
  return (
    <>
      {blocks.news ? <p className="px-4 pt-2 text-xs leading-relaxed text-muted-foreground">{newsWords(blocks.news)}</p> : null}
      <SideRows rows={rows} empty="Nobody is waiting on you." />
    </>
  )
}

/** A phone's one line: here or away, the app swiping on it, or the screen that stopped one. */
function phoneLine(data: DatingDashboard, phone: DatingDashboard["phones"][number]): { line: string; dot: string } {
  const apps = appsOnPhone(data, phone.id)
  const stopped = apps.find((app) => app.stopped)
  if (stopped?.stopped) return { line: `Stopped: ${stopReasonWords(stopped.stopped.reason, stopped.app)}`, dot: "bg-red-500" }
  const where = phone.here ? "Here" : phone.lastSeenAt ? `Away since ${whenWords(phone.lastSeenAt)}` : "Not heard from"
  // Today's swipes against the limit, now that Today is a widget on Overview.
  const swiping = apps.filter((app) => app.running).map((app) => `swiping ${DATING_APP_WORDS[app.app].name}, ${app.hour.swipesToday} of ${app.rules.swipesPerDay}`)
  return { line: [where, ...swiping].join(", "), dot: phone.here ? "bg-emerald-500" : "bg-muted-foreground/50" }
}

/** What is paused, in words, with its own Resume: everything, or each app paused by itself. */
function PausedLines({ blocks }: { blocks: DatingBlocks }) {
  const { data } = blocks
  const paused: Array<{ what: PauseOf; until: string }> = data.everythingPaused
    ? [{ what: "everything", until: data.everythingPausedUntil }]
    : data.apps.filter((app) => app.paused).map((app) => ({ what: app.app, until: app.pausedUntil }))
  return paused.map(({ what, until }) => (
    // The button drops under the words in a narrow panel, where beside them it left room for one letter a line.
    <div key={what} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1 text-sm">
      <span className="min-w-0 grow basis-32 text-muted-foreground">{pausedWords(what, until)}</span>
      <Button type="button" variant="outline" size="xs" disabled={blocks.busy === `pause:${what}`} onClick={() => blocks.onPause(what, false)}>
        {blocks.busy === `pause:${what}` ? <Loader2Icon className="animate-spin" /> : <RotateCcwIcon />}
        {what === "everything" ? "Resume everything" : "Resume"}
      </Button>
    </div>
  ))
}

/** The phones: a row each, all opening the Phone panel, and under them what is paused with its Resume. */
export function PhoneBlock() {
  const blocks = useDatingBlocks()
  if (!blocks) return <Elsewhere />
  const { data } = blocks
  const press = { picked: blocks.openId === "phone", onPress: () => blocks.onOpen("phone") }
  const rows: SideRow[] = data.phones.filter((phone) => phone.paired).map((phone) => ({ key: phone.id, name: phone.name, ...phoneLine(data, phone), ...press }))
  if (!rows.length) rows.push({ key: "none", name: "No phone paired", line: "Click to pair one", dot: "bg-muted-foreground/50", ...press })
  return <SideRows rows={rows} empty="" after={<PausedLines blocks={blocks} />} />
}

/** An app's ⋮: Pause or Resume, then Delete in red, which asks first. */
function AppRowMenu({ blocks, app }: { blocks: DatingBlocks; app: AppOnDashboard }) {
  const [open, setOpen] = React.useState(false)
  const name = DATING_APP_WORDS[app.app].name
  const run = (work: () => void) => {
    setOpen(false)
    work()
  }
  const busy = blocks.busy === `pause:${app.app}`
  return (
    <FoldingMenu
      label={`More for ${name}`}
      fit
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`More for ${name}`} className="text-muted-foreground" disabled={busy}>
          {busy ? <Loader2Icon className="animate-spin" /> : <EllipsisVerticalIcon />}
        </Button>
      }
    >
      <MenuAction icon={app.paused ? <PlayIcon /> : <PauseIcon />} onClick={() => run(() => blocks.onPause(app.app, !app.paused))}>
        {app.paused ? "Resume" : "Pause"}
      </MenuAction>
      <MenuLine />
      <MenuAction icon={<Trash2Icon />} destructive onClick={() => run(() => blocks.onDeleteApp(app.app))}>
        Delete
      </MenuAction>
    </FoldingMenu>
  )
}

/**
 * Apps (Tyler, 23 Dec 2026: "It becomes an Apps block"): each app set up, how
 * many leads wait on the member there, and Paused while it is. A click narrows
 * the list to the app, the same as its tab, and again lets go; from Overview
 * it opens Leads narrowed. Add an app is under them while there is one to add.
 */
export function AppsBlock() {
  const blocks = useDatingBlocks()
  useBlockCount(blocks?.data.apps.length)
  if (!blocks) return <Elsewhere />
  const { data } = blocks
  const waiting = (app: DatingApp) => data.leads.filter((lead) => leadHalves(lead).some((half) => half.app === app && half.waiting !== null && half.status !== "over")).length
  const rows: SideRow[] = data.apps.map((app) => {
    const count = waiting(app.app)
    return {
      key: app.app,
      name: DATING_APP_WORDS[app.app].name,
      line: app.paused || data.everythingPaused ? "Paused" : undefined,
      value: count ? String(count) : undefined,
      // With one app every list is that app's.
      picked: blocks.section !== "overview" && (blocks.app === app.app || data.apps.length === 1),
      onPress: () => blocks.onPickApp(app.app),
      menu: <AppRowMenu blocks={blocks} app={app} />,
    }
  })
  return (
    <SideRows
      rows={rows}
      empty="No app yet."
      showAll
      after={
        appsToAdd(data).length ? (
          <Button type="button" variant="ghost" size="sm" className="gap-1 justify-self-start px-1.5" onClick={blocks.onAddApp}>
            <PlusIcon /> Add an app
          </Button>
        ) : null
      }
    />
  )
}

/**
 * The lead groups, each with its dot and count. On a list it narrows the list
 * in place, keeping the other filters; on Overview it opens Leads narrowed.
 * Pressing the picked one again lets go. Over leads are left out of the count.
 */
export function LeadsBlock() {
  const blocks = useDatingBlocks()
  const live = blocks ? blocks.data.leads.filter((lead) => lead.status !== "over").length : undefined
  useBlockCount(live)
  if (!blocks) return <Elsewhere />
  const counts = leadGroupCounts(blocks.data.leads)
  const rows: SideRow[] = GROUPS.map((group) => ({
    key: group,
    name: LEAD_GROUP_WORDS[group],
    dot: LEAD_DOT[group],
    value: counts[group].toLocaleString(),
    picked: blocks.section !== "overview" && blocks.group === group,
    onPress: () => blocks.onGroup(group),
  }))
  return <SideRows rows={rows} empty="" showAll />
}

/**
 * Second Look, Facebook Dating's own (part 14 of "facebook/01"): the cards
 * the AI passed there by a few points. A row opens the card on the right, so
 * the photos come before the like (part 10); Like on the row has the phone
 * like them on Facebook's Second Look.
 */
export function SecondLookBlock() {
  const blocks = useDatingBlocks()
  const facebook = blocks?.data.apps.find((app) => app.app === "facebook")
  useBlockCount(facebook ? blocks?.data.secondLook.length : undefined)
  if (!blocks) return <Elsewhere />
  if (!facebook) return <p className="p-3 text-sm text-muted-foreground">Second Look is Facebook Dating's, which is not set up.</p>
  const rows: SideRow[] = blocks.data.secondLook.map((card) => {
    const busy = blocks.busy === `second-look:${card.id}`
    return {
      key: card.id,
      name: card.age ? `${card.name}, ${card.age}` : card.name,
      value: String(card.score),
      picked: blocks.openId === card.id,
      onPress: () => blocks.onOpen(card.id),
      // A sample has no heart here: nothing about it reaches a phone, and the row has no room to say so. Its card's foot does.
      menu: card.sample ? undefined : (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Like ${card.name}`}
              disabled={busy}
              onClick={() => blocks.onSecondLookLike(card.id)}
            >
              {busy ? <Loader2Icon className="animate-spin" /> : <HeartIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Like</TooltipContent>
        </Tooltip>
      ),
    }
  })
  return (
    <SideRows
      rows={rows}
      empty="No near misses in the last two weeks."
      after={
        <p className="px-2.5 pt-1 text-xs text-muted-foreground">
          Cards the AI passed by {SECOND_LOOK_POINTS} points or fewer under your line of {facebook.rules.likeAbove}. Nothing is liked until you click Like.
        </p>
      }
    />
  )
}

/** My Tinder profile: the member's own, as the phone last read it, opened in the right panel. */
function MyProfileBlock() {
  const blocks = useDatingBlocks()
  if (!blocks) return <Elsewhere />
  const { data } = blocks
  if (!data.apps.some((app) => app.app === "tinder")) return <p className="p-3 text-sm text-muted-foreground">Tinder is not set up.</p>
  const rows: SideRow[] = [
    {
      key: "me",
      name: "Your Tinder profile",
      line: data.own ? `Read ${whenWords(data.own.readAt)}${data.own.review ? ", with suggestions" : ""}` : "Not read yet",
      picked: blocks.openId === "me",
      onPress: () => blocks.onOpen("me"),
    },
  ]
  return <SideRows rows={rows} empty="" />
}

type BlockSpec = { key: string; label: string; icon: LucideIcon; node: string; Draw: () => React.ReactNode }

const made = new Map<string, readonly AppBlock[]>()

/**
 * The page's own blocks, made once for each set of apps: the Dashboards
 * block, fixed and never in the "/" list, then the rest. A block about one
 * app is offered while that app is set up.
 */
export function datingBlocks(apps: readonly DatingApp[]): readonly AppBlock[] {
  const known = made.get(apps.join())
  if (known) return known
  const specs: BlockSpec[] = [
    { key: "needs-you", label: "Needs you", icon: BellRingIcon, node: DATING_BLOCK_NODES.needsYou, Draw: NeedsYouBlock },
    { key: "phone", label: "Phone", icon: MonitorSmartphoneIcon, node: DATING_BLOCK_NODES.phone, Draw: PhoneBlock },
    { key: "apps", label: "Apps", icon: LayoutGridIcon, node: DATING_BLOCK_NODES.apps, Draw: AppsBlock },
    { key: "leads", label: "Leads", icon: HeartIcon, node: DATING_BLOCK_NODES.leads, Draw: LeadsBlock },
    { key: "second-look", label: "Second Look", icon: RotateCcwIcon, node: DATING_BLOCK_NODES.secondLook, Draw: SecondLookBlock },
    { key: "my-profile", label: "My Tinder profile", icon: UserRoundIcon, node: DATING_BLOCK_NODES.myProfile, Draw: MyProfileBlock },
  ]
  const blocks: AppBlock[] = [
    {
      key: "sections",
      label: "Dashboards",
      icon: LayoutDashboardIcon,
      node: DATING_SECTIONS_NODE,
      extension: keepOnPage(
        blockNode(
          DATING_SECTIONS_NODE,
          {},
          blockView({ kind: "dating-sections", title: "Dashboards", icon: <LayoutDashboardIcon />, Draw: DatingSectionsBlock, fixed: true })
        )
      ),
      offered: false,
    },
    ...specs.map((spec) => {
      const Icon = spec.icon
      return {
        key: spec.key,
        label: spec.label,
        icon: spec.icon,
        node: spec.node,
        extension: blockNode(spec.node, {}, blockView({ kind: `dating-${spec.key}`, title: spec.label, icon: <Icon />, Draw: spec.Draw })),
        offered: blockIsForApps(spec.node, apps),
      }
    }),
  ]
  made.set(apps.join(), blocks)
  return blocks
}
