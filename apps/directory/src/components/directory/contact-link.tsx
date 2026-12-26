import { isOneOwnerMessageEmail } from "@/lib/directory/owner-message-sentences"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

const PHONE = /^(\+?[\d\s().-]+?)(?:\s*(?:ext\.?|x)\s*(\d{1,6}))?$/i

/**
 * Where a typed email or phone number leads, or null. Strangers type these,
 * so only one plain address or one plain number becomes a link: nothing that
 * could name a second person, or fill in a subject or a message.
 */
export function contactHref(value: string): string | null {
  const typed = value.trim()
  if (isOneOwnerMessageEmail(typed)) {
    return /[?&%#:()\\]/.test(typed) ? null : `mailto:${encodeURIComponent(typed).replace("%40", "@")}`
  }
  const [, number = "", extension] = PHONE.exec(typed) ?? []
  const digits = number.replace(/\D/g, "")
  if (digits.length < 7 || digits.length > 15) return null
  return `tel:${number.trim().startsWith("+") ? "+" : ""}${digits}${extension ? `;ext=${extension}` : ""}`
}

/**
 * Somebody's email or phone number in an admin's panel: a click writes to
 * them or calls them, as Posted by does (`posted-by-line.tsx`). Anything that
 * is neither stays plain words.
 */
export function ContactLink({ value, empty = "Not given" }: { value: string | null | undefined; empty?: string }) {
  if (!value?.trim()) return empty
  const href = contactHref(value)
  return href ? (
    <a href={href} className={cn("rounded-sm underline underline-offset-2 hover:text-foreground", focusRing)}>
      {value}
    </a>
  ) : (
    value
  )
}
