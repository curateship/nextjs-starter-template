import { STOCK_NO_KEY_MESSAGE } from "@/lib/video/stock-photos"
import { db, type CustomShellDb } from "@/server/db"
import { keepStockPhoto } from "@/server/video/carousel-stock"
import { downloadPexelsPhoto, searchPexelsPhotos, type PexelsPhoto } from "@/server/video/pexels"
import { getPexelsApiKey } from "@/server/video/settings"
import { getOwnedThumbnail } from "@/server/video/thumbnails"

/**
 * Stock photos for the Thumbnail board (Stock photos in Add): the carousel's
 * Pexels search, asking for wide photos for a wide thumbnail and tall ones for
 * a tall cover, and a pick kept in the library on the thumbnail's project. One
 * Pexels key and one hourly count for both (`pexels.ts`).
 */

export async function searchThumbnailStockPhotos(
  owner: string,
  thumbnailId: string,
  query: string,
  search: typeof searchPexelsPhotos = searchPexelsPhotos,
  database: CustomShellDb = db
): Promise<PexelsPhoto[]> {
  const thumbnail = await getOwnedThumbnail(owner, thumbnailId, database)
  const apiKey = await getPexelsApiKey()
  if (!apiKey) throw new Error(STOCK_NO_KEY_MESSAGE)
  return search({ apiKey, query, orientation: thumbnail.shape === "wide" ? "landscape" : "portrait" })
}

export async function keepThumbnailStockPhoto(
  owner: string,
  thumbnailId: string,
  photo: Parameters<typeof keepStockPhoto>[2],
  download: typeof downloadPexelsPhoto = downloadPexelsPhoto,
  database: CustomShellDb = db
) {
  const thumbnail = await getOwnedThumbnail(owner, thumbnailId, database)
  return keepStockPhoto(owner, { type: "project", id: thumbnail.projectId }, photo, download)
}
