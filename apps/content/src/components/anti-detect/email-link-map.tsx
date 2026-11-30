import type { EmailView } from "@/lib/api/account-emails"
import { appName } from "@/lib/bans/options"
import { handleWords } from "@/lib/social/networks"
import { cn } from "@/lib/utils"

/**
 * The link map (Emails task, part 19): the email at the left, its accounts,
 * what each runs on and the proxy each goes out through, joined by lines.
 * A phone, profile or proxy two accounts share is drawn once, so a shared
 * place shows as two lines meeting. Banned accounts and anything they ran
 * on or went out through are red.
 *
 * Drawn from the email's own row; nothing else is read. The card shows it
 * small and a press opens it larger (`EmailRecord`).
 */

type Node = { id: string; label: string; banned: boolean }
type Edge = { from: string; to: string; banned: boolean }

const COLUMN_X = [10, 120, 240, 360] as const
const ROW_GAP = 34
const TOP = 26

const cut = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1)}…` : text)

export function EmailLinkMap({ email, large = false }: { email: EmailView; large?: boolean }) {
  const accounts: Node[] = []
  const places = new Map<string, Node>()
  const proxies = new Map<string, Node>()
  const edges: Edge[] = []
  for (const account of email.accounts) {
    const banned = account.state === "banned"
    const id = `a:${account.id}`
    accounts.push({ id, label: account.handle ? handleWords(account.platform, account.handle) : `${appName(account.platform)}, not signed in`, banned })
    edges.push({ from: "email", to: id, banned })
    const place = account.profile ? { id: `p:${account.profile.id}`, label: account.profile.name } : account.phone ? { id: `f:${account.phone.id}`, label: `Phone ${account.phone.name}` } : null
    if (place) {
      const known = places.get(place.id)
      places.set(place.id, { ...place, banned: banned || Boolean(known?.banned) })
      edges.push({ from: id, to: place.id, banned })
      if (account.proxy) {
        const proxyId = `x:${account.proxy.id}`
        const knownProxy = proxies.get(proxyId)
        proxies.set(proxyId, { id: proxyId, label: account.proxy.name, banned: banned || Boolean(knownProxy?.banned) })
        if (!edges.some((edge) => edge.from === place.id && edge.to === proxyId)) edges.push({ from: place.id, to: proxyId, banned })
      }
    }
  }
  if (!accounts.length) return <p className="text-sm text-muted-foreground">No account is on this email yet, so there is nothing to draw.</p>

  const columns = [accounts, [...places.values()], [...proxies.values()]]
  const rows = Math.max(...columns.map((column) => column.length), 1)
  const height = TOP + rows * ROW_GAP
  const at = new Map<string, { x: number; y: number }>()
  at.set("email", { x: COLUMN_X[0], y: TOP + ((rows - 1) * ROW_GAP) / 2 })
  columns.forEach((column, index) => {
    // Each column centred on the tallest, so the lines stay short.
    const offset = ((rows - column.length) * ROW_GAP) / 2
    column.forEach((node, row) => at.set(node.id, { x: COLUMN_X[index + 1], y: TOP + offset + row * ROW_GAP }))
  })
  const length = large ? 26 : 15

  return (
    <svg
      role="img"
      aria-label={`${email.address}: ${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}, ${places.size} ${places.size === 1 ? "place" : "places"} they run on and ${proxies.size} ${proxies.size === 1 ? "proxy" : "proxies"}`}
      viewBox={`0 0 ${large ? 520 : 460} ${height}`}
      className="w-full overflow-visible"
    >
      {["Accounts", "Runs on", "Proxy"].map((title, index) => (
        <text key={title} x={COLUMN_X[index + 1]} y={10} className="fill-muted-foreground text-[10px]">
          {title}
        </text>
      ))}
      {edges.map((edge) => {
        const from = at.get(edge.from)
        const to = at.get(edge.to)
        if (!from || !to) return null
        return (
          <line
            key={`${edge.from}-${edge.to}`}
            x1={from.x}
            y1={from.y}
            x2={to.x - 6}
            y2={to.y}
            className={cn("stroke-[1.25]", edge.banned ? "stroke-destructive" : "stroke-muted-foreground/40")}
          />
        )
      })}
      <circle cx={COLUMN_X[0]} cy={at.get("email")?.y} r={6} className={cn(Object.keys(email.bannedOn).length ? "fill-destructive" : "fill-foreground")} />
      {columns.flat().map((node) => {
        const point = at.get(node.id)
        if (!point) return null
        return (
          <g key={node.id}>
            <circle cx={point.x - 6} cy={point.y} r={4} className={node.banned ? "fill-destructive" : "fill-muted-foreground"} />
            <text x={point.x + 2} y={point.y + 4} className={cn("text-[11px]", node.banned ? "fill-destructive" : "fill-foreground")}>
              {cut(node.label, length)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
