import * as React from "react"
import { ActivityIcon, GamepadIcon, SmartphoneIcon, UsersIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PhoneActionsPanel } from "@/components/phones/phone-actions-panel"
import { PhoneDetails } from "@/components/phones/phone-details"
import { PhoneHealthPanel } from "@/components/phones/phone-health-panel"
import { PhoneHistoryPanel } from "@/components/phones/phone-history-panel"
import { PhoneJobsPanel } from "@/components/phones/phone-jobs-panel"
import { PhoneScreen } from "@/components/phones/phone-screen-dialog"
import { FlatSections, PhoneSectionCard } from "@/components/phones/phone-section-card"
import { PhoneSetupPanel } from "@/components/phones/phone-setup-panel"
import { PhoneStatusText } from "@/components/phones/phone-status"
import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelCard } from "@/components/shared/panel-card"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import type { PhoneRecord, PhonesPage } from "@/lib/api/phones/phones"
import { bannedOnWords } from "@/lib/bans/options"
import { signedInWords } from "@/lib/browser/wording"
import { PHONE_KIND_WORDS } from "@/lib/phones/options"
import { phoneStatus, setupWarning } from "@/lib/phones/wording"

/** The tabs under the phone's header. */
type PhoneTab = "phone" | "health" | "jobs" | "history"
const PHONE_TABS: { value: PhoneTab; label: string }[] = [
  { value: "phone", label: "Phone" },
  { value: "health", label: "Health" },
  { value: "jobs", label: "Jobs" },
  // Out of the ⋮ (Tyler, 12 Nov 2026: "move history as its 4th tab").
  { value: "history", label: "History" },
]

/**
 * The open phone, on the right of the Anti Detect dashboard's Phones (Racks
 * dashboard, parts 107 to 117; Tyler, 5 Nov 2026: "phone detail and
 * screen"), in the shared record (`RecordFrame`).
 *
 * - **The dot** after its name is its status. It turns orange for a setup that
 *   needs a hand, a phone that is offline, or a ban on it.
 * - **The phone's box** comes first, its live screen with the tabs along its
 *   top. Health holds the setup check, and History the last actions.
 * - **Under it** are Details, Connection and Accounts.
 * - **Footer:** the typing and the phone's keys while its screen shows, then
 *   what its row offers. Control is offered only here, since the screen has it.
 *
 * The phone comes from the page's own list, so the panel follows the list's
 * 10-second read without asking again (part 110).
 */
