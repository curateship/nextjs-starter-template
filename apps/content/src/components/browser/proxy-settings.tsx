import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { ApiKeyCard } from "@/components/video-editor/api-key-card"
import { CardGroup } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  getIpqsKeyErrorMessage,
  getProxySettingsErrorMessage,
  loadProxySettings,
  removeIpqsKey,
  saveIpqsKey,
  saveProxySettings,
  testIpqsKey,
  type ProxySettings,
} from "@/lib/api/browser/proxy-settings"
import type { LowestGrade, NetworkRule } from "@/lib/browser/proxy-rules"
import { PROXY_KIND_LABELS } from "@/lib/browser/wording"
import { NETWORK_NAMES, NETWORKS, type Network } from "@/lib/social/networks"
import { PROXY_KINDS, type ProxyKind } from "@/lib/social/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** A changed number saves itself this long after the last keystroke, as Settings → Browsers does. */
const SAVE_DELAY_MS = 1200

type Draft = Pick<ProxySettings, "limits" | "rules"> & { ipqsMonthlyCap: number }

const LOWEST_WORDS: Record<LowestGrade, string> = { watch: "Good or Watch", good: "Good only" }

/**
 * The last copy read or saved, kept for the page's life in the browser, so
 * coming back to the tab draws at once and reads again quietly (the shell's
 * Settings rule: no loading row on a tab already seen).
 */
let held: { draft: Draft; used: { used: number; month: string } } | null = null

/**
 * Settings → Proxies (`workspace/docs/browser/proxy-quality.md`): the
 * IPQualityScore key and this month's lookups, the limits a proxy's grade is
 * held to, and which proxies each network's accounts go out through. Every
 * change saves itself, with the outcome in the sticky header; there is no
 * Save button.
 */
