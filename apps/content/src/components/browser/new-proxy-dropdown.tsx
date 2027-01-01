import * as React from "react"
import { format } from "date-fns"

import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getProxyErrorMessage, saveProxy, testPasted } from "@/lib/api/browser/proxies"
import { PROXY_KIND_LABELS, PROXY_PROTOCOL_LABELS } from "@/lib/browser/wording"
import { PROXY_KINDS, PROXY_PROTOCOLS, type ProxyKind, type ProxyProtocol } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { asSentence } from "@/lib/video/as-sentence"

/** The Kind box's first choice: leave it to the network check (part 47). */
const FROM_NETWORK = "from-network"

type Form = {
  label: string
  kind: ProxyKind | typeof FROM_NETWORK
  protocol: ProxyProtocol
  host: string
  port: string
  username: string
  password: string
  seller: string
  boughtCountry: string
  /** Dollars a month as typed, or "". */
  monthlyCost: string
  /** "2026-11-03", or "". */
  renewsOn: string
}

const EMPTY: Form = {
  label: "",
  kind: FROM_NETWORK,
  protocol: "http",
  host: "",
  port: "",
  username: "",
  password: "",
  seller: "",
  boughtCountry: "",
  monthlyCost: "",
  renewsOn: "",
}

/**
 * New proxy, under the Proxies header's button, in the shell's
 * `NewRecordDropdown` (Tyler, 9 Dec 2026: "Clicking on add new proxy should
 * open a popover and not a modal"). The name first, the rest in pairs, and
 * Create proxy at the bottom right. Clicking away keeps what was typed.
 *
 * Create tests the proxy first. One that answers is saved and fully checked,
 * so it arrives graded (part 48). One that does not answer is not saved: the
 * reason shows under the fields and the button turns into Save anyway.
 */
export function NewProxyDropdown({
  open,
  onOpenChange,
  trigger,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: React.ReactNode
  onSaved: (id: string) => Promise<void>
}) {
  const [form, setForm] = React.useState(EMPTY)
  const [busy, setBusy] = React.useState(false)
  const [stage, setStage] = React.useState<string | null>(null)
  /** Why the test failed, once it has; Create then saves anyway. */
  const [failed, setFailed] = React.useState<string | null>(null)
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => ({ ...current, [key]: value }))
    setFailed(null)
  }

  async function create() {
    const port = Number.parseInt(form.port, 10)
    const costText = form.monthlyCost.replace(/[$,\s]/g, "")
    const cost = costText ? Number(costText) : null
    if (cost !== null && (!Number.isFinite(cost) || cost < 0 || cost > 100_000)) {
      return showErrorToast("A proxy's monthly cost has to be an amount from 0 to 100000.")
    }
    const country = form.boughtCountry.trim().toUpperCase()
    if (country && !/^[A-Z]{2}$/.test(country)) return showErrorToast("A country paid for is two letters, such as US.")
    if (!form.host.trim()) return showErrorToast("A proxy needs a host.")
    if (!Number.isInteger(port) || port < 1 || port > 65_535) return showErrorToast("A proxy port has to be a number between 1 and 65535.")
    setBusy(true)
    try {
      if (failed === null) {
        setStage("Testing it")
        const auth = form.username ? `${encodeURIComponent(form.username)}:${encodeURIComponent(form.password)}@` : ""
        const [answer] = await testPasted([{ line: 1, text: `${form.protocol}://${auth}${form.host.trim()}:${port}` }])
        if (!answer?.ok) {
          setFailed(answer?.reason ?? "it did not answer")
          return
        }
      }
      setStage("Saving it and running every check")
      const { id } = await saveProxy(null, {
        label: form.label,
        kind: form.kind === FROM_NETWORK ? "residential" : form.kind,
        kindGuessed: form.kind === FROM_NETWORK,
        protocol: form.protocol,
        host: form.host,
        port,
        username: form.username,
        ...(form.password ? { password: form.password } : {}),
        monthlyCost: cost,
        renewsOn: form.renewsOn || null,
        seller: form.seller,
        boughtCountry: country,
      })
      setForm(EMPTY)
      setFailed(null)
      onOpenChange(false)
      await onSaved(id)
    } catch (error) {
      showErrorToast(getProxyErrorMessage(error))
    } finally {
      setStage(null)
      setBusy(false)
    }
  }

  return (
    <NewRecordDropdown
      label="New proxy"
      open={open}
      onOpenChange={onOpenChange}
      submitLabel={failed === null ? "Create proxy" : "Save anyway"}
      busy={busy}
      onSubmit={() => void create()}
      trigger={trigger}
      wide
    >
      <div className="grid gap-2">
        <Label htmlFor="new-proxy-label">Name</Label>
        <Input id="new-proxy-label" autoFocus value={form.label} placeholder="US residential 3" onChange={(event) => set("label", event.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-kind">Kind</Label>
          <Select value={form.kind} onValueChange={(value) => set("kind", value as Form["kind"])}>
            <SelectTrigger id="new-proxy-kind" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={FROM_NETWORK}>From its network</SelectItem>
              {PROXY_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {PROXY_KIND_LABELS[kind]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-protocol">Protocol</Label>
          <Select value={form.protocol} onValueChange={(value) => set("protocol", value as ProxyProtocol)}>
            <SelectTrigger id="new-proxy-protocol" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROXY_PROTOCOLS.map((protocol) => (
                <SelectItem key={protocol} value={protocol}>
                  {PROXY_PROTOCOL_LABELS[protocol]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-host">Host</Label>
          <Input id="new-proxy-host" value={form.host} placeholder="gate.example.com" onChange={(event) => set("host", event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-port">Port</Label>
          <Input id="new-proxy-port" inputMode="numeric" value={form.port} placeholder="8080" onChange={(event) => set("port", event.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-username">Username</Label>
          <Input id="new-proxy-username" autoComplete="off" value={form.username} onChange={(event) => set("username", event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-password">Password</Label>
          <Input
            id="new-proxy-password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(event) => set("password", event.target.value)}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-seller">Seller</Label>
          <Input id="new-proxy-seller" value={form.seller} placeholder="Not said" onChange={(event) => set("seller", event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-country">Country paid for</Label>
          <Input id="new-proxy-country" value={form.boughtCountry} placeholder="US" maxLength={2} onChange={(event) => set("boughtCountry", event.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-cost">Cost a month ($)</Label>
          <Input id="new-proxy-cost" inputMode="decimal" value={form.monthlyCost} placeholder="12.00" onChange={(event) => set("monthlyCost", event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="new-proxy-renews">Renews on</Label>
          <DatePicker
            id="new-proxy-renews"
            placeholder="Not set"
            value={form.renewsOn ? new Date(`${form.renewsOn}T00:00:00`) : undefined}
            onChange={(date) => set("renewsOn", date ? format(date, "yyyy-MM-dd") : "")}
          />
        </div>
      </div>
      {failed !== null ? (
        <p className="text-sm text-destructive" aria-live="polite">
          Its test failed. {asSentence(failed)} Fix it, or save it anyway and run a Full check later.
        </p>
      ) : stage ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {stage}
        </p>
      ) : null}
    </NewRecordDropdown>
  )
}
