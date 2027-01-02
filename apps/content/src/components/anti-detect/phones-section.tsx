import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  EraserIcon,
  FlaskConicalIcon,
  HeartPulseIcon,
  LinkIcon,
  MaximizeIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  ServerIcon,
  SmartphoneIcon,
} from "lucide-react"

import { When } from "@/components/content-app/when"
import type { RackWindows } from "@/components/anti-detect/rack-blocks"
import { askAction } from "@/components/content-app/ask-action"
import { bulkSorting } from "@/components/content-app/bulk-sorting"
import { copyText } from "@/components/content-app/copy-text"
import { DroppingBadges, NAME_ROOM } from "@/components/content-app/dropping-badges"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { groupOptions, useListFilters } from "@/components/content-app/list-filters"
import { useLocalList } from "@/components/content-app/local-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmWideRow } from "@/components/crm/crm-table"
import { NewPhoneDropdown } from "@/components/phones/new-phone-dropdown"
import { PhoneGraphic } from "@/components/phones/phone-graphic"
import { PhonePanel } from "@/components/phones/phone-panel"
import { PhoneScreenDialog } from "@/components/phones/phone-screen-dialog"
import { RackTabPanel, RackTabs } from "@/components/phones/rack-tabs"
import { ResumeRackDialog } from "@/components/phones/resume-rack-dialog"
import { SelfTestDialog } from "@/components/phones/self-test-dialog"
import { SelectedMenuRow } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { Badge } from "@/components/ui/badge"
import { ErrorRow } from "@/components/ui/error-row"
import { NO_GROUP, type AntiDetectSearch } from "@/lib/anti-detect/search"
import {
  changePhones,
  getPhoneErrorMessage,
  loadPhonesPage,
  pauseRack,
  runPhoneAction,
  runSetupCheck,
  wipePhone,
  type BulkPhoneAction,
  type PhoneRecord,
  type PhonesPage,
} from "@/lib/api/phones/phones"
import { saveTestPhone } from "@/lib/api/phones/settings"
import { bannedOnWords } from "@/lib/bans/options"
import { LABEL_DOT } from "@/lib/browser/sorting"
import { signedInWords } from "@/lib/browser/wording"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { PHONE_KIND_WORDS, PHONE_KINDS, PHONE_STATUS_WORDS, systemWords } from "@/lib/phones/options"
import { carrierOf, rackRows } from "@/lib/phones/rack-rows"
import { EVERY_RACK, keptRackFilters, PHONE_STATUS_FILTERS, RACK_VIEW_KIND, readRackFilters, type RackSearch } from "@/lib/phones/rack-search"
import { appVersionWords, connectionWords, phoneStatus, setupWarning } from "@/lib/phones/wording"
import { savedViewScreen } from "@/lib/saved-views"
import { NETWORK_NAMES, NETWORKS } from "@/lib/social/networks"

const COLUMNS = ["phone", "status", "account", "carrier", "banned", "apps", "seen"] as const
type Column = (typeof COLUMNS)[number]

const NOUN = { one: "phone", many: "phones" }

/** The racks check in every 15 seconds, so the phones are read again every 10 while the list is in view. */
const REFRESH_MS = 10_000

/** The phones a Rack filter and a picked project leave: one rack's, the ones on no rack, or every one. */
export function phonesInView(page: Pick<PhonesPage, "phones">, rack: string | undefined, projectPhones: ReadonlySet<string> | null): PhoneRecord[] {
  return page.phones.filter(
    (phone) =>
      (!rack || (rack === NO_GROUP ? !phone.rackId : phone.rackId === rack)) && (!projectPhones || projectPhones.has(phone.id))
  )
}

/** The dashboard's address as the phones list reads it: the phone kind is `phoneKind` here, since Bans has `kind`. */
function rackSearchOf({ phoneKind, ...search }: Record<string, unknown>): RackSearch {
  return { ...readRackFilters({ ...search, kind: phoneKind }), project: undefined }
}

/** What a view on the phones keeps, in the names it has always been saved under. */
const viewOf = (search: Record<string, unknown>) => keptRackFilters(rackSearchOf(search))

