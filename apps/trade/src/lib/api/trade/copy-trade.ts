import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { widgetSizeFields, type WidgetLayout } from "@/lib/admin-dashboard/overview-widgets"
import { COPY_TRADE_PAGE_LOCKED, COPY_TRADE_PAGE_TOO_LONG } from "@/lib/copy-trade/copy-trade-page"
import { COPY_TRADE_VIEWS, type CopyTradeSections } from "@/lib/copy-trade/copy-trade-search"
import { COPY_TRADE_WIDGET_IDS } from "@/lib/copy-trade/copy-trade-widgets"
import { readTraderFilters, readTraderOrder, type TraderFilters, type TraderOrder } from "@/lib/copy-trade/filters"
import { copyBudgetSchema, RULE_SET_NAME_MAX, type CopyRules } from "@/lib/copy-trade/rule-sets"
import { TRADER_PERIODS, traderRulesSchema, type TraderPeriod, type TraderRules } from "@/lib/copy-trade/rules"
import {
  TRADER_ERRORS,
  TRADER_TRADE_SORTS,
  type TraderList,
  type TraderTradeQuery,
} from "@/lib/copy-trade/trader"
import { traderNotesPage } from "@/lib/copy-trade/trader-notes"
import type { LatestMove } from "@/lib/copy-trade/trader-moves"
import { PAGE_MAX_LENGTH, type StoredPage } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import { isDayKey } from "@/lib/trade/pnl/periods"
import {
  COPY_ADDS,
  COPY_COINS_MAX,
  COPY_PART_SALES,
  COPY_SIDES,
  type CopySettings,
} from "@/lib/trade/copy/copy-rules"
import { adminGet, adminPost } from "@/server/guards"
import { realMoneyCopying } from "@/server/trade/copy-ledger"
import {
  acceptCopyNotes,
  changeCopy,
  countCopies,
  goReal,
  loadCopies,
  loadCopyStart,
  loadCopyTrades,
  loadTraderCopies,
  pauseCopying,
  resumeCopying,
  startCopying,
  stopCopying,
  switchRealMoneyCopies,
  tryWithPractice,
} from "@/server/trade/copy-trade/copies"
import { loadDownloads } from "@/server/trade/copy-trade/downloads"
import { loadLatestMoves } from "@/server/trade/copy-trade/followed"
import { countRanked, loadBestToday, loadTraderFolders, loadTraderList } from "@/server/trade/copy-trade/list"
import {
  createTraderFolder,
  deleteTraderFolder,
  fileTraders,
  FOLDER_NAME_MAX,
  followTraders,
  hideTraders,
  markTraders,
  traderAddress,
} from "@/server/trade/copy-trade/marks"
import {
  getCopyTradePage,
  loadCopyTradeSections,
  loadCopyTradeWidgets,
  saveCopyTradePageBody,
  saveCopyTradeSections,
  saveCopyTradeWidgets,
  setCopyTradePageCover,
  setCopyTradePageLock,
} from "@/server/trade/copy-trade/page"
import { changeTraderRules } from "@/server/trade/copy-trade/reader"
import {
  createRuleSet,
  deleteRuleSet,
  loadRuleSets,
  makeRuleSetDefault,
  saveRuleSet,
} from "@/server/trade/copy-trade/rule-sets"
import { loadTraderScans, openTraderScan } from "@/server/trade/copy-trade/scans"
import { loadTradeCandles } from "@/server/trade/copy-trade/trade-chart"
import {
  loadCopyBudget,
  loadListening,
  loadTraderRules,
  saveCopyBudget,
  setListening,
} from "@/server/trade/copy-trade/settings"
import {
  loadTrader,
  loadTraderPositions,
  loadTradeOfMove,
  loadTraderAccount,
  loadTraderTrade,
  loadTraderTrades,
  openTrader,
} from "@/server/trade/copy-trade/trader-page"

import { createErrorMessage } from "../error-message"

/**
 * The Copy trade dashboard (Tyler, 30 Dec 2026). Admins only, as he chose
 * ("Admins only for now"), so every call here checks it. Folders, notes,
 * follows, the left page and its choices belong to the admin who made them;
 * the list, its rules and what is hidden are shared.
 */

const address = z.string().max(100).transform(traderAddress)
const id = z.string().regex(/^[\w-]{1,36}$/)

/* ------------------------------ The left page ----------------------------- */

const loadPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }): Promise<StoredPage> => getCopyTradePage(context.user.id))

const savePageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ body: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(({ context, data }) => saveCopyTradePageBody(context.user.id, data.body))

const lockPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ locked: z.boolean() }))
  .handler(({ context, data }) => setCopyTradePageLock(context.user.id, data.locked))

const coverPageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ coverUrl: coverSchema, coverImages: coverImagesSchema }))
  .handler(({ context, data }) =>
    setCopyTradePageCover(context.user.id, { coverUrl: data.coverUrl || null, coverImages: data.coverImages })
  )

const loadLayoutFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => loadCopyTradeWidgets(context.user.id))

const spot = z.enum(COPY_TRADE_WIDGET_IDS as [string, ...string[]]).nullable()
const widgetRow = z.object({ columns: z.number().int().min(0).max(4), spots: z.array(spot).max(4) })

const saveLayoutFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ top: widgetRow, bottom: widgetRow, ...widgetSizeFields }))
  .handler(({ context, data }) => saveCopyTradeWidgets(context.user.id, data))

const loadSectionsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => loadCopyTradeSections(context.user.id))

const sections = z.array(z.enum(COPY_TRADE_VIEWS)).max(COPY_TRADE_VIEWS.length).optional()

const saveSectionsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ hidden: sections, order: sections }))
  .handler(({ context, data }) => saveCopyTradeSections(context.user.id, data))

export const loadCopyTradePage = () => loadPageFn()
export const saveCopyTradePage = (body: string) => savePageFn({ data: { body } })
export const lockCopyTradePage = (locked: boolean) => lockPageFn({ data: { locked } })
export const setCopyTradeCover = (cover: { coverUrl: string | null; coverImages: string[] }) =>
  coverPageFn({ data: cover })
export const loadCopyTradeLayout = () => loadLayoutFn()
export const saveCopyTradeLayout = (layout: WidgetLayout) => saveLayoutFn({ data: layout })
export const loadCopyTradeSectionList = () => loadSectionsFn()
export const saveCopyTradeSectionList = (change: Partial<CopyTradeSections>) => saveSectionsFn({ data: change })

/* ------------------------------- The traders ------------------------------ */

const BEST_TODAY_ROWS = 20
const LATEST_MOVES = 50

const loadTradersFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.record(z.string(), z.unknown()).transform((given) => ({ filters: readTraderFilters(given), order: readTraderOrder(given) }))
  )
  .handler(({ context, data }): Promise<TraderList> => loadTraderList(context.user.id, data.filters, undefined, undefined, data.order))

const countTradersFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => countRanked())

const loadOverviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => {
    const [best, { rows, hearing }, moves] = await Promise.all([
      loadBestToday(BEST_TODAY_ROWS),
      loadCopies(context.user.id),
      loadLatestMoves(context.user.id, LATEST_MOVES),
    ])
    return { best, copies: rows.filter((copy) => copy.status !== "stopped"), hearing, moves }
  })

/** What the Overview's widgets show. */
export const loadCopyTradeOverview = () => loadOverviewFn()

const loadScansFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => loadTraderScans(context.user.id))

const openScanFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ viewId: id }))
  .handler(({ context, data }) => openTraderScan(context.user.id, data.viewId))

/** More than a table ever has on their way at once, and short enough for an address. */
const MOST_DOWNLOADS_ASKED = 50

const loadDownloadsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ addresses: z.array(address).max(MOST_DOWNLOADS_ASKED) }))
  .handler(({ data }) => loadDownloads(data.addresses))

/** How the downloads of these wallets stand, and every one going on now. */
export const loadDownloadsOf = (addresses: readonly string[]) =>
  loadDownloadsFn({ data: { addresses: addresses.slice(0, MOST_DOWNLOADS_ASKED) } })
export const loadTraders = (filters: TraderFilters, order: TraderOrder & { page?: number } = {}) =>
  loadTradersFn({ data: { ...filters, ...order } })
export const countTraders = () => countTradersFn()
export const loadScans = () => loadScansFn()
export const openScan = (viewId: string) => openScanFn({ data: { viewId } })

/* -------------------------------- One trader ------------------------------ */

const oneTrader = z.object({ address })

const loadTraderFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneTrader)
  .handler(({ context, data }) => loadTrader(context.user.id, data.address))

const openTraderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneTrader)
  .handler(({ context, data }) => openTrader(context.user.id, data.address))

const loadPositionsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneTrader)
  .handler(({ data }) => loadTraderPositions(data.address))

const loadTradesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    oneTrader.extend({
      sort: z.enum(TRADER_TRADE_SORTS),
      dir: z.enum(["asc", "desc"]),
      page: z.number().int().min(1).max(100_000),
      pageSize: z.number().int().min(1).max(200),
      day: z.string().refine(isDayKey).optional(),
    })
  )
  .handler(({ data }) => loadTraderTrades(data.address, data))

const loadAccountFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneTrader.extend({ period: z.enum(TRADER_PERIODS) }))
  .handler(({ data }) => loadTraderAccount(data.address, data.period))

const loadTradeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneTrader.extend({ tradeId: z.string().max(120) }))
  .handler(({ data }) => loadTraderTrade(data.address, data.tradeId))

const loadTradeOfMoveFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    oneTrader.extend({
      marketId: z.string().min(1).max(80),
      at: z.number().int(),
      kind: z.enum(["opened", "closed"]),
      direction: z.enum(["long", "short"]),
    })
  )
  .handler(({ data }) => loadTradeOfMove(data))

const loadTradeCandlesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ marketId: z.string().min(1).max(80), openedAt: z.number().int(), closedAt: z.number().int() }))
  .handler(({ data }) => loadTradeCandles(data))

export const loadTraderDetail = (trader: string) => loadTraderFn({ data: { address: trader } })
/** Marks a trader as opened and reads its trades. Ask again while it says "reading". */
export const readTraderNow = (trader: string) => openTraderFn({ data: { address: trader } })
export const loadHeldNow = (trader: string) => loadPositionsFn({ data: { address: trader } })
/** One page of an opened trader's trades. */
export const loadTradesOf = (trader: string, query: TraderTradeQuery) =>
  loadTradesFn({ data: { address: trader, ...query } })
/** Percent made over a period, as a line. */
export const loadAccountOf = (trader: string, period: TraderPeriod) => loadAccountFn({ data: { address: trader, period } })
/** One finished trade with its orders. */
export const loadTradeOf = (trader: string, tradeId: string) => loadTradeFn({ data: { address: trader, tradeId } })
/** The trade a line of Latest trades started or ended, when Trade has read it. */
export const loadTradeOfAMove = ({ address, marketId, at, kind, direction }: LatestMove) =>
  loadTradeOfMoveFn({ data: { address, marketId, at, kind, direction } })
/** The coin's candles around one trade, for its chart. */
export const loadCandlesOf = (trade: { marketId: string; openedAt: number; closedAt: number }) =>
  loadTradeCandlesFn({ data: { marketId: trade.marketId, openedAt: trade.openedAt, closedAt: trade.closedAt } })

/* --------------------------------- Copies ---------------------------------- */

const coins = z.array(z.string().min(1).max(64)).max(COPY_COINS_MAX).nullable()
// What a number may be is checked where it is saved, with a sentence.
const copyRules = z.object({
  dollarsPerTrade: z.number(),
  percentPerTrade: z.number().nullable(),
  adds: z.enum(COPY_ADDS),
  partSales: z.enum(COPY_PART_SALES),
  sellsPaused: z.boolean(),
  maxOpenUsd: z.number(),
  maxLeverage: z.number(),
  coins,
  coinsOut: coins,
  side: z.enum(COPY_SIDES),
  minTraderUsd: z.number().nullable(),
  priceAllowance: z.number(),
  lossLimitUsd: z.number().nullable(),
  tradesPerDay: z.number().nullable(),
  practiceBell: z.boolean(),
})
const copySettings = copyRules.extend({ walletId: id })
export type CopyChoices = Required<CopySettings>
const oneCopy = z.object({ copyId: id })

const copyStartFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneTrader)
  .handler(({ context, data }) => loadCopyStart(context.user.id, data.address))

const acceptNotesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .handler(({ context }) => acceptCopyNotes(context.user.id))

const startCopyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneTrader.extend({ settings: copySettings }))
  .handler(({ context, data }) => startCopying(context.user.id, data.address, data.settings))

const tryCopyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneTrader)
  .handler(({ context, data }) => tryWithPractice(context.user.id, data.address))

const goRealFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneCopy.extend({ settings: copySettings }))
  .handler(({ context, data }) => goReal(context.user.id, data.copyId, data.settings))

const changeCopyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneCopy.extend({ settings: copySettings }))
  .handler(({ context, data }) => changeCopy(context.user.id, data.copyId, data.settings))

const pauseCopyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneCopy)
  .handler(({ context, data }) => pauseCopying(context.user.id, data.copyId))

const resumeCopyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneCopy)
  .handler(({ context, data }) => resumeCopying(context.user.id, data.copyId))

const stopCopyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneCopy.extend({ closePositions: z.boolean() }))
  .handler(({ context, data }) => stopCopying(context.user.id, data.copyId, data.closePositions))

const loadCopiesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => loadCopies(context.user.id))

const countCopiesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => countCopies(context.user.id))

const loadCopyTradesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneCopy)
  .handler(({ context, data }) => loadCopyTrades(context.user.id, data.copyId))

const loadTraderCopiesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneTrader.extend({ dollarsPerTrade: z.number().min(0).max(1e9).nullable() }))
  .handler(({ context, data }) => loadTraderCopies(context.user.id, data.address, data.dollarsPerTrade))

/** What the Copy dropdown needs: the wallets, the sets of trade rules, and whether trades are heard. */
export const loadCopyChoices = (trader: string) => copyStartFn({ data: { address: trader } })
export type CopyStart = Awaited<ReturnType<typeof loadCopyChoices>>
export const acceptCopyNote = () => acceptNotesFn()
export const startCopyOf = (trader: string, settings: CopyChoices) =>
  startCopyFn({ data: { address: trader, settings } })
export const tryCopyOf = (trader: string) => tryCopyFn({ data: { address: trader } })
/** Starts a real copy in place of a practice one, which stops once the real one runs. */
export const goRealFrom = (copyId: string, settings: CopyChoices) => goRealFn({ data: { copyId, settings } })
export const changeCopyTo = (copyId: string, settings: CopyChoices) => changeCopyFn({ data: { copyId, settings } })
export const pauseCopy = (copyId: string) => pauseCopyFn({ data: { copyId } })
export const resumeCopy = (copyId: string) => resumeCopyFn({ data: { copyId } })
export const stopCopy = (copyId: string, closePositions: boolean) => stopCopyFn({ data: { copyId, closePositions } })
export const loadMyCopies = () => loadCopiesFn()
export const countMyCopies = () => countCopiesFn()
export const loadTradesOfCopy = (copyId: string) => loadCopyTradesFn({ data: { copyId } })
/** This account's copies of a trader, their speed, and what copying would have made. */
export const loadCopiesOfTrader = (trader: string, dollarsPerTrade: number | null) =>
  loadTraderCopiesFn({ data: { address: trader, dollarsPerTrade } })

/* ------------------------------ Marks on traders --------------------------- */

const someTraders = z.object({ addresses: z.array(address).min(1).max(1_000) })

const addTraderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneTrader)
  .handler(async ({ context, data }) => {
    await markTraders(context.user.id, [data.address], { addedAt: new Date() })
    return { address: data.address }
  })

const followFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(someTraders.extend({ follow: z.boolean() }))
  .handler(({ context, data }) => followTraders(context.user.id, data.addresses, data.follow))

const notesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneTrader.extend({ notes: z.string().max(PAGE_MAX_LENGTH) }))
  .handler(({ context, data }) => markTraders(context.user.id, [data.address], { notes: traderNotesPage(data.notes) }))

const fileFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(someTraders.extend({ folderId: id.nullable() }))
  .handler(({ context, data }) => fileTraders(context.user.id, data.addresses, data.folderId))

const newFolderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: z.string().max(FOLDER_NAME_MAX), addresses: z.array(address).max(1_000) }))
  .handler(({ context, data }) => createTraderFolder(context.user.id, data.name, data.addresses))

const deleteFolderFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ folderId: id }))
  .handler(({ context, data }) => deleteTraderFolder(context.user.id, data.folderId))

const loadFoldersFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => loadTraderFolders(context.user.id))

const hideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(someTraders.extend({ hide: z.boolean() }))
  .handler(({ context, data }) => hideTraders(context.user.id, data.addresses, data.hide))

export const addTrader = (trader: string) => addTraderFn({ data: { address: trader } })
export const followTraderList = (traders: string[], follow: boolean) =>
  followFn({ data: { addresses: traders, follow } })
/** The editor's document as JSON text. */
export const saveTraderNotes = (trader: string, notes: string) => notesFn({ data: { address: trader, notes } })
export const setTraderFolder = (traders: string[], folderId: string | null) =>
  fileFn({ data: { addresses: traders, folderId } })
