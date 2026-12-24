import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeAuthError } from "@/lib/api/error-message"
import { getExportErrorMessage } from "@/lib/api/video/exports"
import { AI_KEY_MISSING_MESSAGES } from "@/lib/video/ai-providers"
import {
  CAROUSEL_CONFLICT_MESSAGE,
  CAROUSEL_EMPTY_EXPORT_MESSAGE,
  CAROUSEL_EXPORT_FAILED_MESSAGE,
  CAROUSEL_FORMATS,
  CAROUSEL_KEEP_FAILED_MESSAGE,
  CAROUSEL_MEDIA_MISSING_MESSAGE,
  CAROUSEL_ITEM_LIMIT_MESSAGE,
  CAROUSEL_NAME_MAX,
  CAROUSEL_NAME_REQUIRED_MESSAGE,
  CAROUSEL_NOT_FOUND_MESSAGE,
  CAROUSEL_ONE_VIDEO_MESSAGE,
  CAROUSEL_VIDEO_FAILED_MESSAGE,
  CAROUSEL_VIDEO_MUSIC_MISSING_MESSAGE,
  CAROUSEL_VIDEO_SECONDS,
  CAROUSEL_VIDEO_TRANSITIONS,
  FIRST_FRAMES_NOT_FOUND_MESSAGE,
  SAVED_CAROUSEL_INVALID_MESSAGE,
  carouselSlidesSchema,
  type CarouselFormat,
  type CarouselGradientShadowItem,
  type CarouselMediaFit,
  type CarouselMediaItem,
  type CarouselShadowDirection,
  type CarouselSlide,
  type CarouselSlideItem,
  type CarouselTextAlign,
  type CarouselTextItem,
} from "@/lib/video/carousel-schema"
import { CAROUSEL_PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/carousel-projects"
import { CAROUSEL_STATUSES, VIDEO_SORTS, type VideoSort, type CarouselStatus } from "@/lib/video/project-videos"
import { adminGet, adminPost } from "@/server/guards"
import {
  getOwnedCarouselProjectItem,
  type CarouselProjectItem,
} from "@/server/video/carousel-projects"
import { keepCarouselExport } from "@/server/video/carousel-exports"
import { listVideoMedia } from "@/server/video/media-list"
import { makeCarouselVideo } from "@/server/video/carousel-video"
import {
  suggestFirstSlideLines,
  translateCarousel,
  writeCarouselCaption,
  writeCarouselDraft,
  type CarouselSource,
} from "@/server/video/carousel-writer"
import {
  CAROUSEL_NO_WORDS_MESSAGE,
  CAROUSEL_SLIDE_COUNT,
  CAROUSEL_SOURCE_EMPTY_MESSAGE,
  CAROUSEL_WRITER_LABELS,
  FIRST_SLIDE_NO_TEXT_MESSAGE,
  LINK_REFUSED_MESSAGE,
  LINK_UNREADABLE_MESSAGE,
  PROJECT_SCRIPT_EMPTY_MESSAGE,
} from "@/lib/video/carousel-writing"
import {
  TRANSLATE_LANGUAGES,
  TRANSLATE_LANGUAGES_AT_ONCE,
} from "@/lib/video/translate"
import {
  keepCarouselStockPhoto,
  searchCarouselStockPhotos,
} from "@/server/video/carousel-stock"
import {
  STOCK_DOWNLOAD_FAILED_MESSAGE,
  STOCK_NO_KEY_MESSAGE,
} from "@/lib/video/stock-photos"
import type { PexelsPhoto } from "@/server/video/pexels"
import {
  listOwnedCarouselVersions,
  restoreOwnedCarouselVersion,
  type CarouselVersionItem,
} from "@/server/video/carousel-versions"
import {
  VERSION_NOT_FOUND_MESSAGE,
  VERSION_UNREADABLE_MESSAGE,
} from "@/lib/video/project-versions"
import {
  carouselProjectOf,
  createCarouselFromFrames,
  createCarouselFromTemplate,
  keepRefusedCarousel as keepRefusedOwnedCarousel,
  listOwnedTemplates,
  listCarouselsMadeFrom,
  listProjectCarousels,
  openProjectCarousel,
  rememberOpenCarousel,
  setCarouselTemplate,
  setCarouselPinned,
  setCarouselsArchived,
  summarizeCarouselDelete,
  createOwnedCarousel,
  deleteOwnedCarousels,
  duplicateOwnedCarousel,
  polishOwnedCarouselText,
  renameOwnedCarousel,
  writeCarousel,
  type CarouselDetail,
  type CarouselItem,
  type CarouselListItem,
  type CarouselListResponse,
} from "@/server/video/carousels"

export type {
  CarouselVersionItem,
  PexelsPhoto,
  CarouselDetail,
  CarouselFormat,
  CarouselGradientShadowItem,
  CarouselItem,
  CarouselListItem,
  CarouselListResponse,
  CarouselMediaFit,
  CarouselMediaItem,
  CarouselShadowDirection,
  CarouselSlide,
  CarouselSlideItem,
  CarouselTextAlign,
  CarouselTextItem,
}

const KNOWN_MESSAGES = new Set([
  CAROUSEL_NAME_REQUIRED_MESSAGE,
  CAROUSEL_NOT_FOUND_MESSAGE,
  CAROUSEL_CONFLICT_MESSAGE,
  SAVED_CAROUSEL_INVALID_MESSAGE,
  FIRST_FRAMES_NOT_FOUND_MESSAGE,
  CAROUSEL_PROJECT_NOT_FOUND_MESSAGE,
  "Project not found",
  "A carousel needs at least one slide.",
  "A carousel can have at most 20 slides.",
  CAROUSEL_ITEM_LIMIT_MESSAGE,
  CAROUSEL_ONE_VIDEO_MESSAGE,
  CAROUSEL_VIDEO_FAILED_MESSAGE,
  CAROUSEL_VIDEO_MUSIC_MISSING_MESSAGE,
  CAROUSEL_MEDIA_MISSING_MESSAGE,
  CAROUSEL_EXPORT_FAILED_MESSAGE,
  CAROUSEL_EMPTY_EXPORT_MESSAGE,
  CAROUSEL_KEEP_FAILED_MESSAGE,
  STOCK_NO_KEY_MESSAGE,
  STOCK_DOWNLOAD_FAILED_MESSAGE,
  CAROUSEL_NO_WORDS_MESSAGE,
  CAROUSEL_SOURCE_EMPTY_MESSAGE,
  FIRST_SLIDE_NO_TEXT_MESSAGE,
  LINK_REFUSED_MESSAGE,
  LINK_UNREADABLE_MESSAGE,
  PROJECT_SCRIPT_EMPTY_MESSAGE,
  VERSION_NOT_FOUND_MESSAGE,
  VERSION_UNREADABLE_MESSAGE,
])

// The words ffmpeg's runner uses when it is missing on the server
// (`src/server/video/ffmpeg.ts`), kept here so the browser need not load it.
const FFMPEG_MISSING_TEXT = "ffmpeg is not installed on this server"
const EXPORT_FALLBACK_MESSAGE = "The export could not be made."

export function getCarouselErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (KNOWN_MESSAGES.has(message)) return message
  if (message === "Select a text layer first.") return message
  if (message.includes("AI_LIMIT_REACHED")) {
    return "Your monthly AI allowance is used up."
  }
  if (AI_KEY_MISSING_MESSAGES.has(message)) return message
  if (message.startsWith("Carousel text help")) return message
  if (CAROUSEL_WRITER_LABELS.some((label) => message.startsWith(label))) {
    return message
  }
  // Pexels' own refusals: the key, the hour's searches, or the site down.
  if (message.startsWith("Pexels")) return message
  if (message === FFMPEG_MISSING_TEXT) return message
  // A carousel made into a video is queued like any export.
  const exportMessage = getExportErrorMessage(error)
  if (exportMessage !== EXPORT_FALLBACK_MESSAGE) return exportMessage
  return describeAuthError(message) ?? "Something went wrong with the carousel. Check your connection and try again."
}

