import * as React from "react"
import { EyeIcon, EyeOffIcon, KeyRoundIcon, Loader2Icon, MailPlusIcon, SmartphoneIcon, TextCursorInputIcon } from "lucide-react"

import { AddAccountFor } from "@/components/anti-detect/add-account-for"
import { NumberBox } from "@/components/phone-numbers/number-box"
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
 * anything.
 */
export function EmailTaskStrip({ profileId, onChanged }: { profileId: string; onChanged: () => Promise<void> }) {
  const [task, setTask] = React.useState<EmailTaskView | null>(null)
  const [busy, setBusy] = React.useState("")
  const [adding, setAdding] = React.useState(false)

  const read = React.useCallback(async () => {
    try {
      setTask(await loadEmailTask(profileId))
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

  if (!task) return null

  const provider = EMAIL_PROVIDER_NAMES[task.provider]
  const act = (label: string, name: string, work: () => Promise<unknown>, options: { primary?: boolean; lists?: boolean; spins?: boolean } = {}) => (
    <Button type="button" size="sm" variant={options.primary ? "default" : "outline"} disabled={busy !== "" || options.spins} onClick={() => void run(name, work, options.lists)}>
      {busy === name || options.spins ? <Loader2Icon className="animate-spin" /> : null}
      {label}
    </Button>
  )
  const stop = (label = "Stop") => act(label, "end", () => actOnEmailTask(task.id, "end"), { lists: true })
  const save = (label = "Save") => act(label, "save", () => actOnEmailTask(task.id, "save"), { primary: true, lists: true })
  const look = (label: string, primary = true) => act(label, "look", () => actOnEmailTask(task.id, "look"), { primary, spins: task.working })
  const type = act("Type the password", "password", () => typePasswordHere(task.id))

  return (
    <section aria-label="The email in the making" className="grid shrink-0 gap-2 border-b bg-muted/40 px-4 py-3 text-sm">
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
                <Button type="button" size="sm" disabled={busy !== "" || adding} onClick={() => setAdding(true)}>
                  Add account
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
          onClose={() => setAdding(false)}
          onAdded={async () => {
            setAdding(false)
            await run("end", () => actOnEmailTask(task.id, "end"), true)
          }}
        />
      ) : null}
    </section>
  )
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
  if (task.state === "joining" && isSignUpNetwork(task.network)) return `Sign up on ${NETWORK_NAMES[task.network]} below with ${task.email.address}, then Add account.`
  return `${task.email.address} is saved.`
}

/** The network picked before the sign-up first; the one open now is not offered again. */
function networksFor(task: EmailTaskView): SignUpNetwork[] {
  if (task.state === "joining") return SIGN_UP_NETWORKS.filter((network) => network !== task.network)
  return [...SIGN_UP_NETWORKS].sort((a, b) => Number(b === task.network) - Number(a === task.network))
}

/** The password in the making, only behind its eye. */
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
    <span className="flex items-center gap-1">
      <KeyRoundIcon aria-hidden className="size-4 text-muted-foreground" />
      <span className="font-mono">{shown ?? "••••••••"}</span>
      <Hint label={label}>
        <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={label} onClick={() => void toggle()}>
          {busy ? <Loader2Icon className="animate-spin" /> : shown === null ? <EyeIcon /> : <EyeOffIcon />}
        </Button>
      </Hint>
    </span>
  )
}

/** Get a number, for the provider's texted code. It is never typed by itself here (part 5). */
function NumberButton({ task }: { task: EmailTaskView }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          <SmartphoneIcon />
          Phone number
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-3">
        <NumberBox target={{ emailTaskId: task.id }} platform={task.provider} numberId={task.numberId} where="this profile's proxy" />
      </PopoverContent>
    </Popover>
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
