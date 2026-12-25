/** A photo the member picked for a chat: what the server gets, and the address it shows at in the reply box. */
export type PhotoToSend = { base64: string; url: string }

/** The longest side sent, the same as the server keeps (`keepPhotoToSend`). */
const EDGE = 2_048

/** Draws a picked photo again, smaller and as a JPEG, so a phone's big photo does not have to travel whole. Throws in words when it is no picture. */
export async function photoToSend(file: File): Promise<PhotoToSend> {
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
