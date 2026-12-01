import * as React from "react"

/**
 * A web or email address that breaks after a "/", ".", "@", "?" or "&" when
 * it needs two lines, never inside a word: "deskstretch.example/gui de" and
 * "willow.sample@outlook. com" broke mid-word in a narrow right panel (polish
 * batch 11). A piece still wider than its line breaks anywhere, as before.
 */
export function AddressText({ text }: { text: string }) {
  const pieces = text.split(/(?<=[/.@?&])/)
  return (
    <>
      {pieces.map((piece, index) => (
        <React.Fragment key={index}>
          {piece}
          {index < pieces.length - 1 ? <wbr /> : null}
        </React.Fragment>
      ))}
    </>
  )
}

/** Where a link in a profile goes: as written when it says its scheme, else on https. Anything else, such as "javascript:", only ever reads as a host. */
export function addressHref(link: string): string {
  return /^https?:\/\//i.test(link) ? link : `https://${link}`
}
