import { sendDirectoryEmail, type DirectoryEmail } from "@/server/directory/mail"

/** Telling somebody the answer is a courtesy, so a failure is reported and never undoes the decision. */
export async function emailedAnswer(message: DirectoryEmail): Promise<boolean> {
  try {
    return (await sendDirectoryEmail(message)).delivered
  } catch {
    return false
  }
}
