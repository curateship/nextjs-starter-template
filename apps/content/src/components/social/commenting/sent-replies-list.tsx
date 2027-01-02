import type * as React from "react"
import {
  AlertTriangleIcon,
  CalendarIcon,
  ExternalLinkIcon,
  EyeIcon,
  FolderIcon,
  HistoryIcon,
  InfoIcon,
  MessageSquareTextIcon,
  SettingsIcon,
  RefreshCwIcon,
  ReplyIcon,
  TagIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { askAction } from "@/components/content-app/ask-action"
import { InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PROPERTY_LINK, PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordTabs } from "@/components/shared/record-tabs"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel } from "@/components/shared/status-label"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { type CommentingDef, type SentRow, sentStatus, similarWords } from "@/components/social/commenting/commenting-types"
import { EditWordsForm } from "@/components/social/commenting/edit-words-form"
import { figureKey, figureWords } from "@/components/social/commenting/posts-list"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { useEveryProject } from "@/components/social/project-names"
import { ErrorRow } from "@/components/ui/error-row"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { toAnswerText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How many one Check again reads, as every network's server takes. */
const CHECKS_PER_CLICK = 50

const nameOf = (row: { title: string }) => row.title
const directionFor = (column: string) => (["post", "project", "account", "state"].includes(column) ? "asc" : "desc")

type Def<Box> = Pick<
  CommentingDef<never, never, Box>,
  "network" | "name" | "reply" | "sentFigures" | "describeError" | "check" | "edit" | "lengthOf" | "remove" | "deal" | "sentActions" | "SentLines" | "AnswerBox"
>

/**
 * What went out from X, LinkedIn or Medium, and what did not, in the one shape
 * Reddit's Sent has (`comments/sent-list.tsx`): the list, and on the right the
 * words, what became of them, and the replies under them with a box to answer
 * each.
 */
export function SentRepliesList<Box extends object>({
  def,
  failed,
  rows,
  loading,
  error,
  onRetry,
  search,
  frame,
  windows,
  header,
  work,
  onChanged,
}: {
  def: Def<Box>
  /** The ones that did not go out, in place of the ones that did. */
  failed: boolean
  rows: SentRow<Box>[]
  loading: boolean
  error: string | null
  onRetry: () => void
  search: { q?: string; open?: string; page?: number; size?: number }
  frame: CrmFrame
  windows: React.ReactNode
  header: Pick<React.ComponentProps<typeof PageList>, "tabs" | "filter" | "view" | "primary" | "menuItems" | "notice">
  work: RecordWork
  onChanged: () => Promise<void>
}) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const key = `content-${def.network}-${failed ? "failed" : "sent"}`
  const figures = failed ? [] : def.sentFigures
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<string>(
    key,
    ["post", "project", "account", "sent", "state", ...def.sentFigures.map((figure) => figureKey(figure.label))],
    { sort: "sent", direction: "desc" },
    directionFor
  )
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const found = sortRows(
    rows.filter((row) => !needle || `${row.title}\n${row.text}\n${row.target.value}\n${row.account ?? ""}\n${row.lastError}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      post: (row: SentRow<Box>) => row.title.toLowerCase(),
      project: (row: SentRow<Box>) => row.projectName.toLowerCase(),
      account: (row: SentRow<Box>) => row.account?.toLowerCase() ?? "~",
      sent: (row: SentRow<Box>) => new Date(row.sentAt).getTime(),
      state: (row: SentRow<Box>) => sentStatus(row, def.name).label,
      ...Object.fromEntries(figures.map((figure, index) => [figureKey(figure.label), (row: SentRow<Box>) => row.figures[index] ?? -1])),
    }
  )
  const openRow = rows.find((row) => row.id === search.open) ?? null
  const noun = failed ? { one: "failure", many: "failures" } : def.reply
  const { list, shown, pager } = useLocalList({
    noun,
    rows: found,
    nameOf,
    search,
    known: loading || openRow !== null,
    filterKey: `${key}|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: def.describeError,
  })

  const checkable = (row: SentRow<Box> | undefined) => Boolean(row && row.status === "posted" && !row.deletedAt)
  const bulkCheck: RecordAction = {
    tick: "check",
    label: "Check again",
    short: "Check",
    icon: RefreshCwIcon,
    act: () =>
      void work.run(() =>
        list.changeMany(
          list.ticked,
          async () => {
            const can = list.ticked.filter((id) => checkable(rows.find((row) => row.id === id)))
            const now = can.slice(0, CHECKS_PER_CLICK)
            if (now.length) await def.check(now)
            return {
              done: now,
              same: [],
              kept: [
                ...list.ticked.filter((id) => !can.includes(id)).map((id) => ({ id, reason: "it is not up" })),
                ...can.slice(CHECKS_PER_CLICK).map((id) => ({ id, reason: `${CHECKS_PER_CLICK} go at a time` })),
              ],
            }
          },
          { could: "could not be checked" }
        )
      ),
  }
  const dismiss = (ids: readonly string[]): RecordAction => ({
    tick: "dismiss",
    label: "Dismiss",
    icon: XIcon,
    act: () =>
      void work.run(() =>
        list.changeMany(
          ids,
          async () => {
            const done: string[] = []
            const kept: { id: string; reason: string }[] = []
            for (const id of ids) {
              try {
                await def.deal(id, "dismiss")
                done.push(id)
              } catch (problem) {
                kept.push({ id, reason: def.describeError(problem) })
              }
            }
            return { done, same: [], kept }
          },
          { leave: true, could: "could not be dismissed" }
        )
      ),
  })
  const actionsOf = (row: SentRow<Box>) => sentRowActions({ def, row, work, dismiss: dismiss([row.id]) })
  const title = failed ? "Failure" : `Your ${def.reply.one}`

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<SentRow<Box>, string>
        {...header}
        name={key}
        list={list}
        rows={shown}
        search={{ value: q, label: `Search these ${noun.many} by their words, post or account` }}
        notice={failed ? "These did not go out. Nothing is sent again until you click Try again." : header.notice}
        main={{
          key: "post",
          label: failed ? "Failed" : `Your ${def.reply.one} on`,
          cell: (row) => ({
            name: row.title,
            line: (
              <>
                <span className="@lg:hidden">{[everyProject ? row.projectName : null, row.account, toAnswerText(row.toAnswer)].filter(Boolean).join(" · ")}</span>
                <span className="hidden @lg:inline">{row.text || "No words were saved."}</span>
              </>
            ),
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project", label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (row: SentRow<Box>) => <span className="block truncate">{row.projectName}</span> }]
            : []),
          { key: "account", label: "Account", className: "hidden md:hidden @2xl:table-cell", cellClassName: "max-w-32", cell: (row) => <span className="block truncate">{row.account ?? "Account gone"}</span> },
          { key: "sent", label: failed ? "When" : "Sent", className: "hidden md:hidden @2xl:table-cell", cell: (row) => <When at={row.sentAt} /> },
          ...figures.map((figure, index) => ({
            key: figureKey(figure.label),
            label: figure.label,
            className: index ? "hidden md:hidden @5xl:table-cell" : "hidden md:hidden @3xl:table-cell",
            cellClassName: "tabular-nums",
            cell: (row: SentRow<Box>) => figureWords(row.figures[index]),
          })),
          {
            key: "state",
            label: failed ? "Why" : "Status",
            cellClassName: failed ? "max-w-72" : undefined,
            cell: (row) => {
              const status = sentStatus(row, def.name)
              return (
                <span className="flex min-w-0 items-center gap-2">
                  <StatusLabel tone={status.tone}>{status.label}</StatusLabel>
                  {failed && row.lastError ? (
                    <Hint label={row.lastError}>
                      <span className="hidden min-w-0 truncate text-muted-foreground @2xl:inline">{row.lastError}</span>
                    </Hint>
                  ) : row.toAnswer ? (
                    <span className="hidden whitespace-nowrap text-muted-foreground @2xl:inline">{toAnswerText(row.toAnswer)}</span>
                  ) : null}
                </span>
              )
            },
          },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        rowIcons={failed ? ["again"] : []}
        bulk={{ actions: failed ? [dismiss(list.ticked)] : [bulkCheck] }}
        instead={error ? <ErrorRow message={`The ${noun.many} could not be read. ${error}`} onRetry={onRetry} className="p-4" /> : undefined}
        empty={
          loading ? null : needle && rows.length ? (
            <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>{failed ? "Nothing failed. Everything you sent went out." : `No ${def.reply.many} sent yet. Write one on To look at and it shows here.`}</InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: failed ? "Failure" : def.reply.one[0].toUpperCase() + def.reply.one.slice(1),
      showLabel: failed ? "Show the failure" : `Show your ${def.reply.one}`,
      content: openRow ? (
        <SentRecord key={openRow.id} def={def} row={openRow} work={work} actions={actionsOf(openRow)} onChanged={onChanged} />
      ) : loading ? null : (
        <EmptyRecord
          title={title}
          icon={failed ? <AlertTriangleIcon aria-hidden /> : <NetworkIcon network={def.network} />}
          line={needle && rows.length ? NO_MATCH_LINE : failed ? "What does not go out opens here, with its words and the reason." : `A ${def.reply.one} you sent opens here, with the replies under it.`}
          hideLabel={failed ? "Hide the failure" : `Hide your ${def.reply.one}`}
        />
      ),
    },
  })
}

/** What can be done to one reply of ours, from its row and its record. */
function sentRowActions<Box extends object>({ def, row, work, dismiss }: { def: Def<Box>; row: SentRow<Box>; work: RecordWork; dismiss: RecordAction }): RecordAction[] {
  const warn = (answer: unknown) => {
    const words = similarWords(answer)
    if (words) toast.warning(words)
  }
  const page = row.url || row.target.url
  const open: RecordAction[] = page
    ? [{ tick: "open", label: row.url || row.status !== "failed" ? `Open on ${def.name}` : `Open the post on ${def.name}`, short: "Open", icon: ExternalLinkIcon, href: page }]
    : []
  if (row.status === "failed") {
    return [
      ...(row.canRetry ? [{ tick: "again", label: "Try again", icon: RefreshCwIcon, primary: true, act: () => work.act(row.id, async () => warn(await def.deal(row.id, "retry"))) }] : []),
      ...open,
      dismiss,
    ]
  }
  const { editLimit } = row
  return [
    ...(row.status === "posted" && !row.deletedAt ? [{ tick: "check", label: "Check again", short: "Check", icon: RefreshCwIcon, primary: true, act: () => work.act(row.id, () => def.check([row.id])) }] : []),
    ...open,
    ...(def.sentActions?.(row, work) ?? []),
    ...(editLimit === null
      ? []
      : [
          {
            tick: "edit",
            label: "Edit",
            icon: SettingsIcon,
            view: (dropdown: Parameters<NonNullable<RecordAction["view"]>>[0]) => (
              <EditWordsForm
                {...dropdown}
                words={row.text}
                title={`Edit your ${def.reply.one}`}
                label={`The ${def.reply.one}`}
                tip={`${row.account ?? "The account"} types the new words over the old ones on ${def.name}.`}
                limit={editLimit}
                lengthOf={def.lengthOf}
                onSave={async (text) => {
                  try {
                    warn(await work.work(row.id, () => def.edit(row.id, text)))
                    return true
                  } catch (problem) {
                    showErrorToast(def.describeError(problem))
                    return false
                  }
                }}
              />
            ),
          },
        ]),
    ...(row.canDelete
      ? [
          askAction({
            tick: "delete",
            label: `Delete from ${def.name}`,
            short: "Delete",
            icon: Trash2Icon,
            destructive: true,
            title: `Delete this ${def.reply.one} from ${def.name}?`,
            description: `${row.account ?? "The account"} deletes your ${def.reply.one} on "${row.title}", looking before and after, which can't be undone. Content keeps its record here, marked deleted by you.`,
            confirmLabel: `Delete ${def.reply.one}`,
            describeError: def.describeError,
            work: () => work.work(row.id, () => def.remove(row.id)),
          }),
        ]
      : []),
  ]
}

function SentRecord<Box extends object>({ def, row, work, actions, onChanged }: { def: Def<Box>; row: SentRow<Box>; work: RecordWork; actions: RecordAction[]; onChanged: () => Promise<void> }) {
  const everyProject = useEveryProject()
  const status = sentStatus(row, def.name)
  const failed = row.status === "failed"
  const { AnswerBox, SentLines } = def
  return (
    <RecordFrame
      avatar={failed ? <AlertTriangleIcon aria-hidden /> : <NetworkIcon network={def.network} />}
      title={row.title}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      hideLabel={failed ? "Hide the failure" : `Hide your ${def.reply.one}`}
      body={
        <>
          {failed && row.mayHaveLanded ? (
            <RecordNotice>
              {row.canRetry
                ? `It may be on ${def.name} anyway. Try again looks for it there first, and never sends it twice.`
                : `This went from a phone and may already be on ${def.name}, so it is not sent again. Open the post and look, then dismiss it.`}
            </RecordNotice>
          ) : null}
          {status.label === "Gone" ? <RecordNotice>It was not there when Content last looked.</RecordNotice> : null}
          {row.similarTo ? <RecordNotice>{row.similarTo}</RecordNotice> : null}
          <RecordDetails storageId="content-sent-comment-details">
            <PropertyRows>
              {everyProject ? <PropertyFact icon={<FolderIcon />} label="Project" value={row.projectName} /> : null}
              <PropertyFact icon={<TagIcon />} label="What" value={row.kind} />
              <PropertyFact
                icon={<ReplyIcon />}
                label={row.target.label}
                value={
                  row.target.url ? (
                    <a href={row.target.url} target="_blank" rel="noreferrer" className={PROPERTY_LINK}>
                      {row.target.value}
                    </a>
                  ) : (
                    row.target.value
                  )
                }
              />
              <PropertyFact icon={<UserIcon />} label="Account" value={row.account ?? "Account gone"} tone={row.account ? "plain" : "empty"} />
              {row.facts.map((fact) => (
                <PropertyFact key={fact.label} icon={<InfoIcon />} label={fact.label} value={fact.value} tip={fact.value} />
              ))}
              <PropertyFact icon={<CalendarIcon />} label={failed ? "Failed" : "Sent"} value={<PropertyDate value={row.sentAt} time />} />
              {failed
                ? null
                : def.sentFigures.map((figure, index) => {
                    const value = row.figures[index]
                    return <PropertyFact key={figure.label} icon={<figure.icon />} label={figure.label} value={figureWords(value)} tone={value === null || value === undefined ? "empty" : "plain"} />
                  })}
              {failed ? null : (
                <PropertyFact icon={<EyeIcon />} label="Last check" value={row.checkedAt ? <PropertyDate value={row.checkedAt} time /> : "Never"} tone={row.checkedAt ? "plain" : "empty"} />
              )}
              {SentLines ? <SentLines row={row} work={work} /> : null}
              {row.editedAt ? <PropertyFact icon={<HistoryIcon />} label="Last edited" value={<PropertyDate value={row.editedAt} time />} /> : null}
              {/* The reason is a fact about the failure, so it is a line of Details, read whole. */}
              {failed && row.lastError ? (
                <PropertyLong icon={<AlertTriangleIcon />} label="Why">
                  {row.lastError}
                </PropertyLong>
              ) : null}
            </PropertyRows>
          </RecordDetails>
          {/* The words and what they answer are one block, a tab each. With nothing answered there is no row of tabs. */}
          <RecordTabs
            icon={<MessageSquareTextIcon />}
            storageId="content-sent-comment-words"
            title={failed ? "The words tried" : `Your ${def.reply.one}`}
            tabs={[
              { key: "words", name: "Words", lines: <p className="text-sm whitespace-pre-wrap wrap-anywhere">{row.text || "No words were saved."}</p> },
              row.target.words
                ? { key: "target", name: "What it answers", lines: <p className="text-sm whitespace-pre-wrap wrap-anywhere text-muted-foreground">{row.target.words}</p> }
                : null,
            ]}
          />
          {failed ? null : (
            <PanelCard icon={<ReplyIcon />} storageId="content-sent-comment-replies" title="Replies under it" meta={toAnswerText(row.toAnswer) ?? undefined}>
              {row.answers === null ? (
                <p className="text-sm text-muted-foreground">Not read yet. Click Check again to read them.</p>
              ) : row.answers.length ? (
                <div className="grid gap-3">
                  {row.answers.map((answer) => (answer.box ? <AnswerBox key={answer.id} {...answer.box} onChanged={onChanged} /> : null))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Nobody has replied yet.</p>
              )}
            </PanelCard>
          )}
        </>
      }
      footer={<RecordFooter kind={failed ? "content-failed-comment" : "content-sent-comment"} defaults={failed ? ["again", "dismiss"] : ["check", "open"]} label={failed ? "More for this failure" : `More for this ${def.reply.one}`} actions={actions} />}
    />
  )
}