export function PhonePanel({
  phone,
  page,
  actions,
  onChanged,
}: {
  phone: PhoneRecord | null
  page: PhonesPage
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  if (!phone) {
    return (
      <EmptyRecord
        title="Phone"
        icon={<SmartphoneIcon aria-hidden />}
        line="A phone opens here once there is one. Plug one into a rack with USB debugging allowed, or click New phone."
        hideLabel="Hide the phone"
      />
    )
  }
  return <OpenPhone key={phone.id} phone={phone} page={page} actions={actions} onChanged={onChanged} />
}

function OpenPhone({
  phone,
  page,
  actions,
  onChanged,
}: {
  phone: PhoneRecord
  page: PhonesPage
  actions: RecordAction[]
  onChanged: () => Promise<void>
}) {
  const [typingSlot, setTypingSlot] = React.useState<HTMLDivElement | null>(null)
  const controlRef = React.useRef<((on: boolean) => void) | null>(null)
  const [control, setControl] = React.useState(false)
  const [tab, setTab] = React.useState<PhoneTab>("phone")
  // Underlined, and as far apart as the panel has room for, so History is never past its edge.
  const tabs = (
    <DashboardTabs
      style="underline"
      className="my-0 w-full [&_[role=tablist]]:w-full [&_[role=tablist]]:max-w-80 [&_[role=tablist]]:justify-between [&_[role=tablist]]:gap-2"
      value={tab}
      onValueChange={(next) => setTab(next as PhoneTab)}
      tabs={PHONE_TABS}
    />
  )
  const { label, tone } = phoneStatus(phone)
  const warning = setupWarning(phone)
  const banned = bannedOnWords(phone.bannedOn)
  const flat = (node: React.ReactNode) => (
    <PhoneBox tabs={tabs}>
      <div className="grid min-w-0 gap-4 bg-card p-3">
        <FlatSections>{node}</FlatSections>
      </div>
    </PhoneBox>
  )

  return (
    <RecordFrame
      avatar={<SmartphoneIcon aria-hidden />}
      title={phone.name}
      line={[phone.model && phone.model !== phone.name ? phone.model : PHONE_KIND_WORDS[phone.kind], phone.shelfSlot.trim() ? `Slot ${phone.shelfSlot.trim()}` : ""]
        .filter(Boolean)
        .join(" · ")}
      status={{ label, dot: STATUS_DOT[tone] }}
      hideLabel="Hide the phone"
      body={
        <>
          {warning ? <RecordNotice onClick={tab === "health" ? undefined : () => setTab("health")}>{warning}</RecordNotice> : null}
          {phone.status === "offline" ? <RecordNotice>{`Offline: ${phone.offlineReason || "not seen by the rack"}`}</RecordNotice> : null}
          {banned ? <RecordNotice>{`Banned on ${banned}.`}</RecordNotice> : null}
          {/* Leaving the Phone tab closes the screen, as leaving the panel does, so control goes with it. */}
          {tab === "phone" ? (
            <PhoneScreen
              phone={phone}
              onChanged={onChanged}
              footer={typingSlot}
              controlRef={controlRef}
              onControl={setControl}
              frame={(screen) => <PhoneBox tabs={tabs}>{screen}</PhoneBox>}
            />
          ) : tab === "health" ? (
            flat(
              <>
                <PhoneHealthPanel phone={phone} />
                <PhoneSetupPanel phone={phone} onChanged={onChanged} />
              </>
            )
          ) : tab === "jobs" ? (
            flat(<PhoneJobsPanel phoneId={phone.id} />)
          ) : (
            flat(
              <>
                {/* Where it stands, at the head of its history (Tyler, 12 Nov 2026: "this belong in history"). */}
                <PhoneSectionCard storageId="promo-phone-history-now" title="Now" icon={<ActivityIcon />}>
                  <PhoneStatusText phone={phone} />
                </PhoneSectionCard>
                <PhoneActionsPanel phone={phone} onChanged={onChanged} />
                <PhoneHistoryPanel phoneId={phone.id} />
              </>
            )
          )}
          <PhoneDetails phone={phone} page={page} onSaved={onChanged} />
          <PanelCard icon={<UsersIcon />} storageId="anti-detect-phone-accounts" title="Accounts" meta={phone.accounts.length}>
            {phone.accounts.length ? (
              <ul className="grid gap-2 text-sm">
                {phone.accounts.map((account) => (
                  <li key={account.id} className="min-w-0 [overflow-wrap:anywhere]">
                    {signedInWords(account)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No account runs on it yet. An account picks this phone when it is added.</p>
            )}
          </PanelCard>
        </>
      }
      footer={
        <div className="grid w-full min-w-0 gap-2">
          {/* The typing, with the keys under it, only while the screen shows. */}
          {tab === "phone" ? <div ref={setTypingSlot} className="w-full min-w-0 empty:hidden" /> : null}
          <RecordFooter
            kind="anti-detect-phone"
            defaults={["control", "hold"]}
            label={`More for ${phone.name}`}
            actions={[
              ...(tab === "phone"
                ? [
                    {
                      tick: "control",
                      label: control ? "Stop control" : "Control",
                      icon: GamepadIcon,
                      primary: true,
                      act: () => controlRef.current?.(!control),
                    },
                  ]
                : []),
              ...actions,
            ]}
          />
        </div>
      }
    />
  )
}

/**
 * The phone's box on its right panel (Tyler, 12 Nov 2026: "make the tabs as
 * if its part of the phone", drawn as a rounded box with Phone, Health and
 * Jobs underlined in a white strip along its top): the tabs, a line, then
 * what the tab picked shows, the screen's picture on Phone.
 */
function PhoneBox({ tabs, children }: { tabs: React.ReactNode; children: React.ReactNode }) {
  return (
    // The box is the phone (Tyler's pick, 12 Nov 2026: "The box is the phone"): a phone's rounded corners and
    // outline, its screen under the tabs in a phone's shape on the Phone tab.
    <div className="mt-3.75 mb-3 overflow-hidden rounded-[2rem] border-[3px] border-muted-foreground/30">
      <div className="flex h-12 items-stretch border-b bg-card px-4">{tabs}</div>
      {children}
    </div>
  )
}
