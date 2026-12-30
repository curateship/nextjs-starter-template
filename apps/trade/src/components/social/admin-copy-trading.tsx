import * as React from "react"
import {
  BanIcon,
  CheckIcon,
  ExternalLinkIcon,
  Loader2Icon,
  SendIcon,
} from "lucide-react"

import { DashboardTable } from "@/components/shared/dashboard-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import {
  SelectAllTableHead,
  SortableTableHeader,
  type TableHeaderColumn,
} from "@/components/shared/sortable-table-header"
import { useShellRuntime } from "@/components/shell/shell-layout"
import { DropdownAt, DropdownView } from "@/components/trade/dropdown-view"
import { useDropdownAt } from "@/components/trade/use-dropdown-at"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { TableCell, TableHead, TableRow } from "@/components/ui/table"
import {
  getCopyErrorMessage,
  readCopyAdmin,
  saveCopyAdminConfig,
  sendAdminPayout,
  setAdminTradersCopyBlocked,
  type CopyAdmin,
} from "@/lib/api/trade/copy-trading"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { formatUsd } from "@/lib/trade/format"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { useClientPage } from "@/lib/hooks/use-client-page"
import { useSelection } from "@/lib/hooks/use-selection"
import { useTableSort } from "@/lib/hooks/use-table-sort"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

type Trader = CopyAdmin["traders"][number]
type Column = "trader" | "status" | "copiers" | "owed" | "paid"

const COLUMNS: TableHeaderColumn<Column>[] = [
  { key: "trader", label: "Trader", column: "main" },
  { key: "status", label: "Copying", column: "meta" },
  { key: "copiers", label: "Copiers", column: "meta" },
  { key: "owed", label: "Owed", column: "meta" },
  {
    key: "paid",
    label: "Paid",
    column: "meta",
    className: "hidden md:table-cell",
  },
]

function statusOf(row: Trader): { label: string; rank: number } {
  if (row.blocked) return { label: "Stopped by admin", rank: 0 }
  if (row.allowCopying) return { label: "Open", rank: 1 }
  return { label: "Off", rank: 2 }
}

/**
 * Admin → Copy trading: the fee, the trader's share, the switch for
 * real-money copying, what each trader is owed with a way to mark a payout
 * sent, and a per-trader stop on new copies. Nothing here closes anybody's
 * position.
 */
export function AdminCopyTradingPage({ initial }: { initial: CopyAdmin }) {
  const [data, setData] = React.useState(initial)
  const refresh = React.useCallback(async () => {
    setData(await readCopyAdmin())
  }, [])
  return (
    <>
      <CopySettingsCard data={data} />
      <TradersTable data={data} onChanged={refresh} />
    </>
  )
}

type Rates = { feeRate: number; traderShare: number }

/** A percent box's number as a part of one, or null when it can't be used. */
function partOf(typed: string, most: number): number | null {
  const part = Number(typed) / 100
  return typed.trim() !== "" && part >= 0 && part <= most ? part : null
}

const RATE_PROBLEMS: Record<keyof Rates, string> = {
  feeRate: "The fee can be at most 0.1%, the most Hyperliquid lets an app add.",
  traderShare: "The trader's share must be between 0% and 100%.",
}

/**
 * The two numbers save themselves. One that can't be used stays in its box,
 * marked, and the last good one stays saved. The switch waits for the server,
 * so it never says off while real money is still being copied, and switching it
 * on asks first.
 */
