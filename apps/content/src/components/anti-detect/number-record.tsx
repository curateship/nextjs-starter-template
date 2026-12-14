import * as React from "react"
import { Link } from "@tanstack/react-router"
import { BanIcon, CopyIcon, Loader2Icon, ReceiptIcon, SmartphoneIcon, UsersIcon } from "lucide-react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { FooterState, RecordFrame } from "@/components/crm/record-frame"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Hint } from "@/components/social/hint"
import { NetworkIcon } from "@/components/social/network-icon"
import { Button } from "@/components/ui/button"
import { countryName } from "@/lib/account-emails/mailbox"
import type { NumberAccount, NumberView } from "@/lib/api/phone-numbers"
import { appName, bannedOnWords } from "@/lib/bans/options"
import { formatTimeAgo } from "@/lib/format/format-time"
import {
  dollars,
  NUMBER_APP_LABELS,
  NUMBER_KIND_LABELS,
  NUMBER_SERVICE_NAMES,
  NUMBER_STATUS_LABELS,
  NUMBER_TOP_UP_URLS,
  numberWords,
} from "@/lib/phone-numbers/options"
import { handleWords, isNetwork } from "@/lib/social/networks"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

const STATE_WORDS: Record<NumberAccount["state"], string> = { in_use: "In use", banned: "Banned", retired: "Retired" }

const dayWords = (at: Date | string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })

/**
 * One phone number on the right of Anti Detect's Numbers
 * (`workspace/docs/phone-numbers.md`): its accounts, banned and retired ones
 * too, what it cost and when it renews, and the apps it was banned on. Its
 * one or two actions are words at the foot, with no ⋮.
 */
export function NumberRecord({ number, actions }: { number: NumberView; actions: RowMenuItem[] }) {
  const [busy, setBusy] = React.useState("")
  const banned = bannedOnWords(number.bannedOn)
  const inUse = number.accounts.filter((account) => account.state !== "retired").length

  async function copy() {
    try {
      await navigator.clipboard.writeText(number.digits)
    } catch {
      showErrorToast("This browser would not copy. Select the number and copy it by hand.")
    }
  }

  return (
    <RecordFrame
      avatar={<SmartphoneIcon aria-hidden />}
      title={numberWords(number.digits)}
      line={`${countryName(number.country)} · ${NUMBER_SERVICE_NAMES[number.service]} · ${NUMBER_KIND_LABELS[number.kind]}`}
      hideLabel="Hide the number"
      actions={
        <Hint label="Copy the number">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Copy the number" onClick={() => void copy()}>
            <CopyIcon />
          </Button>
        </Hint>
      }
      body={
        <>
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
          <PanelCard icon={<ReceiptIcon />} storageId="promo-number-facts" title="The number">
            <DetailRows>
              <DetailRow label="State" value={NUMBER_STATUS_LABELS[number.status]} />
              <DetailRow label="Bought for" value={number.apps.map((app) => NUMBER_APP_LABELS[app]).join(", ") || "Nothing yet"} />
              <DetailRow label={number.kind === "rented" ? "Paid so far" : "Cost"} value={dollars(number.costCents)} />
              {number.kind === "rented" && number.endsAt ? (
                <DetailRow label={number.status === "active" ? "Renews" : "Ends"} value={dayWords(number.endsAt)} />
              ) : null}
              <DetailRow
                label="Last code"
                value={number.lastCode ? `${number.lastCode}${number.lastCodeAt ? `, ${formatTimeAgo(new Date(number.lastCodeAt))}` : ""}` : "None yet"}
              />
              <DetailRow label="Bought" value={dayWords(number.createdAt)} />
            </DetailRows>
            <DetailNote>
              Paid from your {NUMBER_SERVICE_NAMES[number.service]} balance.{" "}
              <a href={NUMBER_TOP_UP_URLS[number.service]} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">
                Top up
              </a>
            </DetailNote>
          </PanelCard>
          <PanelCard icon={<BanIcon />} storageId="promo-number-watch" title="What to watch">
            <DetailRows>
              <DetailRow label="Banned on" value={banned ? <span className="text-destructive">{banned}</span> : "Nothing"} />
            </DetailRows>
            {banned ? (
              <DetailNote>
                A new account of an app it was banned on is refused on this number. Every other account on it went at half pace for 2 days after each ban.
              </DetailNote>
            ) : null}
          </PanelCard>
        </>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">{inUse ? `${inUse} in use` : "Not in use"}</span>
          </FooterState>
          {actions.map((action) => (
            <Button
              key={action.label}
              type="button"
              variant="outline"
              disabled={busy !== ""}
              onClick={async () => {
                setBusy(action.label)
                try {
                  // The list's own action: it says what went wrong, and reads the list again.
                  await action.onSelect()
                } finally {
                  setBusy("")
                }
              }}
            >
              {busy === action.label ? <Loader2Icon className="animate-spin" /> : action.icon}
              {action.label}
            </Button>
          ))}
        </>
      }
    />
  )
}
