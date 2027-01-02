import { Loader2Icon, ReceiptIcon } from "lucide-react"

import { MemberRow, MemberRowLine } from "@/components/my-dashboard/member-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getOwnerDeskErrorMessage, loadReceipt, type Purchase } from "@/lib/api/my-dashboard/owner"
import { namedMoney } from "@/lib/directory/named-money"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { spotViewsText } from "@/lib/my-dashboard/purchase-words"

const STATUS = { active: "Running", expired: "Ended", revoked: "Ended early" } as const

/** Every featured spot this account paid for, what each did, and its receipt (task directory/52, Parts 9 and 27). Left off until there is one. */
export function PurchasesCard({ purchases }: { purchases: Purchase[] }) {
  if (!purchases.length) return null
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <ReceiptIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          <CardTitle>What you bought</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <ul className="-mx-4 divide-y border-t">
          {purchases.map((purchase) => (
            <MemberRow
              key={purchase.id}
              name={purchase.title ? `${purchase.planName} for ${purchase.title}` : purchase.planName}
              href={null}
              badge={<Badge variant={purchase.status === "active" ? "secondary" : "outline"}>{STATUS[purchase.status]}</Badge>}
              actions={<ReceiptButton purchase={purchase} />}
            >
              <MemberRowLine>
                Bought {formatDate(purchase.boughtAt)} · {namedMoney(purchase.amountTotal, purchase.currency)}
                {purchase.renewal ? " a month" : ""} · {purchase.status === "active" ? "Until" : "Ended"} {formatDate(purchase.endsAt)}
              </MemberRowLine>
              {purchase.views ? <MemberRowLine>{spotViewsText(purchase.views, purchase.status === "active")}</MemberRowLine> : null}
            </MemberRow>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

/** Stripe keeps the receipt, so its address is asked for on the click. The tab opens first, or the browser would block it. */
function ReceiptButton({ purchase }: { purchase: Purchase }) {
  const [run, busy] = useAsyncAction(getOwnerDeskErrorMessage)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={busy}
      aria-label={`Receipt for ${purchase.planName}, ${formatDate(purchase.boughtAt)}`}
      onClick={() => {
        const tab = window.open("", "_blank")
        void run(async () => {
          try {
            const url = await loadReceipt(purchase.id)
            if (tab) tab.location.replace(url)
            else window.location.assign(url)
          } catch (error) {
            tab?.close()
            throw error
          }
        })
      }}
    >
      {busy ? <Loader2Icon className="animate-spin" /> : <ReceiptIcon />}
      Receipt
    </Button>
  )
}
