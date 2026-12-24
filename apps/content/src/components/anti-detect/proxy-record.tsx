import * as React from "react"
import { format } from "date-fns"
import { ActivityIcon, GlobeIcon, Loader2Icon, MonitorIcon, ShieldCheckIcon, WalletIcon } from "lucide-react"

import { ProxyGradeBadge } from "@/components/browser/proxy-grade-badge"
import { CheckRow, ProxyQualityLines } from "@/components/browser/proxy-quality-lines"
import type { RowMenuItem } from "@/components/crm/crm-row"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { PickDayRow, PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { getProxyErrorMessage, saveProxy, type ProxyView } from "@/lib/api/browser/proxies"
import { appName } from "@/lib/bans/options"
import { addressWords, PROXY_KIND_LABELS, proxyUsersCount, renewalText } from "@/lib/browser/wording"
import { PROXY_KINDS, PROXY_PROTOCOLS, type ProxyKind, type ProxyProtocol } from "@/lib/social/options"
import { showErrorToast } from "@/lib/toast/error-toast"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { plural } from "@/lib/format/plural"

type ProxyFields = Parameters<typeof saveProxy>[1]

const money = (dollars: number) => `$${dollars.toFixed(2)}`

/**
 * One proxy on the right of the Anti Detect dashboard's Proxies, drawn as
 * the shell's records are (Tyler, 12 Nov 2026: "the right panel is mostly
 * not using ui standards. Look at how shell does it").
 *
 * - **Header:** its name, kind, protocol and country, and its ⋮. The ⋮'s
 *   General tab holds its fields as grouped rows that each save themselves:
 *   name, kind, protocol, host, port, username and password, then what it
 *   costs a month and when it renews. The password row says "Stored" and
 *   only a typed password is sent, so the stored one never comes back out.
 *   Then Full check, and Delete in red.
 *   Then what the seller promised (`workspace/docs/browser/proxy-quality.md`):
 *   who sold it, the country paid for, whether it keeps its address and how
 *   long a sticky session holds.
 * - **Body:** grey `PanelCard`s of facts: Proxy check, with its grade, its
 *   outside address and every check as a tick or a cross with its reason,
 *   then Used by, What it costs.
 * - **Footer:** how many profiles and phones use it, and Full check.
 */
export function ProxyRecord({
  proxy,
  testing,
  actions,
  onTest,
  onChanged,
}: {
  proxy: ProxyView
  testing: boolean
  actions: RowMenuItem[]
  onTest: () => void
  onChanged: () => Promise<void>
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  // Bumped after a password is saved, so its box empties again.
  const [passwordSaves, setPasswordSaves] = React.useState(0)
  const bannedOn = Object.keys(proxy.bannedOn).map(appName).sort()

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

  const runAction = (action: RowMenuItem) => () => {
    setMenuOpen(false)
    action.onSelect()
  }

  return (
    <RecordFrame
      avatar={<GlobeIcon aria-hidden />}
      title={proxy.label || proxy.host}
      line={`${PROXY_KIND_LABELS[proxy.kind]} · ${proxy.protocol}${proxy.country ? ` · ${proxy.country}` : ""}`}
      hideLabel="Hide the proxy"
      actions={
        <TabbedMenu
          label="Proxy menu"
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <RecordMenuBody>
                  <PickGroup title="Proxy">
                    <TextPickRow id="proxy-label" label="Name" value={proxy.label} placeholder="US residential 3" onSave={(label) => saveField({ label })} />
                    <PickMenuRow
                      label="Kind"
                      value={PROXY_KIND_LABELS[proxy.kind]}
                      options={PROXY_KINDS.map((kind) => ({ value: kind, label: PROXY_KIND_LABELS[kind] }))}
                      selected={proxy.kind}
                      onPick={(kind) => void saveField({ kind: kind as ProxyKind })}
                    />
                    <PickMenuRow
                      label="Protocol"
                      value={proxy.protocol}
                      options={PROXY_PROTOCOLS.map((protocol) => ({ value: protocol, label: protocol }))}
                      selected={proxy.protocol}
                      onPick={(protocol) => void saveField({ protocol: protocol as ProxyProtocol })}
                    />
                  </PickGroup>
                  <PickGroup title="Where it is">
                    <TextPickRow id="proxy-host" label="Host" value={proxy.host} placeholder="gate.example.com" onSave={(host) => saveField({ host })} />
                    <TextPickRow
                      id="proxy-port"
                      label="Port"
                      value={String(proxy.port)}
                      inputMode="numeric"
                      onSave={(text) => {
                        const port = Number(text.trim())
                        if (!Number.isInteger(port) || port < 1 || port > 65_535) {
                          showErrorToast("A port is a whole number from 1 to 65535.")
                          return Promise.resolve(false)
                        }
                        return saveField({ port })
                      }}
                    />
                    <TextPickRow id="proxy-username" label="Username" value={proxy.username} onSave={(username) => saveField({ username })} />
                    <TextPickRow
                      key={passwordSaves}
                      id="proxy-password"
                      label="Password"
                      type="password"
                      value=""
                      shown={proxy.hasPassword ? "Stored" : ""}
                      placeholder={proxy.hasPassword ? "Stored. Type only to change it." : ""}
                      onSave={async (password) => {
                        const saved = await saveField({ password })
                        if (saved) setPasswordSaves((count) => count + 1)
                        return saved
                      }}
                    />
                  </PickGroup>
                  <PickGroup title="What it costs">
                    <TextPickRow
                      id="proxy-cost"
                      label="A month"
                      value={proxy.monthlyCost === null ? "" : proxy.monthlyCost.toFixed(2)}
                      shown={proxy.monthlyCost === null ? "" : money(proxy.monthlyCost)}
                      inputMode="decimal"
                      placeholder="12.00"
                      onSave={(text) => {
                        const typed = text.replace(/[$,\s]/g, "")
                        const cost = typed ? Number(typed) : null
                        if (cost !== null && (!Number.isFinite(cost) || cost < 0 || cost > 100_000)) {
                          showErrorToast("A proxy's monthly cost has to be an amount from 0 to 100000.")
                          return Promise.resolve(false)
                        }
                        return saveField({ monthlyCost: cost })
                      }}
                    />
                    <PickDayRow
                      label="Renews on"
                      value={proxy.renewsOn ? format(new Date(`${proxy.renewsOn}T00:00:00`), "MMM d, yyyy") : "Not set"}
                      empty={!proxy.renewsOn}
                      day={proxy.renewsOn ? new Date(`${proxy.renewsOn}T00:00:00`) : null}
                      onPick={(day) => void saveField({ renewsOn: day ? format(day, "yyyy-MM-dd") : null })}
                    />
                  </PickGroup>
                  <PickGroup title="What the seller promised">
                    <TextPickRow id="proxy-seller" label="Seller" value={proxy.seller} placeholder="Not said" onSave={(seller) => saveField({ seller })} />
                    <TextPickRow
                      id="proxy-bought-country"
                      label="Country paid for"
                      value={proxy.boughtCountry}
                      placeholder="US"
                      onSave={(text) => {
                        const country = text.trim().toUpperCase()
                        if (country && !/^[A-Z]{2}$/.test(country)) {
                          showErrorToast("A country paid for is two letters, such as US.")
                          return Promise.resolve(false)
                        }
                        return saveField({ boughtCountry: country })
                      }}
                    />
                    <PickMenuRow
                      label="Its address"
                      value={proxy.fixedAddress ? "Stays the same" : "May change"}
                      options={[
                        { value: "fixed", label: "Stays the same" },
                        { value: "rotating", label: "May change" },
                      ]}
                      selected={proxy.fixedAddress ? "fixed" : "rotating"}
                      onPick={(value) => void saveField({ fixedAddress: value === "fixed" })}
                    />
                    <TextPickRow
                      id="proxy-sticky"
                      label="Sticky for"
                      value={proxy.stickyMinutes === null ? "" : String(proxy.stickyMinutes)}
                      shown={proxy.stickyMinutes === null ? "" : `${proxy.stickyMinutes} ${plural(proxy.stickyMinutes, "minute")}`}
                      inputMode="numeric"
                      placeholder="Minutes"
                      onSave={(text) => {
                        const typed = text.trim()
                        const minutes = typed ? Number(typed) : null
                        if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 10_080)) {
                          showErrorToast("A sticky session is a whole number of minutes from 1 to 10080.")
                          return Promise.resolve(false)
                        }
                        return saveField({ stickyMinutes: minutes })
                      }}
                    />
                  </PickGroup>
                  <RecordMenuActions>
                    {actions
                      .filter((action) => !action.destructive)
                      .map((action) => (
                        <MenuAction key={action.label} icon={action.icon} onClick={runAction(action)}>
                          {action.label}
                        </MenuAction>
                      ))}
                    {actions
                      .filter((action) => action.destructive)
                      .map((action) => (
                        <MenuAction key={action.label} destructive icon={action.icon} onClick={runAction(action)}>
                          {action.label}
                        </MenuAction>
                      ))}
                  </RecordMenuActions>
                </RecordMenuBody>
              ),
            },
          ]}
        />
      }
      body={
        <>
          {/* Every check one by one, a tick or a cross with its reason (Tyler, 10 Dec 2026: "consolidate all
              the proxy status into one "Proxy check" block"). It took in Quality and How it is doing. */}
          {/* The grade's pill sits in the heading once the card is wide enough for "Proxy check" whole
              beside it (224px); a narrower panel (175px at 1280 wide) shows it as the first row instead. */}
          <PanelCard
            className="@container"
            icon={<ShieldCheckIcon />}
            storageId="promo-proxy-check"
            title="Proxy check"
            badge={<ProxyGradeBadge grade={proxy.grade} reasons={proxy.gradeReasons} dot className="hidden @[14rem]:inline-flex" />}
          >
            <DetailRows>
              <div className="@[14rem]:hidden">
                <DetailRow label="Grade" value={<ProxyGradeBadge grade={proxy.grade} reasons={proxy.gradeReasons} dot />} />
              </div>
              <DetailRow label="Outside address" value={addressWords(proxy.addresses)} />
            </DetailRows>
            <ProxyQualityLines lines={proxy.lines}>
              {/* A proxy in a counted ban is refused for that app (Bans task, part 13). */}
              {bannedOn.length ? <CheckRow verdict="bad" label="Bans" text={`Banned on ${bannedOn.join(", ")}.`} at={null} /> : null}
            </ProxyQualityLines>
            {proxy.fullCheckedAt ? null : <DetailNote>Run a Full check to grade it.</DetailNote>}
          </PanelCard>
          <PanelCard
            icon={<MonitorIcon />}
            storageId="promo-proxy-used-by"
            title="Used by"
            meta={proxy.usedBy.length + proxy.usedByPhones.length}
          >
            {proxy.usedBy.length || proxy.usedByPhones.length ? (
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
          <PanelCard
            icon={<WalletIcon />}
            storageId="promo-proxy-cost"
            title="What it costs"
            meta={proxy.monthlyCost === null ? undefined : `${money(proxy.monthlyCost)} a month`}
          >
            <DetailRows>
              <DetailRow label="A month" value={proxy.monthlyCost === null ? "No cost set" : money(proxy.monthlyCost)} />
              <DetailRow label="Renews" value={proxy.renewsOn ? renewalText(proxy.renewsOn) : "Not set"} />
            </DetailRows>
            <DetailNote>The bell rings three days before it renews.</DetailNote>
          </PanelCard>
        </>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">
              {proxyUsersCount(proxy) || "Not in use"}
            </span>
          </FooterState>
          <Button type="button" disabled={testing} onClick={onTest}>
            {testing ? <Loader2Icon className="animate-spin" /> : <ActivityIcon />}
            Full check
          </Button>
        </>
      }
    />
  )
}
