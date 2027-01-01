import * as React from "react"
import { EyeIcon, EyeOffIcon, KeyRoundIcon, Loader2Icon, MailPlusIcon, SmartphoneIcon, TextCursorInputIcon } from "lucide-react"

import { AddAccountFor } from "@/components/anti-detect/add-account-for"
import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { NumberBox } from "@/components/phone-numbers/number-box"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { countryName } from "@/lib/account-emails/mailbox"
import { EMAIL_PROVIDER_NAMES, isSignUpNetwork, SIGN_UP_NETWORKS, type SignUpNetwork } from "@/lib/account-emails/tasks"
import {
  actOnEmailTask,
  loadEmailTask,
  mailboxErrorMessage,
  openNetworkSignUp,
  showTaskPassword,
  typeCodeHere,
  typePasswordHere,
  type EmailTaskView,
} from "@/lib/api/mailboxes"
import { numberIsLive, numberWords } from "@/lib/phone-numbers/options"
import { NETWORK_NAMES } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"

/** How often the strip reads where the email has got to, as the browser under it does its own state. */
const POLL_MS = 2_000

/**
 * What a person is in the middle of for an email, over their profile's
 * browser (`workspace/docs/account-emails.md`, "Making an email"): a sign-up,
 * a new password or a new recovery. It is read from the server, so it is
 * still there after a reload, and nothing shows when there is none.
 *
 * Nothing is typed or read by itself here. Each button does its one thing in
 * the browser below when it is clicked, and Save is the only one that keeps
 * anything. Stop asks first while a password would be lost with it.
 */
