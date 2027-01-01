import { formatMoney } from "@/lib/format/money"

/**
 * "$40 CAD". A site can sell in both dollars, and "CA$40" above "$200" left the
 * second one unnamed, so every price on a dashboard says its currency (Tyler's
 * polish pick, 31 Dec 2026). The public pages keep `formatMoney`.
 */
export function namedMoney(amount: number, currency: string) {
  const code = currency.toUpperCase()
  const symbol = currencySign(currency)
  // `formatMoney` still decides the decimals. Only its symbol is swapped for the plain one.
  const plain = formatMoney(amount, currency).replace(/^(-?)[^\d-]+/, `$1${symbol === code ? "" : symbol}`)
  return `${plain} ${code}`
}

/** "$" for CAD and USD alike, "€" for EUR, and the three letters themselves where a currency has no sign. */
export function currencySign(currency: string): string {
  const code = currency.toUpperCase()
  // Three letters still being typed aren't a currency yet.
  if (!/^[A-Z]{3}$/.test(code)) return "$"
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" })
  return money.formatToParts(0).find((part) => part.type === "currency")?.value ?? code
}