const carouselIdSchema = z.object({
  carouselId: z.string().min(1).max(36),
})
const nameSchema = z.object({
  name: z.string().min(1).max(CAROUSEL_NAME_MAX),
})
const projectIdSchema = z.object({ projectId: z.string().min(1).max(36) })
const listSchema = projectIdSchema.extend({
  page: z.number().int().optional(),
  sort: z.enum(VIDEO_SORTS).optional(),
  status: z.enum(CAROUSEL_STATUSES).optional(),
  archived: z.boolean().optional(),
  draftsFirst: z.boolean().optional(),
})
const saveSchema = carouselIdSchema.extend({
  slides: carouselSlidesSchema,
  format: z.enum(CAROUSEL_FORMATS),
  caption: z.string().max(2_200),
  version: z.number().int().min(1),
})
const deleteSchema = z.object({
  carouselIds: z.array(z.string().min(1).max(36)).min(1).max(100),
})
const textHelpSchema = carouselIdSchema.extend({
  slideId: z.string().min(1).max(64),
  itemId: z.string().min(1).max(64),
})

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .validator(listSchema)
  .handler(({ data, context }) => listProjectCarousels({ userId: context.user.id, ...data }))

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(nameSchema.extend(projectIdSchema.shape).extend({ format: z.enum(CAROUSEL_FORMATS) }))
  .handler(({ data, context }) =>
    createOwnedCarousel(context.user.id, data.projectId, data.name, data.format)
  )

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(
    carouselIdSchema.extend({ format: z.enum(CAROUSEL_FORMATS).optional() })
  )
  .handler(({ data, context }) =>
    duplicateOwnedCarousel(context.user.id, data.carouselId, data.format)
  )

const renameFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(carouselIdSchema.extend(nameSchema.shape))
  .handler(({ data, context }) =>
    renameOwnedCarousel(context.user.id, data.carouselId, data.name)
  )

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(saveSchema)
  .handler(({ data, context }) =>
    writeCarousel(context.user.id, data.carouselId, {
      slides: data.slides,
      format: data.format,
      caption: data.caption,
      expectedVersion: data.version,
    })
  )

const keepRefusedFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(saveSchema.omit({ version: true }))
  .handler(({ data: { carouselId, ...work }, context }) =>
    keepRefusedOwnedCarousel(context.user.id, carouselId, work)
  )

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(deleteSchema)
  .handler(({ data, context }) =>
    deleteOwnedCarousels(context.user.id, data.carouselIds)
  )

const textHelpFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .validator(textHelpSchema)
  .handler(({ data, context }) =>
    polishOwnedCarouselText(
      context.user.id,
      data.carouselId,
      data.slideId,
      data.itemId
    )
  )

/** The Carousels tab: one carousel project's carousels. */
export function listCarousels(
  projectId: string,
  options: {
    page?: number
    sort?: VideoSort
    status?: CarouselStatus
    archived?: boolean
    draftsFirst?: boolean
  } = {}
) {
  return listFn({ data: { projectId, ...options } })
}

/** A blank carousel in a carousel project, in the project's look. */
export function createCarousel(projectId: string, name: string, format: CarouselFormat) {
  return createFn({ data: { projectId, name, format } })
}

const fromFramesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      projectId: z.string().min(1).max(36),
      firstFrameIds: z.array(z.string().min(1).max(36)).min(1).max(20),
      format: z.enum(CAROUSEL_FORMATS),
    })
  )
  .handler(async ({ data, context }) =>
    createCarouselFromFrames(
      context.user.id,
      data.projectId,
      data.firstFrameIds,
      data.format
    )
  )

/**
 * A new carousel with one slide per first frame of a project's video, in the
 * order given, in the same project.
 */
