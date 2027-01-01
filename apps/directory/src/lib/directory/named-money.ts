import { formatMoney } from "@/lib/format/money"

/**
 * "$40 CAD". A site can sell in both dollars, and "CA$40" above "$200" left the
 * second one unnamed, so every price on a dashboard says its currency (Tyler's
 * polish pick, 31 Dec 2026). The public pages keep `formatMoney`.
 */
export function namedMoney(amount: number, currency: string) {
  const code = currency.toUpperCase()
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
  const symbol = money.formatToParts(0).find((part) => part.type === "currency")?.value ?? code
  // `formatMoney` still decides the decimals. Only its symbol is swapped for the plain one.
  const plain = formatMoney(amount, currency).replace(/^(-?)[^\d-]+/, `$1${symbol === code ? "" : symbol}`)
  return `${plain} ${code}`
}
