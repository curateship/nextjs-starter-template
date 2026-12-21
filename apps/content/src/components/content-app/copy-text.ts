import { showErrorToast } from "@/lib/toast/error-toast"

/** Copies the words, or says `failed`; true once they are on the clipboard. */
export async function copyText(text: string, failed: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    showErrorToast(failed)
    return false
  }
}