export function createCarouselFromFirstFrames(projectId: string, firstFrameIds: string[], format: CarouselFormat) {
  return fromFramesFn({ data: { projectId, firstFrameIds, format } })
}

/** A copy of a carousel, or, given a shape, a copy moved into that shape. */
export function duplicateCarousel(carouselId: string, format?: CarouselFormat) {
  return duplicateFn({ data: { carouselId, format } })
}

export function renameCarousel(carouselId: string, name: string) {
  return renameFn({ data: { carouselId, name } })
}

export function saveCarousel(
  carouselId: string,
  value: {
    slides: CarouselSlide[]
    format: CarouselFormat
    caption: string
    version: number
  }
) {
  return saveFn({ data: { carouselId, ...value } })
}

/** A window's own slides, kept as a new carousel because another window saved first. */
export function keepRefusedCarousel(
  carouselId: string,
  work: { slides: CarouselSlide[]; format: CarouselFormat; caption: string }
) {
  return keepRefusedFn({ data: { carouselId, ...work } })
}

export function deleteCarousels(carouselIds: string[]) {
  return deleteFn({ data: { carouselIds } })
}

const exportFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      carouselId: z.string().min(1).max(36),
      pdf: z.boolean().default(false),
      slideshow: z.object({ soundId: z.string().min(1).max(36).nullable() }).nullable().default(null),
    })
  )
  .handler(async ({ data, context }) => {
    const kept = await keepCarouselExport({ userId: context.user.id, carouselId: data.carouselId })
    // It goes into its project's Archive by itself; the download goes ahead whatever happens there.
    const { addCarouselExportToArchive } = await import("@/server/content-app/export-archive")
    await addCarouselExportToArchive({
      userId: context.user.id,
      exportId: kept.id,
      carouselId: data.carouselId,
      pdf: data.pdf,
      slideshow: data.slideshow,
    }).catch(
      (error: unknown) => console.error("A carousel export was not added to its project's Archive", kept.id, error)
    )
    return kept
  })

/**
 * Export the saved carousel: the server draws every slide, zips them with the
 * caption and keeps the export, and puts a copy in the project's Archive, with
 * its PDF when `pdf` and a slideshow video when `slideshow`
 * (`workspace/docs/archive.md`). The export's own file address hands the ZIP
 * over straight away.
 */
export function exportCarousel(
  carouselId: string,
  also: { pdf: boolean; slideshow: { soundId: string | null } | null } = { pdf: false, slideshow: null }
) {
  return exportFn({ data: { carouselId, ...also } })
}

export function polishCarouselText(
  carouselId: string,
  slideId: string,
  itemId: string
) {
  return textHelpFn({ data: { carouselId, slideId, itemId } })
}

// The pictures in one of the person's collections, from their whole library
// rather than this carousel's shelf (workspace/docs/media-collections.md).
// Only the caller's own files are listed, so another person's collection id
// lists nothing. Pictures and clips, unless the Image panel's Type row ticks
// just one.
const carouselMediaTypes = z
  .array(z.enum(["image", "video"]))
  .max(2)
  .optional()

const collectionPicturesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      collectionId: z.string().min(1).max(36),
      search: z.string().trim().max(120).default(""),
      fileTypes: carouselMediaTypes,
      page: z.number().int().min(1).max(1_000).default(1),
    })
  )
  .handler(async ({ data, context }) => {
    const page = await listVideoMedia({
      page: data.page,
      userId: context.user.id,
      fileTypes: data.fileTypes?.length ? data.fileTypes : ["image", "video"],
      pageSize: 30,
      search: data.search,
      collectionId: data.collectionId,
    })
    return { media: page.media, total: page.total }
  })

export function listCollectionPictures(
  collectionId: string,
  search = "",
  fileTypes?: ("image" | "video")[],
  page = 1
) {
  return collectionPicturesFn({ data: { collectionId, search, fileTypes, page } })
}