export const makeTraderFolder = (name: string, traders: string[]) =>
  newFolderFn({ data: { name, addresses: traders } })
export const removeTraderFolder = (folderId: string) => deleteFolderFn({ data: { folderId } })
export const loadFolders = () => loadFoldersFn()
export const setTradersHidden = (addresses: string[], hide: boolean) => hideFn({ data: { addresses, hide } })

/* ----------------------------- The left ⋮'s Settings ----------------------- */

/** Only the fields sent, so a field somebody else just changed is not put back. */
const onlySent = <T extends object>(cleaned: T, sent: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(cleaned).filter(([key]) => key in sent)) as Partial<T>

const loadSettingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async () => {
    const [rules, budgetUsd, realMoney] = await Promise.all([loadTraderRules(), loadCopyBudget(), realMoneyCopying()])
    return { rules, budgetUsd, realMoney }
  })

const loadSetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => loadRuleSets(context.user.id))

const loadListeningFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(() => loadListening())

const saveRulesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.record(z.string(), z.unknown()))
  .handler(({ data }): Promise<TraderRules> => changeTraderRules(onlySent(traderRulesSchema.parse(data), data)))

const saveBudgetFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ budgetUsd: copyBudgetSchema }))
  .handler(({ data }) => saveCopyBudget(data.budgetUsd))

const oneSet = z.object({ setId: id })
// Shortened where it is saved, so a pasted long name is not refused without a word.
const setName = z.string().max(RULE_SET_NAME_MAX * 10)

const newSetFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: setName, likeId: id }))
  .handler(({ context, data }) => createRuleSet(context.user.id, data))

const saveSetFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneSet.extend({ name: setName.optional(), rules: copyRules.optional() }))
  .handler(({ context, data: { setId, ...change } }) => saveRuleSet(context.user.id, setId, change))

const defaultSetFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneSet)
  .handler(({ context, data }) => makeRuleSetDefault(context.user.id, data.setId))

const deleteSetFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneSet)
  .handler(({ context, data }) => deleteRuleSet(context.user.id, data.setId))

const switchOn = z.object({ on: z.boolean() })

const realMoneyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(switchOn)
  .handler(({ data }) => switchRealMoneyCopies(data.on))

const listenFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(switchOn)
  .handler(({ data }) => setListening(data.on))

export const loadSettings = () => loadSettingsFn()
/** The Listen to every coin switch and what the listener last said. */
export const loadListenState = () => loadListeningFn()
export const saveListRules = (change: Partial<TraderRules>) => saveRulesFn({ data: change })
export const saveBudget = (budgetUsd: number | null) => saveBudgetFn({ data: { budgetUsd } })
/** The account's sets of trade rules, oldest first. */
export const loadTradeRules = () => loadSetsFn()
/** A new set of trade rules, holding what another one holds. */
export const makeRuleSet = (name: string, likeId: string) => newSetFn({ data: { name, likeId } })
export const saveRuleSetAs = (setId: string, change: { name?: string; rules?: CopyRules }) =>
  saveSetFn({ data: { setId, ...change } })
export const startCopiesWith = (setId: string) => defaultSetFn({ data: { setId } })
export const removeRuleSet = (setId: string) => deleteSetFn({ data: { setId } })
export const switchRealMoney = (on: boolean) => realMoneyFn({ data: { on } })
export const switchListening = (on: boolean) => listenFn({ data: { on } })

const knownMessage = createErrorMessage(
  {
    [COPY_TRADE_PAGE_LOCKED]: COPY_TRADE_PAGE_LOCKED,
    [COPY_TRADE_PAGE_TOO_LONG]: COPY_TRADE_PAGE_TOO_LONG,
    ...Object.fromEntries(Object.values(TRADER_ERRORS).map((sentence) => [sentence, sentence])),
    "Paste a Hyperliquid wallet address.": "Paste a Hyperliquid wallet address.",
    "That is not a wallet address": "That is not a wallet address. One starts with 0x and has 40 characters after it.",
    COPY_TRADE_READS_BUSY: "Trade is reading other wallets. Try again in a minute.",
  },
  "Copy trade did not answer. Try again."
)

/** A refusal written for the reader comes through as it is. */
export function getCopyTradeErrorMessage(error: unknown): string {
  const said = /^(?:COPY_INPUT|LIVE_EXCHANGE):([^]+)/.exec(error instanceof Error ? error.message : "")
  return said ? said[1] : knownMessage(error)
}
