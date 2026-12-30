/**
 * "Save to phone contacts" (task people/01, Part 31): a vCard, the file every
 * phone opens as a new contact. It is written from what the person's page
 * shows and nothing else, so a private email can never be in it.
 *
 * Version 3.0, because iPhones and Android phones both read it.
 */
export type ContactCard = {
  name: string
  firstName: string
  lastName: string
  role: string
  place: string
  phone: string
  website: string
  pageUrl: string
}

/** A comma, a semicolon and a new line all mean something in this format, so each is written escaped. */
const escaped = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,")

/** Lines end with CR LF and are folded at 75 bytes, never inside a letter. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  const lines: string[] = []
  let current = ""
  let bytes = 0
  for (const letter of line) {
    const size = encoder.encode(letter).length
    if (bytes + size > 74) {
      lines.push(current)
      current = " "
      bytes = 1
    }
    current += letter
    bytes += size
  }
  return [...lines, current].join("\r\n")
}

export function contactCardText(card: ContactCard): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escaped(card.lastName)};${escaped(card.firstName)};;;`,
    `FN:${escaped(card.name)}`,
    card.place ? `ORG:${escaped(card.place)}` : "",
    card.role ? `TITLE:${escaped(card.role)}` : "",
    card.phone ? `TEL;TYPE=VOICE:${escaped(card.phone)}` : "",
    // An address is written as it is: escaping would break it.
    card.website ? `URL:${card.website}` : "",
    card.pageUrl !== card.website ? `URL:${card.pageUrl}` : "",
    "END:VCARD",
  ]
  return `${lines.filter(Boolean).map(fold).join("\r\n")}\r\n`
}

export const contactCardPath = (slug: string) => `/people/contact-card/${encodeURIComponent(slug)}`
