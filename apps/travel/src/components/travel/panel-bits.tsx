/**
 * A picture lying faintly behind the top of a panel and fading into it, the
 * way Project's banner does, so the header still reads over it. The open
 * activity's picture uses it in the right panel (task "Misc": "Put the image
 * into the background blended in like how we did for left panel"), and a
 * picked place's. The trip's cover is the shell's `PageCover`.
 */
export function BlendedBanner({ url, onBroken }: { url: string; onBroken?: () => void }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-36 overflow-hidden">
      <img src={url} alt="" className="size-full object-cover opacity-30" onError={onBroken} />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-card/40 to-card" />
    </div>
  )
}
