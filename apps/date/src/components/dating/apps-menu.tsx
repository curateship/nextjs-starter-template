import * as React from "react"
import { CalendarIcon, CalendarX2Icon, CircleDollarSignIcon, DatabaseIcon, HandIcon, HeartIcon, Loader2Icon, PlusIcon, SmartphoneIcon, Trash2Icon } from "lucide-react"

import { DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import { MenuBand, MenuViewRow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { NumberField } from "@/components/ui/number-field"
import { addDatingApp, deleteDatingApp, loadAppCounts } from "@/lib/api/dating/apps"
import { disconnectGoogleCalendar, loadGoogleCalendar } from "@/lib/api/dating/chats"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { addSampleData, makePairCode, removeSampleData } from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, CHAT_APPS, type DatingApp } from "@/lib/dating/options"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"

import { AppRules } from "./app-rules"
import { CHAT_APPS_TOGGLE, ChatAppsToggle } from "./chat-apps-toggle"
import { NewCodeButton, PairingSteps, useCodeExpired, type PairCode } from "./pairing-steps"
import { PauseRow, pauseWords, type Changed } from "./pause-row"
import { appList, appsToAdd } from "./phone-apps"
import { ActionRow, appRow, DropRow, FieldRow, LimitField, RowWarning, useOpenRow } from "./settings-rows"
import type { DatingSettingsStore } from "./use-dating-settings"
import { SettingsWaiting, useReadOnOpen } from "./you-tab"

/**
 * Dating's own rows in the Settings tab of the left ⋮: Google Calendar, Pause
 * everything, Pause swiping at, Monthly AI cap and Sample data, then Dating
 * apps and Chat apps as toggles. There is no tab of rules beside it (Tyler,
 * 1 Jan 2027: "rules should merge to settings").
 */

export function DatingSettingsRows({ data, store, onChanged }: { data: DatingDashboard; store: DatingSettingsStore; onChanged: Changed }) {
  const { values, error, read, setCap, setPause, commit } = store
  useReadOnOpen(read)
  // Until they are read the two numbers' rows stand there with no value, so nothing moves when they come.
  const you = values?.you
  return (
    <>
      <GoogleCalendarRow />
      {data.apps.length || data.chatApps.length ? <PauseRow what="everything" paused={data.everythingPaused} until={data.everythingPausedUntil} onChanged={onChanged} /> : null}
      <FieldRow
        id="date-settings pause-at"
        icon={<HandIcon />}
        label="Pause swiping at"
        value={!you ? "" : you.pauseSwipingAt === null ? "No limit" : `${you.pauseSwipingAt} ${plural(you.pauseSwipingAt, "lead")} waiting`}
        empty={you?.pauseSwipingAt === null}
        disabled={!you}
        tip="Leads waiting on you in a chat, counted across every app. While there are this many no app swipes, and swiping goes on once there is one fewer. Chats are still read and answered, and a Like you click yourself still goes through."
      >
        {you ? <LimitField id="date-pause-swiping" label="Pause swiping at" max={500} value={you.pauseSwipingAt} onChange={setPause} onCommit={commit} /> : null}
      </FieldRow>
      <FieldRow
        id="date-settings cap"
        icon={<CircleDollarSignIcon />}
        label="Monthly AI cap"
        title="Monthly AI cap, in dollars"
        value={you ? `$${you.spendCapDollars}` : ""}
        disabled={!you}
        tip="One cap for every app. Once this month's AI spend reaches it, the AI stops and swiping stops, until the 1st or until the cap is raised."
      >
        {you ? <NumberField id="date-spend-cap" label="Monthly AI cap, in dollars" labelClassName="sr-only" value={you.spendCapDollars} min={0} max={1_000} onChange={setCap} onCommit={commit} /> : null}
      </FieldRow>
      {data.apps.length ? <SampleDataRow data={data} onChanged={onChanged} /> : null}
      {error && !you ? <ErrorRow message={error} onRetry={read} /> : null}
    </>
  )
}

/**
 * The two toggles under them: Dating apps, with Add an app as the last row,
 * and Chat apps in the member's order. An app's row opens its own view, which
 * holds everything about that app.
 */
export function AppsToggles({
  data,
  store,
  onChanged,
  onDeleted,
  asked,
  onAskedOpened,
}: {
  data: DatingDashboard
  store: DatingSettingsStore
  onChanged: Changed
  onDeleted: (app: DatingApp) => void
  /** A row to open at once, and one inside the view it opens. */
  asked: { row: string; inside?: string } | null
  onAskedOpened: () => void
}) {
  const row = asked?.row ?? null
  const inside = asked?.inside ?? null
  const forChatApps = row === CHAT_APPS_TOGGLE || CHAT_APPS.some((app) => appRow(app) === row)
  // One with a row inside is done once that row is open, which its view says.
  useOpenRow(row === CHAT_APPS_TOGGLE ? null : row, inside ? NOTHING : onAskedOpened)
  return (
    <>
      <MenuBand storageId="date-apps" icon={<HeartIcon />} title="Dating apps" openWhen={row !== null && !forChatApps}>
        {data.apps.map((app) => (
          <MenuViewRow
            key={app.app}
            id={appRow(app.app)}
            icon={<SmartphoneIcon />}
            label={appName(app.app)}
            value={app.paused ? pauseWords(app.pausedUntil) : data.everythingPaused ? "Paused" : "On"}
            empty={!app.paused && !data.everythingPaused}
            view={(leave) => (
              <DatingAppView
                app={app}
                data={data}
                store={store}
                row={row === appRow(app.app) ? inside : null}
                onRowOpened={onAskedOpened}
                onLeave={leave}
                onChanged={onChanged}
                onDeleted={() => {
                  // Its row is about to go, so its view goes first.
                  leave()
                  onDeleted(app.app)
                }}
              />
            )}
          />
        ))}
        {appsToAdd(data).length ? <MenuViewRow id={ADD_APP_ROW} icon={<PlusIcon />} label="Add an app" view={(leave) => <AddAppView data={data} onLeave={leave} onChanged={onChanged} />} /> : null}
      </MenuBand>
      <ChatAppsToggle data={data} store={store} asked={forChatApps} atTop={row === CHAT_APPS_TOGGLE} onAskedOpened={onAskedOpened} onChanged={onChanged} />
    </>
  )
}

const NOTHING = () => {}

/** Everything about one dating app: Pause, its rules, and Delete at the foot. */
function DatingAppView({
  app: { app, paused, pausedUntil },
  data,
  store,
  row,
  onRowOpened,
  onLeave,
  onChanged,
  onDeleted,
}: {
  app: DatingDashboard["apps"][number]
  data: DatingDashboard
  store: DatingSettingsStore
  row: string | null
  onRowOpened: () => void
  onLeave: () => void
  onChanged: Changed
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = React.useState(false)
  const rules = store.values?.rules[app]
  if (deleting) return <DeleteAppView app={app} data={data} onLeave={() => setDeleting(false)} onChanged={onChanged} onDeleted={onDeleted} />
  return (
    <DropdownView
      flush
      title={appName(app)}
      onLeave={onLeave}
      footer={
        <Button type="button" variant="destructive" size="sm" onClick={() => setDeleting(true)}>
          <Trash2Icon /> Delete {appName(app)}
        </Button>
      }
    >
      <div className="grid p-1.5">
        <PauseRow what={app} paused={paused} until={pausedUntil} onChanged={onChanged} />
      </div>
      {rules ? (
        <AppRules app={app} values={rules} set={(patch, at) => store.setRules(app, patch, at)} commit={store.commit} openPair={store.openPair} row={row} onRowOpened={onRowOpened} />
      ) : (
        <SettingsWaiting error={store.error} onRetry={store.read} />
      )}
    </DropdownView>
  )
}

/** The row an empty list's Add an app opens. */
export const ADD_APP_ROW = "date-app add"

/** What Delete takes with it is counted first, so the question says it. */
function DeleteAppView({ app, data, onLeave, onChanged, onDeleted }: { app: DatingApp; data: DatingDashboard; onLeave: () => void; onChanged: Changed; onDeleted: () => void }) {
  const counts = useLoad(() => loadAppCounts(app), datingErrorMessage)
  const [run, busy] = useAsyncAction(datingErrorMessage)
  const name = appName(app)
  // Its phone is let go when nothing else here runs on it.
  const phoneId = data.apps.find((item) => item.app === app)?.phoneId
  const shared = [...data.apps, ...data.chatApps].some((item) => item.app !== app && item.phoneId === phoneId)
  const freed = shared ? undefined : data.phones.find((phone) => phone.id === phoneId && phone.paired)
  const count = (number: number, one: string) => `${number.toLocaleString()} ${plural(number, one)}`
  const { data: found, error } = counts
  return (
    <QuestionView
      title={`Delete ${name}?`}
      description={
        error ? (
          <ErrorRow message={error} onRetry={counts.retry} />
        ) : found ? (
          `Its ${count(found.leads, "lead")} and ${count(found.chats, "chat")} go with it, with its settings${freed ? `, and ${freed.name} is unpaired` : ""}.${
            found.staying ? ` ${count(found.staying, "lead")} who moved to a chat app ${found.staying === 1 ? "stays" : "stay"}.` : ""
          } Nothing changes in ${name} itself. This can't be undone.`
        ) : (
          <LoadingRow label="Counting its leads" />
        )
      }
      confirmLabel={`Delete ${name}`}
      busy={busy}
      disabled={!found}
      onLeave={onLeave}
      onConfirm={() =>
        void run(async () => {
          await deleteDatingApp(app)
          onDeleted()
          await onChanged()
        })
      }
    />
  )
}

/**
 * Add an app: which one, then the pair code for its phone. It offers only the
 * apps not set up yet, one account each, and asks for no name. The app starts
 * with a copy of the oldest app's rules.
 */
function AddAppView({ data, onLeave, onChanged }: { data: DatingDashboard; onLeave: () => void; onChanged: Changed }) {
  const [run, busy] = useAsyncAction(datingErrorMessage)
  const [made, setMade] = React.useState<(PairCode & { app: DatingApp }) | null>(null)
  /** Shows the code this makes: the new app's first one, or another once that has expired. */
  const show = (app: DatingApp, make: () => Promise<PairCode>) =>
    void run(async () => {
      setMade({ app, ...(await make()) })
      await onChanged()
    })
  if (made) return <NewAppCodeView made={made} busy={busy} onNew={() => show(made.app, () => makePairCode(made.app))} onLeave={onLeave} />
  const [oldest] = data.apps
  return (
    <DropdownView
      title="Add an app"
      tip={
        oldest
          ? `Its leads join your list. What you typed under You is used there too, and its settings start as a copy of ${data.apps.length === 1 ? `${appName(oldest.app)}'s` : "those of the app you added first"}.`
          : "Its leads come into your list once a phone is paired."
      }
      busy={busy}
      flush
      onLeave={onLeave}
    >
      <div className="grid p-1.5">
        {appsToAdd(data).map((app) => (
          <ActionRow key={app} icon={busy ? <Loader2Icon className="animate-spin" /> : <PlusIcon />} label={appName(app)} disabled={busy} onClick={() => show(app, () => addDatingApp(app))} />
        ))}
      </div>
    </DropdownView>
  )
}

/** The new app's pair code with its steps. Once the code's time is up, New code is in the footer. */
function NewAppCodeView({ made, busy, onNew, onLeave }: { made: PairCode & { app: DatingApp }; busy: boolean; onNew: () => void; onLeave: () => void }) {
  const expired = useCodeExpired(made)
  return (
    <DropdownView
      title={`Pair a phone for ${appName(made.app)}`}
      tip="Pair its phone now, or later from Phone and profile."
      busy={busy}
      footer={expired ? <NewCodeButton busy={busy} onNew={onNew} /> : undefined}
      onLeave={onLeave}
    >
      <PairingSteps code={made} expired={expired} />
    </DropdownView>
  )
}

/** Google Calendar: who it is connected as with Disconnect, or Connect. Nothing spins while that is read. */
function GoogleCalendarRow() {
  const { data: google, error, retry, setData } = useLoad(loadGoogleCalendar, datingErrorMessage, { remember: "date-google-calendar" })
  const [run, busy] = useAsyncAction(datingErrorMessage)
  const [asking, setAsking] = React.useState(false)
  const value = google ? (google.connected ? google.email || "Connected" : google.available ? "Not connected" : "Not set up") : error ? "Not read" : ""
  return (
    <>
      <DropRow
        id="date-settings calendar"
        icon={<CalendarIcon />}
        label="Google Calendar"
        value={value}
        empty={!google?.connected}
        view={(leave) =>
          asking ? (
            <QuestionView
              title="Disconnect Google Calendar?"
              description="Date stops adding dates to it. Events already there stay in your calendar."
              confirmLabel="Disconnect"
              busy={busy}
              onLeave={() => setAsking(false)}
              onConfirm={() =>
                void run(async () => {
                  await disconnectGoogleCalendar()
                  setData(await loadGoogleCalendar())
                }).then((ok) => ok && setAsking(false))
              }
            />
          ) : (
            <DropdownView
              title="Google Calendar"
              back={false}
              tip="Each date you give a time goes into your Google Calendar too. Date never reads your calendar."
              footer={
                google?.connected ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => setAsking(true)}>
                    <CalendarX2Icon /> Disconnect
                  </Button>
                ) : google?.available ? (
                  <Button size="sm" asChild>
                    <a href="/api/dating/google-calendar">Connect</a>
                  </Button>
                ) : undefined
              }
              onLeave={leave}
            >
              {!google && error ? (
                <ErrorRow message={error} onRetry={retry} />
              ) : (
                <p className="min-h-5 text-sm">
                  {google ? (google.connected ? `Connected${google.email ? ` as ${google.email}` : ""}.` : google.available ? "Not connected. Google asks you to allow it." : "Not set up on this site yet.") : ""}
                </p>
              )}
            </DropdownView>
          )
        }
      />
      {google?.connected && google.lastError ? <RowWarning>Last time Google refused: {google.lastError}</RowWarning> : null}
    </>
  )
}