/** A kept view as the address has it. The Projects block has taken the place of its project. */
function searchOfView(values: Record<string, unknown>): Record<string, unknown> {
  const { kind, project: _project, ...rest } = keptRackFilters(values)
  return { ...rest, ...(kind ? { phoneKind: kind } : {}) }
}

/**
 * The Anti Detect dashboard's Phones (Tyler, 12 Nov 2026: "I dont think a
 * rack needs its own dashboard. The racks dashboard should list all the
 * phones and the phones can just be filtered by rack tags"), in the shared
 * list (`RecordsList`).
 *
 * - **Middle:** every phone on every rack, in the order of their shelf slots
 *   until a heading is clicked. The Racks block on the left picks one rack
 *   (`?rack=`, or No rack), and then its Shelf, Wall, Jobs and Log tabs show
 *   too (`RackTabPanel`). Saved views belong to the picked rack, or to every
 *   phone. The ⋮ holds New rack, Pause or Resume every rack, and Self-test.
 * - **Right:** the open phone with its live screen (`PhonePanel`).
 * - The Projects block narrows the list to the phones a project's accounts
 *   are on.
 */
export function PhonesSection({
  initial,
  search,
  projectPhones,
  rackWindows,
  creating,
  onCreating,
  frame,
}: {
  initial: PhonesPage
  search: AntiDetectSearch
  /** The phones a picked project's accounts are on, or null with no project picked. */
  projectPhones: ReadonlySet<string> | null
  rackWindows: RackWindows
  /** New phone's form, which the left panel's + opens too. */
  creating: boolean
  onCreating: (open: boolean) => void
  frame: CrmFrame
}) {
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  // Its own copy, read again every 10 seconds; a new read of the route replaces it.
  const [page, setPage] = useSyncedDraft(initial)
  const [error, setError] = React.useState<string | null>(null)
  const [selfTestOpen, setSelfTestOpen] = React.useState(false)
  const [resuming, setResuming] = React.useState(false)
  const [bigScreenId, setBigScreenId] = React.useState<string | null>(null)
  const q = search.q ?? ""

  const refresh = React.useCallback(
    async (everywhere = true) => {
      try {
        setPage(await loadPhonesPage())
        setError(null)
        if (everywhere) void router.invalidate()
      } catch (failure) {
        setError(getPhoneErrorMessage(failure))
      }
    },
    [router, setPage]
  )
  const reread = React.useCallback(() => refresh(), [refresh])

  React.useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh(false)
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [refresh])

  const rack = page.racks.find((one) => one.id === search.rack) ?? null
  const shownPage = { ...page, phones: phonesInView(page, search.rack, projectPhones), projects: [] }

  // In shelf-slot order until a heading is clicked, then by it inside each group.
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column | "slot">(
    "content-phones",
    ["slot", ...COLUMNS],
    { sort: "slot", direction: "asc" },
    (column) => (column === "seen" || column === "banned" ? "desc" : "asc")
  )
  const groups = rackRows(shownPage, rackSearchOf(search)).map((group) => ({
    ...group,
    phones:
      sort === "slot"
        ? group.phones
        : sortRows(group.phones, { sort, direction }, {
            phone: (phone) => phone.name.toLowerCase(),
            status: (phone) => phone.status,
            account: (phone) => (phone.accounts.length ? signedInWords(phone.accounts[0]).toLowerCase() : "~"),
            carrier: (phone) => connectionWords(phone).toLowerCase(),
            banned: (phone) => Object.values(phone.bannedOn).reduce((sum: number, count) => sum + (count ?? 0), 0),
            apps: (phone) => appVersionWords(phone).toLowerCase(),
            seen: (phone) => (phone.lastSeenAt ? new Date(phone.lastSeenAt).getTime() : 0),
          }),
  }))
  const rows = groups.flatMap((group) => group.phones)
  const openPhone = page.phones.find((phone) => phone.id === search.open) ?? null

  const filterKey = [search.rack, q, search.list, ...[...(projectPhones ?? [])], ...Object.values(viewOf(search))].join("|")
  const work = useRecordWork({ describeError: getPhoneErrorMessage, refresh: reread })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf: (phone) => phone.name,
    search,
    known: openPhone !== null,
    filterKey,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getPhoneErrorMessage,
  })

  // The carriers and tags seen on the phones. One in the address that is not among them stays as a choice,
  // so a filter never changes on its own.
  const seen = (values: string[], picked: string | undefined): [string, string][] =>
    [...new Set([...values, picked ?? ""])].filter(Boolean).sort((a, b) => a.localeCompare(b)).map((value) => [value, value])
  const carriers = seen(shownPage.phones.map(carrierOf), search.carrier)
  const tags = seen(shownPage.phones.flatMap((phone) => phone.tags), search.tag)
  const filters = useListFilters({
    list: "phones",
    search,
    clears: { project: undefined },
    fresh: initial,
    describeError: getPhoneErrorMessage,
    // A rack's views stay its own; with no rack picked, they are every phone's.
    views: { screen: savedViewScreen(RACK_VIEW_KIND, rack?.id ?? EVERY_RACK), save: viewOf, read: searchOfView },
    filters: [
      { key: "status", label: "Status", any: "All statuses", options: PHONE_STATUS_FILTERS.map((status) => [status, PHONE_STATUS_WORDS[status]]) },
      { key: "phoneKind", label: "Kind", any: "All kinds", options: PHONE_KINDS.map((kind) => [kind, PHONE_KIND_WORDS[kind]]) },
      ...(carriers.length ? [{ key: "carrier", label: "Carrier", any: "All carriers", options: carriers }] : []),
      { key: "banned", label: "Banned on", any: "Any app or none", options: NETWORKS.map((network) => [network, NETWORK_NAMES[network]]) },
      { key: "wipe", label: "Wiping", any: "All phones", options: [["needed", "Needs wiping"]] },
      { key: "folder", label: "Folder", any: "All folders", options: groupOptions(NO_GROUP, "No folder", page.folders) },
      { key: "label", label: "Label", any: "All labels", options: groupOptions(NO_GROUP, "No label", page.labels) },
      ...(tags.length ? [{ key: "tag", label: "Tag", any: "All tags", options: tags }] : []),
      {
        key: "group",
        label: "Group",
        any: "No groups",
        options: [
          ["status", "By status"],
          ["kind", "By kind"],
        ],
      },
    ],
  })

  const isTestPhone = (phone: PhoneRecord) => phone.id === page.testPhoneId || phone.id === page.testPhoneIphoneId
  const act = (phone: PhoneRecord, job: () => Promise<unknown>) => () => work.act(phone.id, job)

  const deleteThese = (phones: PhoneRecord[], title: string) => {
    const one = phones.length === 1
    const accounts = phones.flatMap((phone) => phone.accounts)
    return deleteAction({
      confirmLabel: one ? "Delete phone" : "Delete phones",
      title,
      description: [
        one
          ? "Only the record goes. Nothing on the phone changes, and if it is still plugged in the rack adds it back as a new phone on its next check-in."
          : "Only the records go. Nothing on the phones changes, and the rack adds back any still plugged in as new phones on its next check-in.",
        accounts.length
          ? `${accounts.map(signedInWords).join(", ")} will run on nothing until you pick a browser profile or phone for ${accounts.length === 1 ? "it" : "them"} on the Accounts dashboard.`
          : `No account runs on ${one ? "it" : "them"}.`,
      ].join(" "),
      describeError: getPhoneErrorMessage,
      work: () => list.changeMany(phones.map((phone) => phone.id), () => bulk({ action: "delete", ids: phones.map((phone) => phone.id) }), { leave: true, could: "could not be deleted" }),
    })
  }

  /** What can be done to a phone, from its row and its own footer. */
  const actionsOf = (phone: PhoneRecord): RecordAction[] => [
    {
      tick: "hold",
      label: phone.held ? "Release" : "Hold",
      icon: phone.held ? PlayIcon : PauseIcon,
      act: act(phone, () => changePhones({ action: "hold", ids: [phone.id], held: !phone.held })),
    },
    { tick: "screen", label: "Open the bigger screen", short: "Screen", icon: MaximizeIcon, act: () => setBigScreenId(phone.id) },
    // Each is asked of the phone, and its answer lands in History's last actions or Health's setup check.
    { tick: "version", label: "Read the version", short: "Version", icon: SmartphoneIcon, act: act(phone, () => runPhoneAction(phone.id, "phone/android-version")) },
    { tick: "health", label: "Health check", short: "Health", icon: HeartPulseIcon, act: act(phone, () => runPhoneAction(phone.id, "phone/health")) },
    {
      tick: "setup",
      label: phone.setupChecking ? "Checking the setup" : "Check the setup",
      short: "Setup",
      icon: RefreshCwIcon,
      busy: phone.setupChecking,
      act: act(phone, () => runSetupCheck(phone.id)),
    },
    {
      tick: "copy-link",
      label: "Copy link",
      icon: LinkIcon,
      act: () => {
        // It names no rack, so it stays right when the phone moves.
        const link = `${window.location.origin}/admin/anti-detect?section=phones&open=${encodeURIComponent(phone.id)}`
        void copyText(link, `This browser would not copy. The link is ${link}`)
      },
    },
    ...(isTestPhone(phone)
      ? []
      : [
          {
            tick: "self-test",
            label: "Use as the self-test phone",
            short: "Self-test",
            icon: FlaskConicalIcon,
            act: act(phone, () => saveTestPhone(phone.id, phone.kind)),
          },
        ]),
    askAction({
      tick: "wipe",
      label: "Wipe the phone",
      short: "Wipe",
      icon: EraserIcon,
      destructive: true,
      title: `Wipe ${phone.name}?`,
      description:
        phone.kind === "iphone"
          ? "The rack walks Settings to Erase All Content and Settings and taps it: every app, account, photo and setting on it is erased. It goes only if the rack read the phone as signed out of iCloud since its last wipe (Check iCloud, on its Health tab). Afterwards it is held while you set it up by hand (tap Trust this computer, sign in to an Apple ID, put the apps on from the App Store), then release it and run its setup check. It takes an account again once that check passes."
          : "The rack factory-resets it: every app, account, photo and setting on it is erased, and USB debugging goes off. Afterwards it is held while you set it up by hand (USB debugging, Google, the apps), then release it and run its setup check. It takes an account again once that check passes.",
      confirmLabel: "Wipe the phone",
      describeError: getPhoneErrorMessage,
      work: () => work.work(phone.id, () => wipePhone(phone.id)),
    }),
    deleteThese([phone], `Delete ${phone.name}?`),
  ]

  const menuItems = [
    { label: "New rack", icon: <ServerIcon className="size-4" />, onClick: rackWindows.newRack },
    page.pausedAt
      ? { label: "Resume every rack", icon: <PlayIcon className="size-4" />, onClick: () => setResuming(true) }
      : {
          label: "Pause every rack",
          icon: <PauseIcon className="size-4" />,
          onClick: () =>
            void work.run(async () => {
              await pauseRack()
              await refresh()
            }),
        },
    { label: "Self-test and app updates", icon: <FlaskConicalIcon className="size-4" />, onClick: () => setSelfTestOpen(true) },
  ]

  const tickedPhones = page.phones.filter((phone) => list.ticked.includes(phone.id))
  const change = (action: BulkPhoneAction) => () => void list.change(() => bulk(action))
  const tabs = rack ? <RackTabs tab={search.list} count={rows.length} onTab={(tab) => setListSearch({ list: tab, page: undefined })} /> : undefined
  const narrowed = Boolean(q.trim() || filters.count || projectPhones)
  const folderName = (id: string | null) => page.folders.find((folder) => folder.id === id)?.name

  const middle =
    rack && search.list ? (
      <RackTabPanel
        page={shownPage}
        rack={rack}
        tab={search.list}
        tabs={tabs}
        menuItems={menuItems}
        openId={search.open}
        onOpen={list.open}
        onChanged={reread}
      />
    ) : (
      <div className={`h-full min-h-0 ${NAME_ROOM}`}>
        <RecordsList<PhoneRecord, Column | "slot">
          name="anti-detect-phones"
          list={list}
          rows={shown}
          {...(tabs ? { tabs } : { heading: { icon: SmartphoneIcon, label: "Phones" } })}
          search={{ value: q, label: "Search phones by name, serial, carrier, tag or the accounts on them" }}
          filter={filters.filter}
          view={filters.view}
          primary={
            <NewPhoneDropdown
              racks={page.racks}
              rackId={rack?.id ?? null}
              open={creating}
              onOpenChange={onCreating}
              onCreated={async (phoneId) => {
                await refresh()
                list.open(phoneId)
              }}
            />
          }
          menuItems={menuItems}
          groups={
            search.group
              ? groups.map((group) => ({ key: `phones-${search.group}-${group.group}`, label: group.group, has: (phone: PhoneRecord) => group.phones.some((each) => each.id === phone.id) }))
              : undefined
          }
          above={
            page.pausedAt || error ? (
              <>
                {page.pausedAt ? (
                  <CrmWideRow>
                    <span className="flex items-center gap-2 text-sm">
                      <PauseIcon className="size-4 shrink-0" aria-hidden />
                      Every rack is paused. Nothing runs on a phone until you click Resume every rack in the ⋮.
                    </span>
                  </CrmWideRow>
                ) : null}
                {error ? (
                  <CrmWideRow>
                    <ErrorRow message={error} onRetry={() => void refresh()} />
                  </CrmWideRow>
                ) : null}
              </>
            ) : undefined
          }
          main={{
            key: "phone",
            label: "Phone",
            cell: (phone) => {
              const label = page.labels.find((one) => one.id === phone.labelId)
              return {
                lead: <PhoneGraphic kind={phone.kind} className="h-8 shrink-0" />,
                name: phone.name,
                // What needs a hand comes before what it is.
                line:
                  [
                    phone.status === "offline" ? phone.offlineReason : "",
                    setupWarning(phone),
                    phone.shelfSlot.trim() ? `Slot ${phone.shelfSlot.trim()}` : "",
                    phone.model === phone.name ? "" : phone.model,
                    systemWords(phone.kind, phone.androidVersion),
                    isTestPhone(phone) ? "Self-test phone" : "",
                    folderName(phone.folderId),
                    ...phone.tags.map((tag) => `#${tag}`),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "No model read yet",
                children: label ? (
                  <DroppingBadges>
                    <Badge variant="outline" className="hidden gap-1.5 whitespace-nowrap @2xl:inline-flex">
                      <span aria-hidden className={`size-1.5 rounded-full ${LABEL_DOT[label.color] ?? LABEL_DOT.slate}`} />
                      {label.name}
                    </Badge>
                  </DroppingBadges>
                ) : null,
              }
            },
          }}
          columns={[
            {
              key: "status",
              label: "Status",
              className: "hidden md:hidden @md:table-cell",
              cell: (phone) => {
                const { label, tone } = phoneStatus(phone)
                return <StatusLabel tone={tone}>{label}</StatusLabel>
              },
            },
            {
              key: "account",
              label: "Account",
              className: "hidden md:hidden @2xl:table-cell",
              cellClassName: "max-w-52",
              cell: (phone) =>
                phone.accounts.length ? (
                  <span className="grid">
                    {phone.accounts.map((account) => (
                      <span key={account.id} className="truncate">
                        {signedInWords(account)}
                      </span>
                    ))}
                  </span>
                ) : (
                  <NoneCell />
                ),
            },
            // Only once there is room for all of it, so it is never cut at the panel's edge.
            { key: "carrier", label: "Carrier", className: "hidden md:hidden @4xl:table-cell", cellClassName: "whitespace-nowrap", cell: connectionWords },
            {
              key: "banned",
              label: "Banned on",
              className: "hidden md:hidden @5xl:table-cell",
              cellClassName: "max-w-48",
              cell: (phone) => {
                const banned = bannedOnWords(phone.bannedOn)
                return banned ? <span className="block truncate">{banned}</span> : <NoneCell />
              },
            },
            {
              key: "seen",
              label: "Last seen",
              className: "hidden md:hidden @6xl:table-cell",
              cellClassName: "whitespace-nowrap",
              cell: (phone) => <When at={phone.lastSeenAt} />,
            },
            { key: "apps", label: "Apps", className: "hidden md:hidden @7xl:table-cell", cellClassName: "max-w-64", cell: (phone) => <span className="block truncate">{appVersionWords(phone)}</span> },
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          usualSort={usualSort}
          onSortReset={resetSort}
          actions={actionsOf}
          rowIcons={["hold"]}
          bulk={{
            picks: [
              // Shows the phone on that rack before it is plugged in; plugging it into another still moves it there.
              ...(page.racks.length
                ? [
                    {
                      key: "rack",
                      label: "Put on a rack",
                      icon: ServerIcon,
                      content: (menu: { close: () => void }) => (
                        <>
                          {page.racks.map((one) => (
                            <SelectedMenuRow
                              key={one.id}
                              onClick={() => {
                                menu.close()
                                change({ action: "rack", ids: list.ticked, rackId: one.id })()
                              }}
                            >
                              {one.name}
                            </SelectedMenuRow>
                          ))}
                        </>
                      ),
                    },
                  ]
                : []),
              ...bulkSorting({
                folders: page.folders,
                labels: page.labels.map((label) => ({ id: label.id, name: label.name, dot: LABEL_DOT[label.color] ?? LABEL_DOT.slate })),
                onFolder: (folderId) => change({ action: "folder", ids: list.ticked, folderId })(),
                onLabel: (labelId) => change({ action: "label", ids: list.ticked, labelId })(),
                onTag: (tag) => list.changeMany(list.ticked, () => bulk({ action: "tag", ids: list.ticked, tag })),
                these: list.these,
                tagTip: "A phone that already has the tag is left as it is.",
                describeError: getPhoneErrorMessage,
              }),
            ],
            actions: [
              { tick: "hold", label: "Hold", icon: PauseIcon, act: change({ action: "hold", ids: list.ticked, held: true }) },
              { tick: "release", label: "Release", icon: PlayIcon, act: change({ action: "hold", ids: list.ticked, held: false }) },
              deleteThese(tickedPhones, `Delete ${list.these}?`),
            ],
          }}
          empty={
            narrowed ? (
              <NoMatches words={q} noun="phones" onClear={filters.clearAll} />
            ) : rack ? (
              "No phones on this rack yet. Plug a phone into it, or add one with New phone."
            ) : page.racks.length ? (
              "No phones here yet. Plug a phone into a rack, or add one with New phone."
            ) : (
              <InView>
                <EmptyLine line="No racks yet. A phone plugs into one." action={<EmptyLineButton label="New rack" onClick={rackWindows.newRack} />} />
              </InView>
            )
          }
          pager={pager}
        />
      </div>
    )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Phone",
      showLabel: "Show the phone",
      content: <PhonePanel key={openPhone?.id ?? "none"} phone={openPhone} page={page} actions={openPhone ? actionsOf(openPhone) : []} onChanged={reread} />,
    },
    windows: (
      <>
        <PhoneScreenDialog phone={page.phones.find((phone) => phone.id === bigScreenId) ?? null} onClose={() => setBigScreenId(null)} onChanged={reread} />
        <SelfTestDialog open={selfTestOpen} phones={page.phones} onClose={() => setSelfTestOpen(false)} onChanged={reread} />
        <ResumeRackDialog
          open={resuming}
          onClose={() => setResuming(false)}
          onResumed={async () => {
            setResuming(false)
            await refresh()
          }}
        />
      </>
    ),
  })
}

/** Ticked phones are changed in one request, and what the server left alone was deleted meanwhile. */
async function bulk(action: BulkPhoneAction) {
  const { done, skipped } = await changePhones(action)
  return { done, same: [], kept: skipped.map((id) => ({ id, reason: "it is gone already" })) }
}
