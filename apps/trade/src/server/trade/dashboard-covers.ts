import { defaultTradePage } from "@/lib/trade/trade-pages"
import { db, type CustomShellDb } from "@/server/db"
import { setBotsPageCover } from "@/server/trade/bots-page"
import { setCopyTradePageCover } from "@/server/trade/copy-trade/page"
import { setTradePageCover } from "@/server/trade/pages"

/** Puts one cover on the person's Trade, Bots and Copy trade pages, all or none of them. */
export async function setCoverEverywhere(
  userId: string,
  cover: { coverUrl: string | null; coverImages: string[] },
  database: CustomShellDb = db
) {
  await database.transaction(async (transaction) => {
    const tx = transaction as unknown as CustomShellDb
    // The starting page is stored only when Trade's page was never written.
    await setTradePageCover(userId, cover, JSON.stringify(defaultTradePage()), tx)
    await setBotsPageCover(userId, cover, tx)
    await setCopyTradePageCover(userId, cover, tx)
  })
}