/** Sample data, on every app at once: here because it has to be there with no phone paired. */
function SampleDataRow({ data, onChanged }: { data: DatingDashboard; onChanged: Changed }) {
  const [run, busy] = useAsyncAction(datingErrorMessage)
  const [asking, setAsking] = React.useState<"reset" | "delete" | null>(null)
  const added = data.leads.some((lead) => lead.sample)
  const everywhere = data.apps.length > 1
  const act = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work()
      await onChanged()
    }).then((ok) => ok && setAsking(null))
  return (
    <DropRow
      id="date-settings samples"
      icon={<DatabaseIcon />}
      label="Sample data"
      value={added ? "Added" : "None"}
      empty={!added}
      view={(leave) =>
        asking === "reset" ? (
          <QuestionView
            title="Reset the sample data?"
            description={`The sample cards and chats go back to new${everywhere ? " on every app" : ""}, so what you changed on them is lost: tags, notes, stars and dates. Nothing a phone read is touched.`}
            confirmLabel="Reset sample data"
            busy={busy}
            onLeave={() => setAsking(null)}
            onConfirm={() => act(addSampleData)}
          />
        ) : asking === "delete" ? (
          <QuestionView
            title="Delete the sample data?"
            description={`The sample cards and chats are deleted${everywhere ? ", on every app" : ""}. Nothing a phone read is touched.`}
            confirmLabel="Delete sample data"
            busy={busy}
            onLeave={() => setAsking(null)}
            onConfirm={() => act(removeSampleData)}
          />
        ) : (
          <DropdownView
            title="Sample data"
            back={false}
            busy={busy}
            footer={
              added ? (
                <>
                  <Button type="button" variant="destructive" size="sm" onClick={() => setAsking("delete")}>
                    <Trash2Icon /> Delete sample data
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setAsking("reset")}>
                    Reset sample data
                  </Button>
                </>
              ) : (
                <Button type="button" size="sm" disabled={busy} onClick={() => act(addSampleData)}>
                  {busy ? <Loader2Icon className="animate-spin" /> : null}
                  Add sample data
                </Button>
              )
            }
            onLeave={leave}
          >
            <p className="text-sm text-muted-foreground">
              Sample cards and chats on {appList(data.apps.map((app) => app.app))}, to look around before a phone is paired. The AI never reads them and no button on one reaches a phone.
              {data.chatApps.length ? "" : " Set one up under Chat apps first, and one of the chats has moved there."}
            </p>
          </DropdownView>
        )
      }
    />
  )
}
