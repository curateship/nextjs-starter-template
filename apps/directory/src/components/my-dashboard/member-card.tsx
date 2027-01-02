import * as React from "react"
import { Link } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * One list on a member's page: a heading, a line, and a row for each record.
 * The pages made for task directory/52 share it, in the shape My applications
 * already had.
 */
export function MemberListCard({
  title,
  line,
  action,
  children,
}: {
  title: string
  line: string
  /** What an empty list offers instead, such as See deals. */
  action?: React.ReactNode
  /** The rows. Null leaves the card as its heading and line. */
  children?: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{line}</CardDescription>
      </CardHeader>
      {action ? <CardContent>{action}</CardContent> : null}
      {children ? (
        <CardContent>
          <ul className="-mx-4 divide-y border-t">{children}</ul>
        </CardContent>
      ) : null}
    </Card>
  )
}

/** One record: its name with a badge, the lines under it, and its buttons beside it. */
export function MemberRow({
  name,
  href,
  badge,
  children,
  actions,
}: {
  name: string
  /** Null for one whose page is gone. */
  href: string | null
  badge?: React.ReactNode
  children?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3">
      <div className="grid min-w-0 flex-1 basis-60 gap-1">
        <div className="flex flex-wrap items-center gap-2">
          {href ? (
            <Link to={href} className={cn("min-w-0 rounded-sm text-sm font-medium wrap-anywhere underline-offset-4 hover:underline", focusRing)}>
              {name}
            </Link>
          ) : (
            <span className="min-w-0 text-sm font-medium wrap-anywhere">{name}</span>
          )}
          {badge}
        </div>
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </li>
  )
}

export function MemberRowLine({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground wrap-anywhere">{children}</p>
}

/** A row's button that asks first, such as Withdraw. The window closes once the work is done. */
export function AskFirstButton({
  label,
  of,
  title,
  description,
  confirmLabel,
  cancelLabel,
  busy,
  onConfirm,
}: {
  label: string
  /** The record's name, read out after the label. */
  of: string
  title: string
  description: string
  confirmLabel: string
  /** Where "Cancel" could be read as the thing being confirmed. */
  cancelLabel?: string
  busy: boolean
  /** True once it worked. */
  onConfirm: () => Promise<boolean>
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button type="button" variant="outline" aria-label={`${label}: ${of}`} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        loading={busy}
        onConfirm={() => void onConfirm().then((done) => done && setOpen(false))}
      />
    </>
  )
}
