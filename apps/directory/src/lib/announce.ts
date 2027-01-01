type Listener = (words: string) => void

const listeners = new Set<Listener>()

/** Says something to a screen reader, and shows nothing (Tyler's polish pick, 1 Jan 2027). `Announcer` is what it is said in. */
export function announce(words: string) {
  listeners.forEach((listen) => listen(words))
}

export function onAnnounce(listen: Listener) {
  listeners.add(listen)
  return () => void listeners.delete(listen)
}
