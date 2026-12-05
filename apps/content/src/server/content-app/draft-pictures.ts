import { and, eq, inArray } from "drizzle-orm"

import { pickVideoThumbnails } from "@/lib/content-app/draft-thumbnails"
import type { DraftPicture } from "@/lib/content-app/editors"
import { carouselSlideSchema, type CarouselFormat } from "@/lib/video/carousel-schema"
import { readThumbnailLayers } from "@/lib/video/thumbnails"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { carouselThumbnail } from "@/server/video/carousels"
import { videoThumbnails } from "@/server/video/schema"

/**
 * Drafts' small pictures for lists that are not a project's Content: the
 * Editors block and Overview's Drafts in progress. Each is the picture the
 * draft's card on Content draws (`workspace/docs/editors-block.md`), so the
 * same video never shows a frame in one place and an icon in another.
 */

/**
 * Videos' pictures: the video's own thumbnail (its picture, else its layers),
 * else `frameUrl`, the main thumbnail or the first clip's frame its list
 * already read (`project-thumbnails.md`). Only the person's own thumbnails
 * are read.
 */
export async function readVideoPictures(
  userId: string,
  videos: readonly { id: string; frameUrl: string | null }[],
  database: CustomShellDb = defaultDb
): Promise<Map<string, DraftPicture>> {
  const pictures = new Map<string, DraftPicture>(videos.map((video) => [video.id, { url: video.frameUrl }]))
  if (!videos.length) return pictures
  const rows = await database
    .select({
      videoId: videoThumbnails.videoId,
      isMain: videoThumbnails.isMain,
      createdAt: videoThumbnails.createdAt,
      shape: videoThumbnails.shape,
      backgroundColor: videoThumbnails.backgroundColor,
      layers: videoThumbnails.layers,
      storagePath: customShellMedia.storagePath,
    })
    .from(videoThumbnails)
    .leftJoin(customShellMedia, eq(customShellMedia.id, videoThumbnails.mediaId))
    .where(and(eq(videoThumbnails.userId, userId), inArray(videoThumbnails.videoId, videos.map((video) => video.id))))
  for (const [videoId, row] of pickVideoThumbnails(rows)) {
    pictures.set(
      videoId,
      row.storagePath
        ? { url: await getPublicMediaUrl(row.storagePath) }
        : { url: null, design: { shape: row.shape, backgroundColor: row.backgroundColor, layers: readThumbnailLayers(row.layers) } }
    )
  }
  return pictures
}

/** A carousel's picture from its stored slides: its first picture, else its first slide drawn small. */
export function carouselPicture(slides: unknown, format: CarouselFormat): DraftPicture {
  const url = carouselThumbnail(slides)
  if (url) return { url }
  const all = Array.isArray(slides) ? slides : []
  const first = carouselSlideSchema.safeParse(all[0])
  return first.success ? { url: null, cover: { slide: first.data, format, count: all.length } } : { url: null }
}

/** A thumbnail's picture: the one drawn from it, else its layers. */
export async function thumbnailPicture(row: {
  storagePath: string | null
  shape: "wide" | "tall"
  backgroundColor: string
  layers: unknown
}): Promise<DraftPicture> {
  return row.storagePath
    ? { url: await getPublicMediaUrl(row.storagePath) }
    : { url: null, design: { shape: row.shape, backgroundColor: row.backgroundColor, layers: readThumbnailLayers(row.layers) } }
}