export function EmailTaskStrip({ profileId, onChanged }: { profileId: string; onChanged: () => Promise<void> }) {
  const [task, setTask] = React.useState<EmailTaskView | null>(null)
  const [busy, setBusy] = React.useState("")
  const [adding, setAdding] = React.useState<"" | "opening" | "open" | "shut">("")
  // The one whose Stop was clicked, while the question about its password shows.
  const [stopping, setStopping] = React.useState<string | null>(null)
  // The server forgets a new password or recovery once it is saved, so the line saying so lives here until Done.
  const [saved, setSaved] = React.useState<{ taskId: string; words: string } | null>(null)

  const read = React.useCallback(async () => {
    try {
      const next = await loadEmailTask(profileId)
      setTask(next)
      // Something new was started, so what was saved before it is old news.
      setSaved((current) => (current && next && next.id !== current.taskId ? null : current))
    } catch {
      // The last answer stays; the next read is two seconds away.
    }
  }, [profileId])

  React.useEffect(() => {
    let live = true
    const tick = () => {
      if (live) void read()
    }
    tick()
    const timer = setInterval(tick, POLL_MS)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [read])

  async function run(name: string, work: () => Promise<unknown>, lists = false): Promise<void> {
    setBusy(name)
    try {
      await work()
      await read()
      if (lists) await onChanged()
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setBusy("")
    }
  }

  // A read already on its way when Save was clicked can still bring the saved one back.
  if (saved && (!task || task.id === saved.taskId)) {
    return (
      <section aria-label="The email in the making" className={STRIP}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p role="status" className="min-w-0 flex-1 basis-60 font-medium [overflow-wrap:anywhere]">{saved.words}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setSaved(null)}>
            Done
          </Button>
        </div>
      </section>
    )
  }
  if (!task) return null

  const provider = EMAIL_PROVIDER_NAMES[task.provider]
  const act = (label: string, name: string, work: () => Promise<unknown>, options: { primary?: boolean; lists?: boolean; spins?: boolean } = {}) => (
    <Button type="button" size="sm" variant={options.primary ? "default" : "outline"} disabled={busy !== "" || options.spins} onClick={() => void run(name, work, options.lists)}>
      {busy === name || options.spins ? <Loader2Icon className="animate-spin" /> : null}
      {label}
    </Button>
  )
  const end = () => run("end", () => actOnEmailTask(task.id, "end"), true)
  // With a password that is saved nowhere else, Stop asks before it drops it.
  const drops = task.kind === "password" || (task.kind === "sign_up" && !task.email)
  const stop = (label = "Stop") => (
    <Button type="button" size="sm" variant="outline" disabled={busy !== ""} onClick={() => (drops ? setStopping(task.id) : void end())}>
      {busy === "end" ? <Loader2Icon className="animate-spin" /> : null}
      {label}
    </Button>
  )
  const save = (label = "Save") =>
    act(
      label,
      "save",
      async () => {
        await actOnEmailTask(task.id, "save")
        const words = savedWords(task)
        if (words) setSaved({ taskId: task.id, words })
      },
      { primary: true, lists: true }
    )
  const look = (label: string, primary = true) => act(label, "look", () => actOnEmailTask(task.id, "look"), { primary, spins: task.working })
  const type = act("Type the password", "password", () => typePasswordHere(task.id))

  return (
    <section aria-label="The email in the making" className={STRIP}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 basis-60 font-medium [overflow-wrap:anywhere]">{headline(task, provider)}</p>
        {task.hasPassword ? <Password key={task.id} taskId={task.id} /> : null}
        <div className="flex flex-wrap items-center gap-2">
          {task.kind === "sign_up" && !task.email ? (
            <>
              {type}
              <NumberButton task={task} />
              {task.state === "found" ? (
                <>
                  {look("Read it again", false)}
                  {save()}
                </>
              ) : (
                look("Read the address")
              )}
              {stop()}
            </>
          ) : task.kind === "sign_up" ? (
            <>
              {task.state === "joining" ? (
                <Button type="button" size="sm" disabled={busy !== "" || adding === "opening" || adding === "open"} onClick={() => setAdding(adding === "shut" ? "open" : "opening")}>
                  {adding === "opening" ? <Loader2Icon className="animate-spin" /> : null}
                  New account
                </Button>
              ) : null}
              {stop("Done")}
            </>
          ) : task.kind === "password" ? (
            <>
              {type}
              {save("Save it")}
              {stop()}
            </>
          ) : (
            <>
              {type}
              {look(task.state === "found" ? "Read them again" : "Read them", task.state !== "found")}
              {task.state === "found" ? save() : null}
              {stop()}
            </>
          )}
        </div>
      </div>
      {task.kind === "sign_up" && task.email ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">{task.state === "joining" ? "Another network:" : "Which network is it for?"}</span>
          {networksFor(task).map((network) => (
            <Button
              key={network}
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== ""}
              onClick={() => void run(network, () => openNetworkSignUp(task.id, network))}
            >
              {busy === network ? <Loader2Icon className="animate-spin" /> : <NetworkIcon network={network} />}
              {NETWORK_NAMES[network]}
            </Button>
          ))}
        </div>
      ) : null}
      {task.notes.length && !task.email ? <p className="text-amber-600 dark:text-amber-400">{task.notes.join(" ")}</p> : null}
      {task.error ? <p className="text-destructive">{task.error}</p> : null}
      {adding && task.email && isSignUpNetwork(task.network) ? (
        <AddAccountFor
          request={{ network: task.network, profileId, email: task.email.address }}
          onOpened={() => setAdding("open")}
          // Shut, it stays with what was typed.
          open={adding !== "shut"}
          onFailed={() => setAdding("")}
          onClose={() => setAdding("shut")}
          onAdded={async () => {
            setAdding("")
            await end()
          }}
        />
      ) : null}
      <QuestionDropdown
        open={stopping === task.id}
        onOpenChange={(open) => {
          if (!open) setStopping(null)
        }}
        title="Stop and drop the password?"
        description={
          task.kind === "password"
            ? `The new password for ${task.email?.address ?? "the email"} is dropped and can't be brought back. The old one stays saved. If the page below already took the new one, copy it first or click Save it instead.`
            : `This ${provider} sign-up and its password are dropped and can't be brought back. If the page below already took the password, copy it first.`
        }
        confirmLabel="Stop and drop it"
        loading={busy === "end"}
        onConfirm={() => void end().then(() => setStopping(null))}
      >
        {/* Mounted with the question, so a password shown here is hidden again the next time. */}
        <div className="pt-4 text-sm">
          <Password taskId={task.id} />
        </div>
      </QuestionDropdown>
    </section>
  )
}

const STRIP = "grid shrink-0 gap-2 border-b bg-muted/40 px-4 py-3 text-sm"

/** What Save kept, for a new password or recovery; '' for a sign-up, whose strip goes on to its networks. */
function savedWords(task: EmailTaskView): string {
  const address = task.email?.address ?? "the email"
  if (task.kind === "password") return `The new password is saved on ${address}.`
  if (task.kind !== "recovery") return ""
  const kept = [task.foundAddress ? `recovery email ${task.foundAddress}` : "", task.foundPhone ? `recovery phone ${task.foundPhone}` : ""].filter(Boolean)
  return `The ${kept.join(" and ")} ${kept.length > 1 ? "are" : "is"} saved on ${address}.`
}

