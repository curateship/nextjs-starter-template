import { SoundWave } from "@/components/pomodoro/sound-wave"

/**
 * The file itself at the top of Details: a member's upload, an AI file, a
 * reported file, and a background or a sound of the catalogue (Tyler's polish
 * pick "One preview for every file", 1 Jan 2027). Films and sounds play on a
 * click.
 */
export function MediaPreview({
  kind,
  url,
  poster,
  name,
  seed,
  missing = "The file is gone.",
}: {
  kind: string | null
  url: string | null
  /** The still shown before a film plays, and in its place without one. */
  poster?: string | null
  /** What a screen reader calls it. */
  name: string
  /** What a sound's wave is drawn from. */
  seed: string
  /** Said with no file to show. */
  missing?: string
}) {
  const box = "aspect-video w-full rounded-lg bg-muted object-cover"
  const wave = (
    <span className="block h-20 overflow-hidden rounded-lg">
      <SoundWave seed={seed} />
    </span>
  )
  if (kind === "audio")
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {wave}
        {url ? (
          <audio key={url} src={url} aria-label={`Play ${name}`} controls preload="none" className="w-full" />
        ) : (
          <p className="text-sm text-muted-foreground">{missing}</p>
        )}
      </div>
    )
  if (url && kind === "video")
    return (
      <video
        key={url}
        src={url}
        poster={poster ?? undefined}
        aria-label={`Preview of ${name}`}
        controls
        muted
        loop
        playsInline
        preload="metadata"
        className={box}
      />
    )
  const still = kind === "image" ? url : poster
  return still ? <img src={still} alt="" className={box} /> : <p className="text-sm text-muted-foreground">{missing}</p>
}

/**
 * The small picture at the front of a row: the image, a film's first frame, or
 * a sound's wave. Always the same box, ready or not, so a file still converting
 * never changes the row's height.
 */
export function MediaThumb({ kind, url, seed }: { kind: string | null; url: string | null; seed: string }) {
  const box = "h-7 w-11 shrink-0 rounded-md bg-muted object-cover"
  if (kind === "audio")
    return (
      <span className="h-7 w-11 shrink-0 overflow-hidden rounded-md">
        <SoundWave seed={seed} />
      </span>
    )
  if (url && kind === "image") return <img src={url} alt="" className={box} />
  if (url && kind === "video") return <video src={url} muted playsInline preload="metadata" className={box} />
  return <span className={box} />
}
