import { formatDate, formatDateTime } from "@/lib/format/format-time"

/** How far a read has come: the buys and sells read so far, and the oldest of them. */
export type ReadProgress = { fills: number; backTo: number | null }

/** Whether a wallet's trades are in Trade yet. */
export type TraderDownload =
  | ({ state: "downloading" } & ReadProgress)
  /** Opened, added or a favorite, and its read has not started. */
  | { state: "waiting" }
  | { state: "downloaded"; at: number }
  /** Read for its figures. The trades themselves are kept once it is opened. */
  | { state: "totals"; at: number }
  | { state: "failed"; why: string }
  | { state: "none" }

/** Still on its way, so the table asks about it again. */
export const isOnItsWay = ({ state }: TraderDownload) => state === "downloading" || state === "waiting"

/** What the Status column says, and the longer words behind it. */
export function downloadWords(download: TraderDownload): { label: string; tip: string } {
  switch (download.state) {
    case "downloading": {
      const fills = download.fills.toLocaleString("en-US")
      return {
        label: download.fills > 0 ? `Downloading ${fills}` : "Downloading",
        tip:
          download.fills > 0
            ? `${fills} buys and sells so far${download.backTo === null ? "" : `, back to ${formatDate(new Date(download.backTo))}`}. A busy wallet takes a few minutes.`
            : "Trade is asking Hyperliquid for this wallet's trades.",
      }
    }
    case "waiting":
      return { label: "Waiting", tip: "Trade reads other wallets first, then this one." }
    case "downloaded":
      return {
        label: "Downloaded",
        tip: `Every trade Hyperliquid keeps of this wallet is here, as of ${formatDateTime(new Date(download.at))}.`,
      }
    case "totals":
      return {
        label: "Totals only",
        tip: "Trade read this wallet for its figures and did not keep its trades. Open the trader to download them.",
      }
    case "failed":
      return { label: "Failed", tip: `The last read failed: ${download.why} Trade tries again by itself.` }
    case "none":
      return { label: "Not downloaded", tip: "Open the trader to download their trades." }
  }
}