/** Where it has got to, in one line. */
function headline(task: EmailTaskView, provider: string): string {
  if (task.kind === "password") return `A new password for ${task.email?.address ?? "the email"}. The old one stays until Save it.`
  if (task.kind === "recovery") {
    const found = [task.foundAddress, task.foundPhone].filter(Boolean).join(" and ")
    return task.state === "found" && found ? `The page shows ${found}.` : `Set the recovery email and phone of ${task.email?.address ?? "the email"} below.`
  }
  if (!task.email) {
    if (task.state === "found") return `Signed in as ${task.foundAddress}. Save keeps it.`
    const through = task.proxy ? ` through ${task.proxy.name}${task.proxy.country ? ` (${countryName(task.proxy.country)})` : ""}` : ""
    return `New ${provider}${through}. Fill in the sign-up below.`
  }
  if (task.state === "joining" && isSignUpNetwork(task.network)) return `Sign up on ${NETWORK_NAMES[task.network]} below with ${task.email.address}, then click New account.`
  return `${task.email.address} is saved.`
}

/** The network picked before the sign-up first; the one open now is not offered again. */
function networksFor(task: EmailTaskView): SignUpNetwork[] {
  if (task.state === "joining") return SIGN_UP_NETWORKS.filter((network) => network !== task.network)
  return [...SIGN_UP_NETWORKS].sort((a, b) => Number(b === task.network) - Number(a === task.network))
}

/** The password in the making, only behind its eye. Copy comes with it, and goes when it is hidden. */
function Password({ taskId }: { taskId: string }) {
  const [shown, setShown] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const label = shown === null ? "Show the password" : "Hide the password"
  async function toggle() {
    if (shown !== null) {
      setShown(null)
      return
    }
    setBusy(true)
    try {
      setShown((await showTaskPassword(taskId)).password)
    } catch (failure) {
      showErrorToast(mailboxErrorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="flex min-w-0 items-center gap-1">
      <KeyRoundIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 font-mono [overflow-wrap:anywhere]">{shown ?? "••••••••"}</span>
      {shown ? <CopyIconButton text={shown} label="Copy the password" failed="This browser would not copy. Select the password and copy it by hand." /> : null}
      <Hint label={label}>
        <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={label} onClick={() => void toggle()}>
          {busy ? <Loader2Icon className="animate-spin" /> : shown === null ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
      </Hint>
    </span>
  )
}

/**
 * Get a number, for the provider's texted code. The number bought and the
 * code that came show here with the box shut, each with Copy. The server asks
 * the service about a waiting number by itself, so the strip's own read
 * brings the code. It is never typed by itself here (part 5).
 */
function NumberButton({ task }: { task: EmailTaskView }) {
  // One cancelled or ended with no code is of no use, so the button offers another.
  const number = task.number && (numberIsLive(task.number.status) || task.number.code) ? task.number : null
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1">
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" size="sm" variant="outline" aria-label={number ? `Phone number ${numberWords(number.digits)}` : undefined}>
            <SmartphoneIcon />
            {number ? <span className="tabular-nums">{numberWords(number.digits)}</span> : "Phone number"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-3">
          <NumberBox target={{ emailTaskId: task.id }} platform={task.provider} numberId={task.number?.id ?? null} where="this profile's proxy" />
        </PopoverContent>
      </Popover>
      {number ? <CopyIconButton text={number.digits} label="Copy the number" failed="This browser would not copy. Select the number and copy it by hand." /> : null}
      {number?.code ? (
        <>
          <span role="status">
            Code <span className="font-mono font-medium tabular-nums">{number.code}</span>
          </span>
          <CopyIconButton text={number.code} label="Copy the code" failed="This browser would not copy. Select the code and copy it by hand." />
        </>
      ) : null}
    </span>
  )
}

/**
 * Type the code (part 18), in the browser's header: the newest code from this
 * profile's mailboxes, or from the number of its sign-up, typed where the
 * cursor is.
 */
export function TypeCodeButton({ profileId, wordsClassName }: { profileId: string; wordsClassName: string }) {
  const [busy, setBusy] = React.useState(false)
  return (
    <Hint label="Types the newest code from this profile's mail or phone number where the cursor is">
      <DashboardToolbarButton
        type="button"
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await typeCodeHere(profileId)
          } catch (failure) {
            showErrorToast(mailboxErrorMessage(failure))
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? <Loader2Icon className="animate-spin" /> : <TextCursorInputIcon />}
        <span className={wordsClassName}>Type the code</span>
      </DashboardToolbarButton>
    </Hint>
  )
}

/** The icon Make an email carries in every menu. */
export const MAKE_EMAIL_ICON = <MailPlusIcon className="size-4" />
