import { Link } from "@tanstack/react-router"
import { AppWindowIcon, BanIcon, CalendarIcon, GlobeIcon, MessageSquareIcon, ShapesIcon, SmartphoneIcon, StoreIcon, UsersIcon, WalletIcon } from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { textLinkClassName } from "@/components/content-app/text-link"
import { CopyIconButton } from "@/components/content-app/copy-icon-button"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NetworkIcon } from "@/components/social/network-icon"
import { countryName } from "@/lib/account-emails/mailbox"
import type { NumberAccount, NumberView } from "@/lib/api/phone-numbers"
import { appName, bannedOnWords } from "@/lib/bans/options"
import { formatDate } from "@/lib/format/format-time"
import {
  dollars,
  NUMBER_APP_LABELS,
  NUMBER_KIND_LABELS,
  NUMBER_SERVICE_NAMES,
  NUMBER_STATUS_LABELS,
  NUMBER_TOP_UP_URLS,
  numberStatus,
  numberWords,
} from "@/lib/phone-numbers/options"
import { handleWords, isNetwork } from "@/lib/social/networks"
import { cn } from "@/lib/utils"

const STATE_WORDS: Record<NumberAccount["state"], string> = { in_use: "In use", banned: "Banned", retired: "Retired" }

/**
 * One phone number on the right of Anti Detect's Numbers
 * (`workspace/docs/phone-numbers.md`), in the shared record: what it is and
 * the apps it was banned on, its accounts, banned and retired ones too, and
 * what it cost and when it renews. The footer offers what its row does.
 */
export function NumberRecord({ number, actions }: { number: NumberView; actions: RecordAction[] }) {
  const banned = bannedOnWords(number.bannedOn)
  const status = numberStatus(number)
  const apps = number.apps.map((app) => NUMBER_APP_LABELS[app]).join(", ")

  const renews = number.kind === "rented" && number.endsAt !== null
  const cost = (
    <>
      <PropertyFact icon={<WalletIcon />} label={number.kind === "rented" ? "Paid so far" : "Cost"} value={dollars(number.costCents)} />
      {renews && number.endsAt ? (
        <PropertyFact icon={<CalendarIcon />} label={number.status === "active" ? "Renews" : "Ends"} value={formatDate(number.endsAt)} />
      ) : null}
      <PropertyFact icon={<CalendarIcon />} label="Bought" value={formatDate(number.createdAt)} />
      <DetailNote>
        Paid from your {NUMBER_SERVICE_NAMES[number.service]} balance.{" "}
        <a href={NUMBER_TOP_UP_URLS[number.service]} target="_blank" rel="noreferrer" className={textLinkClassName}>
          Top up
        </a>
      </DetailNote>
    </>
  )

  return (
    <RecordFrame
      avatar={<SmartphoneIcon aria-hidden />}
      title={numberWords(number.digits)}
      line={`${countryName(number.country)} · ${NUMBER_SERVICE_NAMES[number.service]} · ${NUMBER_KIND_LABELS[number.kind]}`}
      status={{ label: status.label, dot: STATUS_DOT[status.tone] }}
      hideLabel="Hide the number"
      body={
        <>
          {banned ? (
            <RecordNotice>
              {`Banned on ${banned}. A new account of an app it was banned on is refused on this number. Every other account on it went at half pace for 2 days after each ban.`}
            </RecordNotice>
          ) : null}
          <RecordDetails
            storageId="anti-detect-number-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyFact icon={<SmartphoneIcon />} label="State" value={NUMBER_STATUS_LABELS[number.status]} />
                    <PropertyFact
                      icon={<MessageSquareIcon />}
                      label="Last code"
                      tone={number.lastCode ? "plain" : "empty"}
                      value={
                        number.lastCode ? (
                          <span className="flex items-center gap-1">
                            {`${number.lastCode}${number.lastCodeAt ? `, ${editedWhen(number.lastCodeAt)}` : ""}`}
                            <CopyIconButton text={number.lastCode} label="Copy the code" failed="This browser would not copy. Select the code and copy it by hand." />
                          </span>
                        ) : (
                          "None yet"
                        )
                      }
                    />
                    <PropertyFact icon={<AppWindowIcon />} label="Bought for" value={apps || "None"} tone={apps ? "plain" : "empty"} />
                    <PropertyFact icon={<GlobeIcon />} label="Country" value={countryName(number.country)} />
                    <PropertyFact icon={<StoreIcon />} label="Service" value={NUMBER_SERVICE_NAMES[number.service]} />
                    <PropertyFact icon={<ShapesIcon />} label="Kind" value={NUMBER_KIND_LABELS[number.kind]} />
                    <PropertyFact icon={<BanIcon />} label="Banned on" value={banned || "None"} tone={banned ? "plain" : "empty"} />
                    {/* One or two lines never make a tab, so only a number that renews has one. */}
                    {renews ? null : cost}
                  </PropertyRows>
                ),
              },
              renews && { key: "cost", name: "Cost", lines: <PropertyRows>{cost}</PropertyRows> },
            ]}
          />
          <PanelCard icon={<UsersIcon />} storageId="promo-number-accounts" title="Accounts" meta={number.accounts.length}>
            {number.accounts.length ? (
              <ul className="grid gap-2.5">
                {number.accounts.map((account) => (
                  <li key={account.id} className="grid min-w-0 gap-0.5 text-sm">
                    <span className="flex min-w-0 items-start gap-2">
                      {isNetwork(account.platform) ? (
                        <span className="pt-0.5">
                          <NetworkIcon network={account.platform} />
                        </span>
                      ) : null}
                      <Link to="/admin/projects" search={{ section: "accounts", open: account.id }} className="min-w-0 font-medium [overflow-wrap:anywhere] hover:underline">
                        {account.handle ? handleWords(account.platform, account.handle) : `${appName(account.platform)} account, not signed in`}
                      </Link>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      <span className={cn(account.state === "banned" ? "text-destructive" : "text-muted-foreground")}>{STATE_WORDS[account.state]}</span>
                      {" · "}
                      {account.project?.name ?? "No project"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <DetailNote>No account is on this number. A number bought in the add-account window waits here until an account is added with it.</DetailNote>
            )}
          </PanelCard>
        </>
      }
      footer={<RecordFooter kind="anti-detect-number" defaults={["cancel", "stop-renewing", "copy-number"]} label="More for this number" actions={actions} />}
    />
  )
}