function CopySettingsCard({ data }: { data: CopyAdmin }) {
  const [fee, setFee] = React.useState(() =>
    String(Number((data.config.feeRate * 100).toFixed(4)))
  )
  const [share, setShare] = React.useState(() =>
    String(Number((data.config.traderShare * 100).toFixed(2)))
  )
  const [realMoney, setRealMoney] = React.useState(data.config.realMoney)
  const [asking, setAsking] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  // Every save sends both numbers, so they go one after the other. Only the
  // switch sends the switch: it may have been turned off on another screen.
  const queueRef = React.useRef<Promise<unknown>>(Promise.resolve())
  const send = (rates: () => Rates, realMoney?: boolean) => {
    const sent = queueRef.current.then(() =>
      saveCopyAdminConfig({
        ...rates(),
        ...(realMoney === undefined ? {} : { realMoney }),
      })
    )
    queueRef.current = sent.catch(() => undefined)
    return sent
  }
  const rates = useAutoSave<Rates>(
    {
      feeRate: data.config.feeRate,
      traderShare: data.config.traderShare,
    },
    {
      save: (value) => send(() => value),
      describeError: getCopyErrorMessage,
    }
  )

  async function switchRealMoney(on: boolean) {
    setBusy(true)
    try {
      await send(rates.latest, on)
      setRealMoney(on)
    } catch (error) {
      showErrorToast(getCopyErrorMessage(error))
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  const type = (key: keyof Rates, part: number | null) => {
    if (part !== null) rates.change((current) => ({ ...current, [key]: part }))
  }
  const feeRate = partOf(fee, 0.001)
  const traderShare = partOf(share, 1)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Copy trading</CardTitle>
        <CardDescription>
          The fee on each copied real-money trade and how much of it the trader
          is owed. Practice copies are always free.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <FieldLabel
              htmlFor="copy-fee"
              hint="Hyperliquid caps an app's fee on perps at 0.1%."
            >
              Fee on each copied trade, %
            </FieldLabel>
            <Input
              id="copy-fee"
              inputMode="decimal"
              value={fee}
              aria-invalid={feeRate === null || undefined}
              onChange={(event) => {
                setFee(event.target.value)
                type("feeRate", partOf(event.target.value, 0.001))
              }}
              onBlur={() => {
                if (feeRate === null) showErrorToast(RATE_PROBLEMS.feeRate)
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="copy-share">Trader&apos;s share of the fee, %</Label>
            <Input
              id="copy-share"
              inputMode="decimal"
              value={share}
              aria-invalid={traderShare === null || undefined}
              onChange={(event) => {
                setShare(event.target.value)
                type("traderShare", partOf(event.target.value, 1))
              }}
              onBlur={() => {
                if (traderShare === null)
                  showErrorToast(RATE_PROBLEMS.traderShare)
              }}
            />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {feeRate !== null && traderShare !== null
            ? `A $200 copied trade pays ${formatUsd(200 * feeRate)}, of which the trader is owed ${formatUsd(200 * feeRate * traderShare)}.`
            : "The marked number can't be used, so the last good one stays saved."}
        </p>
        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-1 text-sm">
            <Label htmlFor="copy-real-money">Real-money copying</Label>
            <p className="text-muted-foreground">
              {data.builderAddress
                ? `Fees go to ${data.builderAddress}.`
                : "No fee address is set on the server (TRADE_BUILDER_ADDRESS), so real money cannot copy even when this is on."}
            </p>
          </div>
          <Switch
            id="copy-real-money"
            checked={realMoney}
            disabled={busy}
            onCheckedChange={(on) => {
              if (on) setAsking(true)
              else void switchRealMoney(false)
            }}
          />
        </div>
      </CardContent>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Switch real-money copying on?"
        description="Every copy on a real wallet starts placing real orders with members' money, at the fee set here."
        confirmLabel="Switch on"
        loading={busy}
        onConfirm={() => void switchRealMoney(true)}
      />
    </Card>
  )
}

function TradersTable({
  data,
  onChanged,
}: {
  data: CopyAdmin
  onChanged: () => Promise<void>
}) {
  const { config } = useShellRuntime()
  const selection = useSelection()
  const [busy, setBusy] = React.useState<string | null>(null)
  const paying = useDropdownAt<Trader>()
  const { sort, direction, toggleSort } = useTableSort<Column>(
    "owed",
    "desc",
    (column) => (column === "trader" || column === "status" ? "asc" : "desc")
  )
  const sorted = React.useMemo(() => {
    const factor = direction === "asc" ? 1 : -1
    return [...data.traders].sort((left, right) => {
      const order =
        sort === "trader"
          ? left.handle.localeCompare(right.handle)
          : sort === "status"
            ? statusOf(left).rank - statusOf(right).rank
            : sort === "copiers"
              ? left.copiers - right.copiers
              : sort === "owed"
                ? left.owedUsd - right.owedUsd
                : left.paidUsd - right.paidUsd
      return factor * order || left.handle.localeCompare(right.handle)
    })
  }, [data.traders, direction, sort])
  const { visible, footer } = useClientPage(
    sorted,
    config.dashboardRowsPerPage,
    `${sort}|${direction}`
  )
  const visibleIds = visible.map((row) => row.userId)

  async function block(userIds: string[], blocked: boolean, key: string) {
    setBusy(key)
    try {
      const result = await setAdminTradersCopyBlocked(userIds, blocked)
      await onChanged()
      selection.clear()
      // Only a refusal is said; a change that went through shows in the list.
      if (result.kept.length > 0) {
        showErrorToast(
          describeBulkResult({
            done: result.done.length,
            kept: result.kept.length,
            one: "trader",
            many: "traders",
            verb: blocked ? "stopped" : "opened again",
          })
        )
      }
    } catch (error) {
      showErrorToast(getCopyErrorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <DashboardTable
        title="Traders"
        count={data.traders.length}
        busy={busy === "bulk"}
        selectedCount={selection.selected.size}
        onClearSelection={selection.clear}
        controls={
          selection.selected.size ? (
            <>
              <DashboardToolbarButton
                type="button"
                variant="outline"
                disabled={busy !== null}
                onClick={() =>
                  void block([...selection.selected], false, "bulk")
                }
              >
                <CheckIcon className="size-4" />
                Allow new copies ({selection.selected.size})
              </DashboardToolbarButton>
              <DashboardToolbarButton
                type="button"
                variant="outline"
                disabled={busy !== null}
                onClick={() => void block([...selection.selected], true, "bulk")}
              >
                <BanIcon className="size-4" />
                Stop new copies ({selection.selected.size})
              </DashboardToolbarButton>
            </>
          ) : null
        }
        header={
          <SortableTableHeader
            columns={COLUMNS}
            sort={sort}
            direction={direction}
            onSort={toggleSort}
            leading={
              <SelectAllTableHead
                noun="traders"
                checked={selection.selectAllState(visibleIds)}
                onCheckedChange={() => selection.toggleVisible(visibleIds)}
              />
            }
            trailing={<TableHead column="meta">Actions</TableHead>}
          />
        }
        isEmpty={data.traders.length === 0}
        emptyText="No trader allows copying yet, and nobody is owed anything."
        emptyColSpan={7}
        footer={footer}
      >
        {visible.map((row) => {
          const status = statusOf(row)
          return (
            <TableRow key={row.userId}>
              <TableCell column="select">
                <Checkbox
                  checked={selection.selected.has(row.userId)}
                  onCheckedChange={() => selection.toggle(row.userId)}
                  aria-label={`Select @${row.handle}`}
                />
              </TableCell>
              <TableCell column="main">
                <span className="block max-w-72 truncate text-sm font-medium">
                  @{row.handle}
                </span>
                <span className="block max-w-72 truncate text-xs text-muted-foreground">
                  {row.email}
                </span>
              </TableCell>
              <TableCell column="meta">
                <Badge variant={status.rank === 0 ? "destructive" : "outline"}>
                  {status.label}
                </Badge>
              </TableCell>
              <TableCell column="meta" className="tabular-nums">
                {row.copiers}
              </TableCell>
              <TableCell column="meta" className="tabular-nums">
                {formatUsd(row.owedUsd)}
                <span className="mt-1 block max-w-56 truncate font-mono text-xs text-muted-foreground">
                  {row.payoutAddress ?? "No payout address yet"}
                </span>
              </TableCell>
              <TableCell
                column="meta"
                className="hidden tabular-nums md:table-cell"
              >
                {formatUsd(row.paidUsd)}
              </TableCell>
              <TableCell column="actions">
                <div className="flex items-center justify-end gap-1">
                  <Button asChild size="icon-sm" variant="ghost">
                    <a
                      href={`/t/${row.handle}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open @${row.handle}'s page`}
                    >
                      <ExternalLinkIcon className="size-4" />
                    </a>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={(event) => {
                      if (row.owedUsd < 0.01) {
                        showErrorToast(`Nothing is owed to @${row.handle} right now.`)
                        return
                      }
                      paying.show(row, event.currentTarget)
                    }}
                  >
                    <SendIcon className="size-4" />
                    Mark paid
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() =>
                      void block([row.userId], !row.blocked, row.userId)
                    }
                  >
                    {busy === row.userId ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : row.blocked ? (
                      <CheckIcon className="size-4" />
                    ) : (
                      <BanIcon className="size-4" />
                    )}
                    {row.blocked ? "Allow new copies" : "Stop new copies"}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </DashboardTable>
      {paying.shown ? (
        <DropdownAt
          key={paying.shown.nth}
          spot={paying.shown.spot}
          viewRef={paying.viewRef}
          label={`Mark a payout to @${paying.shown.what.handle}`}
          onClose={paying.shown.close}
        >
          <PayoutView
            row={paying.shown.what}
            onLeave={paying.shown.close}
            onPaid={onChanged}
          />
        </DropdownAt>
      ) : null}
    </>
  )
}

function PayoutView({
  row,
  onLeave,
  onPaid,
}: {
  row: Trader
  onLeave: () => void
  onPaid: () => Promise<void>
}) {
  const [owed] = React.useState(() => row.owedUsd.toFixed(2))
  const [amount, setAmount] = React.useState(owed)
  const [link, setLink] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [invalid, setInvalid] = React.useState<"amount" | "link" | null>(null)

  async function pay() {
    if (busy) return
    const amountUsd = Number(amount)
    if (!(amountUsd > 0) || amountUsd > row.owedUsd + 0.01) {
      setInvalid("amount")
      showErrorToast(
        `The payout must be more than $0 and at most the ${formatUsd(row.owedUsd)} owed.`
      )
      return
    }
    if (!/^https:\/\/\S+$/.test(link.trim())) {
      setInvalid("link")
      showErrorToast("Paste the transaction's link, starting with https://.")
      return
    }
    dismissErrorToast()
    setBusy(true)
    try {
      await sendAdminPayout({
        traderUserId: row.userId,
        amountUsd,
        txLink: link.trim(),
      })
      await onPaid()
      onLeave()
    } catch (error) {
      showErrorToast(getCopyErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownView
      title={`Mark a payout to @${row.handle}`}
      back={false}
      dirty={amount !== owed || link.trim().length > 0}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void pay()}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={onLeave}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Mark as sent
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">
        Send the money yourself first, to{" "}
        <span className="font-mono wrap-anywhere">
          {row.payoutAddress ?? "the address the trader gives you"}
        </span>
        . This only records that it went.
      </p>
      <div className="grid gap-2">
        <Label htmlFor="payout-amount">Dollars sent</Label>
        <Input
          id="payout-amount"
          inputMode="decimal"
          value={amount}
          aria-invalid={invalid === "amount" || undefined}
          onChange={(event) => setAmount(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="payout-link">Transaction link</Label>
        <Input
          id="payout-link"
          value={link}
          placeholder="https://"
          spellCheck={false}
          aria-invalid={invalid === "link" || undefined}
          onChange={(event) => setLink(event.target.value)}
        />
      </div>
    </DropdownView>
  )
}
