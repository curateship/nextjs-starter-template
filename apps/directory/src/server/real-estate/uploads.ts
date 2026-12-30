import { and, eq } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { cleanOriginalName, getMediaFileType, storedFilename, validateMediaContent } from "@/server/media/library"
import { deleteFromR2, getPublicMediaUrl, uploadToR2 } from "@/server/media/storage"
import { siteRealEstate, type RealEstateUpload } from "@/server/real-estate/schema"
import { customShellMedia } from "@/server/schema"

/**
 * Photos sent with Post a property (task real-estate/01, Part 13). Somebody
 * with no account cannot open the media library, so their photos come with
 * the form, the way a suggested event's photo does.
 *
 * They wait in a folder of their own. An approval files them in the library
 * under the admin who approved, and deleting the property deletes the files.
 */

/** Where a photo waits. Not a person's folder, on purpose. */
const FOLDER = "real-estate-submissions"

export type UploadedPhoto = { name: string; type: string; bytes: Uint8Array }

/** The shell's own check that the bytes are the picture they claim to be. */
export function photoContentProblem(photo: UploadedPhoto): string | null {
  try {
    validateMediaContent(photo.type, photo.bytes)
    return null
  } catch {
    return `${photo.name || "A photo"} is not the picture it says it is. Try another one.`
  }
}

/** Stores the photos, all or none: a failure takes back the ones already stored. */
export async function storeUploads(photos: UploadedPhoto[], folder = FOLDER): Promise<RealEstateUpload[]> {
  const stored: RealEstateUpload[] = []
  try {
    for (const photo of photos) {
      // Cleaned the way the media library cleans a name, so "../x.png" keeps only its last part.
      const name = cleanOriginalName(photo.name)
      const path = `${folder}/${storedFilename(name, photo.type)}`
      await uploadToR2(path, photo.bytes, photo.type)
      stored.push({ path, url: await getPublicMediaUrl(path), name, type: photo.type, size: photo.bytes.byteLength })
    }
    return stored
  } catch (error) {
    await deleteUploads(stored)
    throw error
  }
}

/** Deletes stored photos. Never throws: what they belonged to is gone already. */
export async function deleteUploads(uploads: readonly RealEstateUpload[]): Promise<void> {
  await Promise.all(uploads.map((upload) => deleteFromR2(upload.path).catch(() => undefined)))
}

/** An approval: the form's photos join the library under the admin who approved, and stop being the form's. */
export async function keepUploads(
  workspaceId: string,
  propertyId: string,
  adminId: string,
  database: CustomShellDb,
  at: Date = now()
): Promise<void> {
  const here = and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, workspaceId))
  const [row] = await database
    .select({ uploads: siteRealEstate.uploads, title: siteRealEstate.title })
    .from(siteRealEstate)
    .where(here)
    .limit(1)
  if (!row?.uploads.length) return
  await database.transaction(async (tx) => {
    await tx.insert(customShellMedia).values(
      row.uploads.map((upload) => ({
        id: uuid(),
        workspaceId,
        userId: adminId,
        filename: upload.path.slice(FOLDER.length + 1),
        originalName: upload.name || "photo",
        altText: row.title,
        fileSize: upload.size,
        mimeType: upload.type,
        fileType: getMediaFileType(upload.type),
        storagePath: upload.path,
        emailProtectedAt: null,
        createdAt: at,
        updatedAt: at,
      }))
    )
    await tx.update(siteRealEstate).set({ uploads: [] }).where(here)
  })
}
