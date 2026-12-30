import {
  COPY_PRICE_ALLOWANCE_DEFAULT,
  type CopySettings,
  type ViewerRelation,
} from "@/lib/trade/copy/copy-rules"

/** What the boxes hold while they are typed in: text, so a half-typed number stays put. */
export type CopyForm = {
  traderWalletId: string
  walletId: string
  dollars: string
  maxOpen: string
  maxLeverage: string
  everyCoin: boolean
  coins: string
  allowance: string
  lossLimit: string
}

/** A copy not started yet. */
export function newCopyForm(relation: ViewerRelation): CopyForm {
  const traderWallet = relation.traderWallets[0]
  const wallet = relation.myWallets.find(
    (one) => one.protocol === traderWallet?.protocol && one.refusal === null
  )
  return {
    traderWalletId: traderWallet?.id ?? "",
    walletId: wallet?.id ?? "",
    dollars: "200",
    maxOpen: "1000",
    maxLeverage: "5",
    everyCoin: true,
    coins: "",
    allowance: String(COPY_PRICE_ALLOWANCE_DEFAULT * 100),
    lossLimit: "",
  }
}

/** A running copy, as it is saved. */
export function copyFormOf(settings: CopySettings): CopyForm {
  return {
    // A running copy keeps the trader's wallet it was started on.
    traderWalletId: "",
    walletId: settings.walletId,
    dollars: String(settings.dollarsPerTrade),
    maxOpen: String(settings.maxOpenUsd),
    maxLeverage: String(settings.maxLeverage),
    everyCoin: settings.coins === null,
    coins: settings.coins?.join(", ") ?? "",
    allowance: String(Number((settings.priceAllowance * 100).toFixed(2))),
    lossLimit:
      settings.lossLimitUsd === null ? "" : String(settings.lossLimitUsd),
  }
}

export function copySettingsFrom(form: CopyForm): CopySettings {
  const lossLimit = form.lossLimit.trim()
  return {
    walletId: form.walletId,
    dollarsPerTrade: Number(form.dollars),
    maxOpenUsd: Number(form.maxOpen),
    maxLeverage: Number(form.maxLeverage),
    coins: form.everyCoin
      ? null
      : form.coins
          .split(/[\s,]+/)
          .map((coin) => coin.trim())
          .filter(Boolean),
    priceAllowance: Number(form.allowance) / 100,
    lossLimitUsd: lossLimit === "" ? null : Number(lossLimit),
  }
}