// What each row of the Image panel's Collection list would show with the
// same types and search: this carousel's shelf under "shelf", and each
// collection, from the whole library, under its id.
const carouselMediaCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    carouselIdSchema.extend({
      search: z.string().trim().max(120).default(""),
      fileTypes: carouselMediaTypes,
    })
  )
  .handler(async ({ data, context }) => {
    const shelfTypes = data.fileTypes?.length
      ? data.fileTypes
      : (["image", "video"] as const)
    const [shelf, library] = await Promise.all([
      listVideoMedia({
        userId: context.user.id,
        scope: { type: "carousel", id: data.carouselId },
        fileTypes: [...shelfTypes],
        pageSize: 1,
        search: data.search,
      }),
      listVideoMedia({
        userId: context.user.id,
        fileTypes: data.fileTypes?.length ? data.fileTypes : ["image", "video"],
        pageSize: 1,
        search: data.search,
        withCounts: true,
      }),
    ])
    return {
      ...library.collection_counts?.by_collection,
      shelf: shelf.total,
    } as Record<string, number>
  })

export function loadCarouselMediaCounts(
  carouselId: string,
  search = "",
  fileTypes?: ("image" | "video")[]
) {
  return carouselMediaCountsFn({ data: { carouselId, search, fileTypes } })
}

const stockSearchFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    carouselIdSchema.extend({ query: z.string().trim().min(1).max(100) })
  )
  .handler(({ data, context }) =>
    searchCarouselStockPhotos(context.user.id, data.carouselId, data.query)
  )

const stockKeepFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    carouselIdSchema.extend({
      photo: z.object({
        pexelsId: z.number().int(),
        fileUrl: z.string().url().max(2_048),
        pageUrl: z.string().max(2_048),
        photographer: z.string().max(200),
        photographerUrl: z.string().max(2_048),
      }),
    })
  )
  .handler(({ data, context }) =>
    keepCarouselStockPhoto(context.user.id, data.carouselId, data.photo)
  )

/** Free Pexels photos for a search, tall or square to suit the carousel. */
export function searchStockPhotos(carouselId: string, query: string) {
  return stockSearchFn({ data: { carouselId, query } })
}

/** Saves one Pexels photo onto the carousel's shelf, ready to place. */
export function keepStockPhoto(carouselId: string, photo: PexelsPhoto) {
  return stockKeepFn({
    data: {
      carouselId,
      photo: {
        pexelsId: photo.pexelsId,
        fileUrl: photo.fileUrl,
        pageUrl: photo.pageUrl,
        photographer: photo.photographer,
        photographerUrl: photo.photographerUrl,
      },
    },
  })
}

const videoFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    carouselIdSchema.extend({
      secondsPerSlide: z
        .number()
        .min(CAROUSEL_VIDEO_SECONDS.min)
        .max(CAROUSEL_VIDEO_SECONDS.max),
      transition: z.enum(CAROUSEL_VIDEO_TRANSITIONS),
      music: z
        .object({
          mediaId: z.string().min(1).max(36),
          // Measured by the browser from the file; it only sets how many
          // times the track repeats under this person's own video.
          sourceDurationMs: z.number().positive().max(4 * 60 * 60_000),
        })
        .optional(),
    })
  )
  .handler(({ data, context }) =>
    makeCarouselVideo({
      userId: context.user.id,
      carouselId: data.carouselId,
      secondsPerSlide: data.secondsPerSlide,
      transition: data.transition,
      music: data.music,
    })
  )

/**
 * Turns the saved carousel into a 9:16 video project and queues its export.
 * The export then shows on that video's Exports in the editor.
 */
export function makeVideoFromCarousel(
  carouselId: string,
  options: {
    secondsPerSlide: number
    transition: (typeof CAROUSEL_VIDEO_TRANSITIONS)[number]
    music?: { mediaId: string; sourceDurationMs: number }
  }
) {
  return videoFn({ data: { carouselId, ...options } })
}

const draftFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      carouselProjectId: z.string().min(1).max(36),
      source: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("topic"), text: z.string().trim().min(1).max(300) }),
        z.object({ kind: z.literal("notes"), text: z.string().trim().min(1).max(20_000) }),
        z.object({ kind: z.literal("video"), videoId: z.string().min(1).max(36) }),
        z.object({ kind: z.literal("link"), url: z.string().trim().url().max(2_048) }),
      ]),
      slideCount: z
        .number()
        .int()
        .min(CAROUSEL_SLIDE_COUNT.min)
        .max(CAROUSEL_SLIDE_COUNT.max),
      format: z.enum(CAROUSEL_FORMATS),
    })
  )
  .handler(({ data, context }) =>
    writeCarouselDraft({ userId: context.user.id, ...data })
  )

const firstSlideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(carouselIdSchema.extend({ itemId: z.string().min(1).max(64) }))
  .handler(({ data, context }) =>
    suggestFirstSlideLines({ userId: context.user.id, ...data })
  )

const captionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(carouselIdSchema)
  .handler(({ data, context }) =>
    writeCarouselCaption({ userId: context.user.id, carouselId: data.carouselId })
  )

const translateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    carouselIdSchema.extend({
      languages: z
        .array(z.enum(TRANSLATE_LANGUAGES))
        .min(1)
        .max(TRANSLATE_LANGUAGES_AT_ONCE),
    })
  )
  .handler(async ({ data, context }) => {
    const result = await translateCarousel({ userId: context.user.id, ...data })
    // A failed language says why in words meant for the person, never the
    // raw text of a database or provider error.
    return {
      ...result,
      failed: result.failed.map((item) => ({
        ...item,
        message: getCarouselErrorMessage(new Error(item.message)),
      })),
    }
  })

export type { CarouselSource }

/**
 * A new carousel in a carousel project, written by the chosen writer from a
 * topic, notes, a script or a page.
 */
export function writeCarouselWithAi(
  carouselProjectId: string,
  source: CarouselSource,
  slideCount: number,
  format: CarouselFormat
) {
  return draftFn({ data: { carouselProjectId, source, slideCount, format } })
}

/** Three other ways to word the first slide's picked text layer. */
export function suggestFirstSlide(carouselId: string, itemId: string) {
  return firstSlideFn({ data: { carouselId, itemId } })
}

/** A post caption written from the saved slides, with no hashtags. */
export function writeCaption(carouselId: string) {
  return captionFn({ data: { carouselId } })
}

/** One translated copy of the saved carousel per language. */
export function translateCarouselCopies(
  carouselId: string,
  languages: (typeof TRANSLATE_LANGUAGES)[number][]
) {
  return translateFn({ data: { carouselId, languages } })
}

const templatesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: z.string().min(1).max(36).nullable() }))
  .handler(({ data, context }) => listOwnedTemplates(context.user.id, data.projectId))

const markTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(carouselIdSchema.extend({ isTemplate: z.boolean() }))
  .handler(({ data, context }) =>
    setCarouselTemplate(context.user.id, data.carouselId, data.isTemplate)
  )

const fromTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    nameSchema.extend({ templateId: z.string().min(1).max(36) }).extend(projectIdSchema.shape)
  )
  .handler(({ data, context }) =>
    createCarouselFromTemplate(context.user.id, data.projectId, data.templateId, data.name)
  )

const projectCarouselsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: z.string().min(1).max(36) }))
  .handler(({ data, context }) =>
    listCarouselsMadeFrom(context.user.id, data.projectId)
  )

const versionsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(carouselIdSchema)
  .handler(
    ({ data, context }): Promise<CarouselVersionItem[]> =>
      listOwnedCarouselVersions(context.user.id, data.carouselId)
  )

const restoreVersionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(carouselIdSchema.extend({ versionId: z.string().min(1).max(36) }))
  .handler(({ data, context }) =>
    restoreOwnedCarouselVersion(context.user.id, data.carouselId, data.versionId)
  )

/** This person's templates for New carousel, `projectId`'s own first. */
export function listCarouselTemplates(projectId: string | null = null) {
  return templatesFn({ data: { projectId } })
}

