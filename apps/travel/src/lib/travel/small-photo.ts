/**
 * A smaller copy of a picture when the host makes one (Unsplash); an uploaded photo is shown as it is. For
 * everywhere a picture is drawn small: a card, a row, a grid. In a file of its own so the picture component
 * that every dashboard draws doesn't bring the Photos tab's code with it.
 */
export function smallPhoto(url: string) {
  try {
    const parsed = new URL(url)
    if (parsed.hostname !== "images.unsplash.com") return url
    parsed.searchParams.set("w", "480")
    parsed.searchParams.set("q", "70")
    return parsed.toString()
  } catch {
    return url
  }
}
