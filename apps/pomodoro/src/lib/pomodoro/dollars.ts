/** Stored cents as dollars: 50 is "$0.50". */
export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`
