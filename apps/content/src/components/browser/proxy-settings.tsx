import * as React from "react"
import { GaugeIcon, NetworkIcon, ShieldAlertIcon } from "lucide-react"

import { ApiKeyField } from "@/components/content-app/app-settings/api-key"
import { TextLink } from "@/components/content-app/text-link"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Label } from "@/components/ui/label"
import { NumberField } from "@/components/ui/number-field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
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

/** A changed number saves itself this long after the last keystroke, as Browsers does. */
const SAVE_DELAY_MS = 1200

type Draft = Pick<ProxySettings, "limits" | "rules"> & { ipqsMonthlyCap: number }

const LOWEST_WORDS: Record<LowestGrade, string> = { watch: "Good or Watch", good: "Good only" }

/**
 * The last copy read or saved, kept for the page's life in the browser, so
 * coming back to it draws at once and reads again quietly (the shell's
 * Settings rule: no loading row on a tab already seen).
 */
let held: { draft: Draft; used: { used: number; month: string } } | null = null

/** The IPQualityScore key's status alone, for its box. */
const loadIpqsKey = () => loadProxySettings().then(({ key }) => key)

/** Keeps the last read or save for the next visit. A helper, so the panel never writes a module value itself. */
function hold(next: { draft: Draft; used: { used: number; month: string } }) {
  held = next
}

/**
 * Proxies in the ⋮ of Anti Detect (`workspace/docs/browser/proxy-quality.md`): the
 * IPQualityScore key and this month's lookups, the limits a proxy's grade is
 * held to, and which proxies each network's accounts go out through. Every
 * change saves itself, with the outcome in the sticky header; there is no
 * Save button.
 */
function ProxySettingsPanel() {
  const [draft, setDraft] = React.useState<Draft | null>(held?.draft ?? null)
  const [used, setUsed] = React.useState(held?.used ?? { used: 0, month: "" })
  const setSaveStatus = useReportedSaveStatus()
  // Leaving the tab sends a save still waiting.
  const { later: saveLater, cancel: cancelWaiting } = useSaveAfterTyping(SAVE_DELAY_MS)
  // A failed read says why in place, with Try again, rather than spinning forever (Polish/13 Part 16).
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reads, setReads] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadProxySettings().then(
      ({ settings }) => {
        const next = { limits: settings.limits, rules: settings.rules, ipqsMonthlyCap: settings.ipqs.monthlyCap }
        const count = { used: settings.ipqs.used, month: settings.ipqs.month }
        hold({ draft: next, used: count })
        if (!live) return
        setDraft(next)
        setUsed(count)
      },
      (error: unknown) => {
        if (live) setLoadError(getProxySettingsErrorMessage(error))
      }
    )
    return () => {
      live = false
    }
  }, [reads])

  async function save(next: Draft) {
    cancelWaiting()
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      const saved = await saveProxySettings(next)
      const count = { used: saved.ipqs.used, month: saved.ipqs.month }
      hold({ draft: next, used: count })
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
    cancelWaiting()
    if (wait) saveLater(() => void save(next))
    else void save(next)
  }

  if (!draft) {
    return loadError ? (
      <ErrorRow
        message={loadError}
        onRetry={() => {
          setLoadError(null)
          setReads((count) => count + 1)
        }}
      />
    ) : (
      <LoadingRow label="Reading the proxy settings" />
    )
  }

  const limits = draft.limits
  const setLimit = (key: keyof Draft["limits"], value: number) => change({ ...draft, limits: { ...limits, [key]: value } }, true)
  const setRule = (network: Network, rule: NetworkRule) => change({ ...draft, rules: { ...draft.rules, [network]: rule } }, false)
  const left = Math.max(0, draft.ipqsMonthlyCap - used.used)

  return (
    <>
      <MenuBand form storageId="promo-proxy-ipqs-key" icon={<ShieldAlertIcon />} title="Blacklist check" tip="Asks IPQualityScore about each proxy's outside address when it changes, when you click Test, and once a week. Without a key, only the free spam lists are asked.">
        <ApiKeyField
          storageId="promo-proxy-ipqs-key"
          label="IPQualityScore key"
          company="IPQualityScore"
          notSet="The blacklist check needs one."
          help={
            <>
              Get a key at <TextLink href="https://www.ipqualityscore.com">ipqualityscore.com</TextLink>. The free plan allows 1,000 lookups a month.
            </>
          }
          removeWarning="The blacklist check stops asking IPQualityScore until a key is pasted again. The free spam lists are still asked."
          load={loadIpqsKey}
          save={saveIpqsKey}
          remove={removeIpqsKey}
          test={testIpqsKey}
          errorMessage={getIpqsKeyErrorMessage}
        />
        <NumberField
          id="promo-ipqs-cap"
          label="Lookups a month"
          hint="Your plan's allowance. The bell rings once when 9 in 10 are used."
          value={draft.ipqsMonthlyCap}
          min={1}
          max={10_000_000}
          inputClassName="w-full"
          onChange={(value) => change({ ...draft, ipqsMonthlyCap: value }, true)}
          onCommit={() => void save(draft)}
        />
        <p className="text-sm text-muted-foreground tabular-nums">
          {used.used.toLocaleString("en-US")} used this month, {left.toLocaleString("en-US")} left.
        </p>
      </MenuBand>

      <MenuBand
        form
        storageId="promo-proxy-limits"
        icon={<GaugeIcon />}
        title="Quality limits"
        tip="What each check is held to. A changed limit grades every proxy again at once."
      >
        <NumberField
          id="promo-proxy-fast"
          label="Fast under, milliseconds"
          value={limits.fastMs}
          min={10}
          max={5_000}
          inputClassName="w-full"
          onChange={(value) => setLimit("fastMs", value)}
          onCommit={() => void save(draft)}
        />
        <NumberField
          id="promo-proxy-slow"
          label="Slow from, milliseconds"
          value={limits.slowMs}
          min={10}
          max={10_000}
          inputClassName="w-full"
          onChange={(value) => setLimit("slowMs", value)}
          onCommit={() => void save(draft)}
        />
        <NumberField
          id="promo-proxy-fraud-watch"
          label="Fraud score for Watch"
          value={limits.fraudWatch}
          min={1}
          max={100}
          inputClassName="w-full"
          onChange={(value) => setLimit("fraudWatch", value)}
          onCommit={() => void save(draft)}
        />
        <NumberField
          id="promo-proxy-fraud-bad"
          label="Fraud score counted as blacklisted"
          value={limits.fraudBad}
          min={1}
          max={100}
          inputClassName="w-full"
          onChange={(value) => setLimit("fraudBad", value)}
          onCommit={() => void save(draft)}
        />
      </MenuBand>

      <MenuBand
        form
        storageId="promo-proxy-rules"
        icon={<NetworkIcon />}
        title="Which proxies each network takes"
        tip="The kinds hold for a browser profile; a phone uses any connection. A Bad proxy is never used on any network."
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
                  <SelectTrigger aria-label={`Grades ${NETWORK_NAMES[network]} takes`} className="w-full">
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
      </MenuBand>
    </>
  )
}

export default ProxySettingsPanel
