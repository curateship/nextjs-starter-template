const inWords = (count: number) => count.toLocaleString("en-US")

/**
 * How much of a capped box is used, one way everywhere: "12 of 300". A screen
 * reader hears "characters" after it, which the eye reads from the box above.
 */
export function CharsOf({ used, max }: { used: number; max: number }) {
  return (
    <>
      {inWords(used)} of {inWords(max)}
      <span className="sr-only"> characters</span>
    </>
  )
}
