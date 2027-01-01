import { format } from "date-fns"
import {
  CalendarIcon,
  ClockIcon,
  GlobeIcon,
  HashIcon,
  KeyRoundIcon,
  MapPinIcon,
  MonitorIcon,
  NetworkIcon,
  PinIcon,
  ServerIcon,
  ShapesIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserIcon,
  WalletIcon,
} from "lucide-react"

import { GRADE_TONE, ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { CheckRow, ProxyQualityLines } from "@/components/browser/proxy-quality-lines"
import { SecretRow } from "@/components/content-app/secret-row"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDayRow, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { countryName } from "@/lib/account-emails/mailbox"
import { getProxyErrorMessage, saveProxy, type ProxyView } from "@/lib/api/browser/proxies"
import { appName } from "@/lib/bans/options"
import { isExpired } from "@/lib/browser/proxy-picks"
import { GRADE_WORDS } from "@/lib/browser/proxy-quality"
import { addressWords, NOT_CHECKED_YET, PROXY_KIND_LABELS, PROXY_PROTOCOL_LABELS, renewalText } from "@/lib/browser/wording"
import { plural } from "@/lib/format/plural"
import { PROXY_KINDS, PROXY_PROTOCOLS, type ProxyKind, type ProxyProtocol } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"

type ProxyFields = Parameters<typeof saveProxy>[1]

const money = (dollars: number) => `$${dollars.toFixed(2)}`

/** Says what is wrong with what was typed and puts the old words back. */
const refuse = (why: string) => {
  showErrorToast(why)
  return false
}

/**
 * One proxy on the right of the Anti Detect dashboard's Proxies.
 *
 * - **Details** has every field as a line that saves itself, in four tabs:
 *   General with what it costs, Check, Address and Seller. The stored password
 *   never comes back out, so only a typed one is sent. Seller is what was
 *   promised (`workspace/docs/browser/proxy-quality.md`).
 * - **Check** is its outside address and every check as a tick or a cross with
 *   its reason, together as Tyler asked on 10 Dec 2026. The grade is the dot
 *   after its name.
 * - **Footer:** what its row offers, Full check first.
 */
export function ProxyRecord({ proxy, actions, onChanged }: { proxy: ProxyView; actions: RecordAction[]; onChanged: () => Promise<void> }) {
  const bannedOn = Object.keys(proxy.bannedOn).map(appName).sort()
  const country = proxy.country ? countryName(proxy.country) : ""
  const users = proxy.usedBy.length + proxy.usedByPhones.length

  /** Saves one change, with the rest of the proxy as it is; the stored password stays unless one is typed. */
  async function saveField(patch: Partial<ProxyFields>): Promise<boolean> {
    try {
      await saveProxy(proxy.id, {
        label: proxy.label,
        kind: proxy.kind,
        protocol: proxy.protocol,
        host: proxy.host,
        port: proxy.port,
        username: proxy.username,
        monthlyCost: proxy.monthlyCost,
        renewsOn: proxy.renewsOn,
        seller: proxy.seller,
        boughtCountry: proxy.boughtCountry,
        fixedAddress: proxy.fixedAddress,
        stickyMinutes: proxy.stickyMinutes,
        ...patch,
      })
      await onChanged()
      return true
    } catch (failure) {
      showErrorToast(getProxyErrorMessage(failure))
      return false
    }
  }

  return (
    <RecordFrame
      avatar={<GlobeIcon aria-hidden />}
      title={proxy.label || proxy.host}
      line={[PROXY_KIND_LABELS[proxy.kind], PROXY_PROTOCOL_LABELS[proxy.protocol], country].filter(Boolean).join(" · ")}
      status={{ label: proxy.grade ? GRADE_WORDS[proxy.grade] : NOT_CHECKED_YET, dot: STATUS_DOT[proxy.grade ? GRADE_TONE[proxy.grade] : "quiet"] }}
      hideLabel="Hide the proxy"
      body={
        <>
          {isExpired(proxy) ? <RecordNotice>Expired. It is past its renewal day and failing its tests, so no account is given it.</RecordNotice> : null}
          {bannedOn.length ? <RecordNotice>Banned on {bannedOn.join(", ")}.</RecordNotice> : null}
          <RecordDetails
            storageId="anti-detect-proxy-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow icon={<GlobeIcon />} label="Name" value={proxy.label} placeholder="US residential 3" onCommit={(label) => void saveField({ label })} />
                    <PropertyMenuRow
                      icon={<ShapesIcon />}
                      label="Kind"
                      value={PROXY_KIND_LABELS[proxy.kind]}
                      options={PROXY_KINDS.map((kind) => ({ value: kind, label: PROXY_KIND_LABELS[kind] }))}
                      selected={proxy.kind}
                      onPick={(kind) => void saveField({ kind: kind as ProxyKind })}
                    />
                    <PropertyMenuRow
                      icon={<NetworkIcon />}
                      label="Protocol"
                      value={PROXY_PROTOCOL_LABELS[proxy.protocol]}
                      options={PROXY_PROTOCOLS.map((protocol) => ({ value: protocol, label: PROXY_PROTOCOL_LABELS[protocol] }))}
                      selected={proxy.protocol}
                      onPick={(protocol) => void saveField({ protocol: protocol as ProxyProtocol })}
                    />
                    <PropertyFact icon={<MapPinIcon />} label="Country" value={country || NOT_CHECKED_YET} tone={country ? "plain" : "empty"} tip="Where its last test came out." />
                    <PropertyTextRow
                      icon={<WalletIcon />}
                      label="A month"
                      value={proxy.monthlyCost === null ? "" : proxy.monthlyCost.toFixed(2)}
                      shown={proxy.monthlyCost === null ? "" : money(proxy.monthlyCost)}
                      before="$"
                      inputMode="decimal"
                      placeholder="12.00"
                      onCommit={(text) => {
                        const typed = text.replace(/[$,\s]/g, "")
                        const cost = typed ? Number(typed) : null
                        if (cost !== null && (!Number.isFinite(cost) || cost < 0 || cost > 100_000)) {
                          return refuse("A proxy's monthly cost has to be an amount from 0 to 100000.")
                        }
                        void saveField({ monthlyCost: cost })
                      }}
                    />
                    <PropertyDayRow
                      icon={<CalendarIcon />}
                      label="Renews on"
                      value={proxy.renewsOn ? renewalText(proxy.renewsOn) : "None"}
                      tone={proxy.renewsOn ? "plain" : "empty"}
                      tip="The bell rings three days before it renews."
                      day={proxy.renewsOn ? new Date(`${proxy.renewsOn}T00:00:00`) : null}
                      clearLabel="Clear the day"
                      onPick={(day) => void saveField({ renewsOn: day ? format(day, "yyyy-MM-dd") : null })}
                    />
                  </PropertyRows>
                ),
              },
              {
                key: "check",
                name: "Check",
                lines: (
                  <>
                    <PropertyRows>
                      <PropertyFact icon={<ShieldCheckIcon />} label="Grade" value={<ProxyGradeBadge grade={proxy.grade} reasons={proxy.gradeReasons} />} />
                      <PropertyFact icon={<MapPinIcon />} label="Outside address" value={addressWords(proxy.addresses)} />
                    </PropertyRows>
                    <ProxyQualityLines lines={proxy.lines}>
                      {/* A proxy in a counted ban is refused for that app (Bans task, part 13). */}
                      {bannedOn.length ? <CheckRow verdict="bad" label="Bans" text={`Banned on ${bannedOn.join(", ")}.`} at={null} /> : null}
                    </ProxyQualityLines>
                    {proxy.fullCheckedAt ? null : <DetailNote>Run a Full check to grade it.</DetailNote>}
                  </>
                ),
              },
              {
                key: "address",
                name: "Address",
                lines: (
                  <PropertyRows>
                    <PropertyTextRow icon={<ServerIcon />} label="Host" value={proxy.host} placeholder="gate.example.com" onCommit={(host) => void saveField({ host })} />
                    <PropertyTextRow
                      icon={<HashIcon />}
                      label="Port"
                      value={String(proxy.port)}
                      inputMode="numeric"
                      onCommit={(text) => {
                        const port = Number(text)
                        if (!Number.isInteger(port) || port < 1 || port > 65_535) return refuse("A port is a whole number from 1 to 65535.")
                        void saveField({ port })
                      }}
                    />
                    <PropertyTextRow icon={<UserIcon />} label="Username" value={proxy.username} onCommit={(username) => void saveField({ username })} />
                    <SecretRow icon={<KeyRoundIcon />} label="Password" stored={proxy.hasPassword} onSave={(password) => saveField({ password })} />
                  </PropertyRows>
                ),
              },
            ]}
          />
          <PanelCard icon={<StoreIcon />} storageId="promo-proxy-seller" title="Seller">
            <PropertyRows>
              <PropertyTextRow icon={<StoreIcon />} label="Name" value={proxy.seller} name="Seller" onCommit={(seller) => void saveField({ seller })} />
              <PropertyTextRow
                icon={<MapPinIcon />}
                label="Country"
                name="Country paid for"
                value={proxy.boughtCountry}
                shown={proxy.boughtCountry ? countryName(proxy.boughtCountry) : ""}
                tip="Two letters, such as US. A proxy that comes out somewhere else is marked."
                placeholder="US"
                onCommit={(text) => {
                  const bought = text.toUpperCase()
                  if (bought && !/^[A-Z]{2}$/.test(bought)) return refuse("A country paid for is two letters, such as US.")
                  void saveField({ boughtCountry: bought })
                }}
              />
              <PropertyMenuRow
                icon={<PinIcon />}
                label="Its address"
                value={proxy.fixedAddress ? "Stays the same" : "May change"}
                options={[
                  { value: "fixed", label: "Stays the same" },
                  { value: "rotating", label: "May change" },
                ]}
                selected={proxy.fixedAddress ? "fixed" : "rotating"}
                onPick={(value) => void saveField({ fixedAddress: value === "fixed" })}
              />
              <PropertyTextRow
                icon={<ClockIcon />}
                label="Sticky for"
                name="Minutes a sticky session holds"
                value={proxy.stickyMinutes === null ? "" : String(proxy.stickyMinutes)}
                shown={proxy.stickyMinutes === null ? "" : `${proxy.stickyMinutes} ${plural(proxy.stickyMinutes, "minute")}`}
                inputMode="numeric"
                onCommit={(text) => {
                  const minutes = text ? Number(text) : null
                  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 10_080)) {
                    return refuse("A sticky session is a whole number of minutes from 1 to 10080.")
                  }
                  void saveField({ stickyMinutes: minutes })
                }}
              />
            </PropertyRows>
          </PanelCard>
          <PanelCard icon={<MonitorIcon />} storageId="promo-proxy-used-by" title="Used by" meta={users}>
            {users ? (
              <ul className="grid gap-2">
                {proxy.usedBy.map((user) => (
                  <li key={user.id} className="truncate text-sm font-medium">
                    {user.name}
                  </li>
                ))}
                {proxy.usedByPhones.map((phone) => (
                  <li key={phone.id} className="flex min-w-0 items-center gap-2 text-sm">
                    <span className="truncate font-medium">{phone.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">Phone</span>
                  </li>
                ))}
              </ul>
            ) : (
              <DetailNote>No browser profile or phone uses it yet.</DetailNote>
            )}
          </PanelCard>
        </>
      }
      footer={<RecordFooter kind="anti-detect-proxy" defaults={["check", "seller-note", "replace", "release"]} label="More for this proxy" actions={actions} />}
    />
  )
}
