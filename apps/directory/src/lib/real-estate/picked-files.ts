import { listOfWords } from "@/lib/directory/awards"

/** How many files a message names before it counts the rest. */
const NAMED_MOST = 3

/** "a.jpg", "a.jpg and b.jpg", "a.jpg, b.jpg, c.jpg and 4 more". */
function fileNames(files: readonly { name: string }[]) {
  const names = files.slice(0, NAMED_MOST).map((file) => file.name)
  return listOfWords(files.length > NAMED_MOST ? [...names, `${files.length - NAMED_MOST} more`] : names)
}

/**
 * What to keep of the files somebody just picked: the good ones, up to the
 * room there is. One bad file never costs the good ones picked with it.
 * `leftOut` names the rest and says why, or is empty when all were kept.
 *
 * @param problemOf why this file cannot be sent, naming it, or null
 * @param most how many the form takes, as a sentence: "A property takes 10 photos."
 */
export function keepPickedFiles<Picked extends { name: string }>(
  picked: readonly Picked[],
  room: number,
  problemOf: (file: Picked) => string | null,
  most: string
): { kept: Picked[]; leftOut: string } {
  const good = picked.filter((file) => !problemOf(file))
  const bad = picked.filter((file) => problemOf(file))
  const over = good.slice(Math.max(room, 0))
  const sentences = bad.slice(0, NAMED_MOST).map((file) => problemOf(file)!)
  if (bad.length > NAMED_MOST) sentences.push(`${bad.length - NAMED_MOST} more could not be added either.`)
  if (over.length) sentences.push(`${most} ${fileNames(over)} ${over.length === 1 ? "was" : "were"} left out.`)
  return { kept: good.slice(0, Math.max(room, 0)), leftOut: sentences.join(" ") }
}