/** Marks a carousel as a template, or takes the mark off. */
export function markCarouselTemplate(carouselId: string, isTemplate: boolean) {
  return markTemplateFn({ data: { carouselId, isTemplate } })
}

/** A new carousel in a carousel project, copied from a template. */
export function createFromTemplate(projectId: string, templateId: string, name: string) {
  return fromTemplateFn({ data: { projectId, templateId, name } })
}

/** The carousels made from a video project. */
export function listCarouselsOfProject(projectId: string) {
  return projectCarouselsFn({ data: { projectId } })
}

/** The carousel's kept earlier versions, newest first. */
export function listCarouselVersions(carouselId: string) {
  return versionsFn({ data: { carouselId } })
}

/** Brings a version back; what was there is kept first. */
export function restoreCarouselVersion(carouselId: string, versionId: string) {
  return restoreVersionFn({ data: { carouselId, versionId } })
}

// ------------------------------------------- The Carousels tab ----------

const openFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(projectIdSchema.extend({ carouselId: z.string().min(1).max(36).optional() }))
  .handler(async ({ data, context }): Promise<OpenedCarousel> => {
    const userId = context.user.id
    const project = await getOwnedCarouselProjectItem(userId, data.projectId).catch(
      (error: unknown) => {
        if (error instanceof Error && error.message === CAROUSEL_PROJECT_NOT_FOUND_MESSAGE) return null
        throw error
      }
    )
    if (!project) {
      // An address from before carousel projects named the carousel itself.
      const movedTo = await carouselProjectOf(userId, data.projectId)
      if (!movedTo) throw new Error(CAROUSEL_PROJECT_NOT_FOUND_MESSAGE)
      return { moved: { projectId: movedTo, carouselId: data.projectId } }
    }
    // Its project, for the back button: a carousel project from before carousels joined projects becomes one.
    const { adoptLooseParts } = await import("@/server/content-app/projects")
    await adoptLooseParts(userId)
    const carousel = await openProjectCarousel({ userId, ...data })
    return { project, carousel }
  })

/** What opening a carousel project answers, or where an old address now lives. */
export type OpenedCarousel =
  | { project: CarouselProjectItem; carousel: CarouselDetail | null; moved?: never }
  | { moved: { projectId: string; carouselId: string }; project?: never; carousel?: never }

const rememberFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(carouselIdSchema)
  .handler(({ data, context }) => rememberOpenCarousel(context.user.id, data.carouselId))

const pinFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(carouselIdSchema.extend({ pinned: z.boolean() }))
  .handler(({ data, context }) => setCarouselPinned(context.user.id, data.carouselId, data.pinned))

const archiveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(deleteSchema.extend({ archived: z.boolean() }))
  .handler(({ data, context }) =>
    setCarouselsArchived(context.user.id, data.carouselIds, data.archived)
  )

const deleteSummaryFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(deleteSchema)
  .handler(({ data, context }) => summarizeCarouselDelete(context.user.id, data.carouselIds))

/**
 * A carousel project and the carousel the editor opens in it: the one named,
 * else the one last open, else the first, or null when it has none. Given
 * the id of a carousel from an old address, it answers where that carousel
 * lives now, so the page can send the browser there.
 */
export function openCarousel(projectId: string, carouselId?: string) {
  return openFn({ data: { projectId, carouselId } })
}

/** Remembers the open carousel, so its project opens on it next time. */
export function rememberCarousel(carouselId: string) {
  return rememberFn({ data: { carouselId } })
}

export function pinCarousel(carouselId: string, pinned: boolean) {
  return pinFn({ data: { carouselId, pinned } })
}

/** Archives carousels, or brings them back with `archived: false`. */
export function archiveCarousels(carouselIds: string[], archived: boolean) {
  return archiveFn({ data: { carouselIds, archived } })
}

/** Moves carousels into another carousel project. */
/** How many carousels and kept exports a delete takes. */
export function loadCarouselDeleteSummary(carouselIds: string[]) {
  return deleteSummaryFn({ data: { carouselIds } })
}