function ProxySettingsPanel() {
  const [draft, setDraft] = React.useState<Draft | null>(held?.draft ?? null)
  const [used, setUsed] = React.useState(held?.used ?? { used: 0, month: "" })
  const setSaveStatus = useReportedSaveStatus()
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  React.useEffect(() => {
    loadProxySettings().then(
      ({ settings }) => {
        const next = { limits: settings.limits, rules: settings.rules, ipqsMonthlyCap: settings.ipqs.monthlyCap }
        const count = { used: settings.ipqs.used, month: settings.ipqs.month }
        held = { draft: next, used: count }
        setDraft(next)
        setUsed(count)
      },
      (error: unknown) => showErrorToast(getProxySettingsErrorMessage(error))
    )
  }, [])

  React.useEffect(() => () => clearTimeout(timer.current), [])

  async function save(next: Draft) {
    clearTimeout(timer.current)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      const saved = await saveProxySettings(next)
      const count = { used: saved.ipqs.used, month: saved.ipqs.month }
      held = { draft: next, used: count }
      setUsed(count)
      setSaveStatus("saved")
    } catch (error) {
      setSaveStatus("idle")
      showErrorToast(getProxySettingsErrorMessage(error))
    }
  }

  /** A typed number waits for the typing to stop; a tick or a pick saves at once. */
  function change(next: Draft, wait: boolean) {
    setDraft(next)
    clearTimeout(timer.current)
    if (wait) timer.current = setTimeout(() => void save(next), SAVE_DELAY_MS)
    else void save(next)
  }

  if (!draft) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Reading the proxy settings
      </p>
    )
  }

  const limits = draft.limits
  const setLimit = (key: keyof Draft["limits"], value: number) => change({ ...draft, limits: { ...limits, [key]: value } }, true)
  const setRule = (network: Network, rule: NetworkRule) => change({ ...draft, rules: { ...draft.rules, [network]: rule } }, false)
  const left = Math.max(0, draft.ipqsMonthlyCap - used.used)

  return (
    <CardGroup>
      <ApiKeyCard
        storageId="promo-proxy-ipqs-key"
        title="IPQualityScore"
        description="The blacklist check asks IPQualityScore about each proxy's outside address. The free plan allows 1,000 lookups a month; get a key at ipqualityscore.com. Without one, only the free spam lists are asked."
        company="IPQualityScore"
        notSet="The blacklist check needs one."
        removeWarning="The blacklist check stops asking IPQualityScore until a key is pasted again. The free spam lists are still asked."
        load={() => loadProxySettings().then(({ key }) => key)}
        save={saveIpqsKey}
        remove={removeIpqsKey}
        test={testIpqsKey}
        errorMessage={getIpqsKeyErrorMessage}
      />

      <CollapsibleSettingsCard
        storageId="promo-proxy-lookups"
        title="Blacklist lookups this month"
        description="A proxy is looked up when its outside address changes, when you press Test, and once a week."
        contentClassName="grid gap-4"
      >
        <p className="text-sm">
          {used.used} used, {left} left.
        </p>
        <NumberField
          id="promo-ipqs-cap"
          label="Lookups a month"
          hint="Your plan's allowance. The bell rings once when 9 in 10 are used."
          value={draft.ipqsMonthlyCap}
          min={1}
          max={10_000_000}
          inputClassName="w-full sm:w-32"
          onChange={(value) => change({ ...draft, ipqsMonthlyCap: value }, true)}
          onCommit={() => void save(draft)}
        />
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="promo-proxy-limits"
        title="Quality limits"
        description="What each check is held to. A changed limit grades every proxy again at once."
        contentClassName="grid gap-4 sm:grid-cols-2"
      >
        <NumberField
          id="promo-proxy-fast"
          label="Fast under, milliseconds"
          value={limits.fastMs}
          min={10}
          max={5_000}
          inputClassName="w-full sm:w-32"
          onChange={(value) => setLimit("fastMs", value)}
          onCommit={() => void save(draft)}
        />
        <NumberField
          id="promo-proxy-slow"
          label="Slow from, milliseconds"
          value={limits.slowMs}
          min={10}
          max={10_000}
          inputClassName="w-full sm:w-32"
          onChange={(value) => setLimit("slowMs", value)}
          onCommit={() => void save(draft)}
        />
        <NumberField
          id="promo-proxy-fraud-watch"
          label="Fraud score for Watch"
          value={limits.fraudWatch}
          min={1}
          max={100}
          inputClassName="w-full sm:w-32"
          onChange={(value) => setLimit("fraudWatch", value)}
          onCommit={() => void save(draft)}
        />
        <NumberField
          id="promo-proxy-fraud-bad"
          label="Fraud score counted as blacklisted"
          value={limits.fraudBad}
          min={1}
          max={100}
          inputClassName="w-full sm:w-32"
          onChange={(value) => setLimit("fraudBad", value)}
          onCommit={() => void save(draft)}
        />
      </CollapsibleSettingsCard>

      <CollapsibleSettingsCard
        storageId="promo-proxy-rules"
        title="Which proxies each network takes"
        description="The kinds hold for a browser profile; a phone uses any connection. A Bad proxy is never used on any network."
        contentClassName="grid gap-5"
      >
        {NETWORKS.map((network) => {
          const rule = draft.rules[network]
          const toggle = (kind: ProxyKind, on: boolean) => {
            const kinds = on ? [...rule.kinds, kind] : rule.kinds.filter((each) => each !== kind)
            if (!kinds.length) return showErrorToast("A network has to take at least one kind of proxy.")
            setRule(network, { ...rule, kinds: PROXY_KINDS.filter((each) => kinds.includes(each)) })
          }
          return (
            <div key={network} className="grid gap-2">
              <p className="text-sm font-medium">{NETWORK_NAMES[network]}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {PROXY_KINDS.map((kind) => (
                  <div key={kind} className="flex items-center gap-2">
                    <Checkbox
                      id={`promo-rule-${network}-${kind}`}
                      checked={rule.kinds.includes(kind)}
                      onCheckedChange={(checked) => toggle(kind, checked === true)}
                    />
                    <Label htmlFor={`promo-rule-${network}-${kind}`} className="font-normal">
                      {PROXY_KIND_LABELS[kind]}
                    </Label>
                  </div>
                ))}
                <Select value={rule.lowest} onValueChange={(value) => setRule(network, { ...rule, lowest: value as LowestGrade })}>
                  <SelectTrigger aria-label={`Grades ${NETWORK_NAMES[network]} takes`} className="h-8 w-fit sm:ml-auto">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(LOWEST_WORDS) as LowestGrade[]).map((lowest) => (
                      <SelectItem key={lowest} value={lowest}>
                        {LOWEST_WORDS[lowest]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )
        })}
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}

export default ProxySettingsPanel
