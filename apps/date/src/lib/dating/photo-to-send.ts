/** A photo the member picked for a chat: what the server gets, and the address it shows at in the reply box. */
export type PhotoToSend = { base64: string; url: string }

/** The longest side sent, the same as the server keeps (`keepPhotoToSend`). */
const EDGE = 2_048

/** Draws a picked photo again, smaller and as a JPEG, so a phone's big photo does not have to travel whole. Throws in words when it is no picture. */
export async function photoToSend(file: Blob): Promise<PhotoToSend> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That file is not a picture Date can send. Use a JPEG or a PNG.")
  })
  const scale = Math.min(1, EDGE / Math.max(picture.width, picture.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(picture.width * scale))
  canvas.height = Math.max(1, Math.round(picture.height * scale))
  canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  const url = canvas.toDataURL("image/jpeg", 0.88)
  return { base64: url.slice(url.indexOf(",") + 1), url }
}

/** A photo the server handed back, as it was kept there: a JPEG. */
export function photoBack(base64: string): PhotoToSend {
  return { base64, url: `data:image/jpeg;base64,${base64}` }
}

/** The photo of a message that did not go, from the member's own pictures. */
export async function photoOfMessage(photoId: string): Promise<PhotoToSend> {
  const answer = await fetch(`/api/dating/picture/${photoId}`).catch(() => null)
  if (!answer?.ok) throw new Error(PHOTO_NOT_BACK)
  return photoToSend(await answer.blob())
}

export const PHOTO_NOT_BACK = "The photo could not be brought back. Pick it again."
