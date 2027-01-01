import * as React from "react"
import { Link } from "@tanstack/react-router"
import { Loader2Icon } from "lucide-react"

import { EmptyLine } from "@/components/pomodoro/empty-line"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { InlineError } from "@/components/ui/inline-error"
import { LoadingRow } from "@/components/ui/loading-row"
import { applyRoomSnapshot } from "@/lib/pomodoro/room-clock-store"
import { OpenRoomCard } from "@/components/pomodoro/room-card"
import { previewOf, useSwitchRoomConfirm } from "@/components/pomodoro/switch-room-confirm"
import { joinRoom, listRooms, listRoomsForGuest } from "@/lib/api/pomodoro/rooms"
import { useProductAuth } from "@/lib/pomodoro/auth-state"
import { STARTING_SOON_SHOWN, isStartingSoon } from "@/lib/pomodoro/room-countdown"
import { usePageVisible } from "@/lib/pomodoro/use-page-visible"
import { joinRefusalMessage } from "@/lib/pomodoro/room-join"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

export type OpenRoomRow = Awaited<ReturnType<typeof listRooms>>[number]

/** Laid over a whole card, so a press anywhere on it is the card's action. */
const cardCover =
  "absolute inset-0 z-[2] rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
export type JoinProblem = { slug: string; message: string } | null

/** Cards Open to join shows at first, and how many more each Load more adds. */
const OPEN_PAGE = 6

/**
 * "Starting soon" and "Open to join": a card per room that is waiting or on a
 * break. Drawn the same on `/rooms` and on the front page, which each bring
 * their own list and their own join.
 *
 * Tyler, 9 Oct 2026: "Show the 'Starting in ***' first and then 'Open to
 * join' follows it", and "Show 6 with a load more". The three soonest rooms
 * counting down a minute or more go under Starting soon; a 5-second
 * countdown is over before anybody could see it, so it stays where it was.
 */
export function OpenRoomsSection({
  sectionRef,
  rooms,
  joiningSlug,
  joinProblem,
  onJoin,
  className,
  loginRedirect,
  loadFailed = false,
  onRetry,
}: {
  /**
   * Set for a logged-out visitor: every card is a link to the login page,
   * which brings them back here. Tyler, 9 Oct 2026: "Logged out users should
   * be able to see the open to join or starting soon rows but clicking on the
   * card will take them to the login page".
   */
  loginRedirect?: string
  /** Browse open rooms on `/rooms` scrolls here. */
  sectionRef?: React.Ref<HTMLElement>
  /**
   * Null until the first read answers. Until then the group shows a loading
   * row, or the failure with Try again, never "No rooms here yet.", which
   * would claim there are none before anybody asked.
   */
  rooms: readonly OpenRoomRow[] | null
  /** The first read failed. Ignored once a list has loaded. */
  loadFailed?: boolean
  onRetry?: () => void
  /** The room a join is in flight for; every Join waits while one is. */
  joiningSlug: string
  /** Why the last join was refused, drawn on that room's own card. */
  joinProblem: JoinProblem
  /** The whole card joins: the row is passed so a confirmation can show the room. */
  onJoin: (row: OpenRoomRow) => void
  className?: string
}) {
  const [shown, setShown] = React.useState(OPEN_PAGE)
  // The clock is read after the first paint, never during render, so the
  // server and the browser draw the same; nothing is drawn until then, so no
  // card jumps between the groups. It is read again the moment the soonest
  // countdown ends, so a finished one leaves Starting soon on time.
  const [now, setNow] = React.useState<number | null>(null)
  React.useEffect(() => {
    if (!rooms) return
    const ends =
      now === null
        ? []
        : rooms.flatMap(({ room }) =>
            isStartingSoon(room, now) && room.startingAt ? [new Date(room.startingAt).getTime()] : []
          )
    const wait = now === null ? 0 : ends.length ? Math.max(0, Math.min(...ends) - Date.now()) + 100 : null
    if (wait === null) return
    const timer = window.setTimeout(() => setNow(Date.now()), wait)
    return () => window.clearTimeout(timer)
  }, [rooms, now])
  // The three soonest only. Tyler, 9 Oct 2026: "Only 3 starting in.. shows".
  // Any other room counting down stays under Open to join, its card saying
  // "starting in".
  if (!rooms)
    return (
      <section
        ref={sectionRef}
        aria-label="Rooms to join"
        className={`flex scroll-mt-6 flex-col gap-5 ${className ?? ""}`}
      >
        <h3 className="text-3xl font-bold tracking-tight">Open to join</h3>
        {loadFailed ? (
          <ErrorRow message="Rooms could not be loaded." onRetry={onRetry} />
        ) : (
          <LoadingRow label="Loading rooms…" />
        )}
      </section>
    )
  const soon = rooms
    .filter(({ room }) => now !== null && isStartingSoon(room, now))
    .sort((a, b) => new Date(a.room.startingAt ?? 0).getTime() - new Date(b.room.startingAt ?? 0).getTime())
    .slice(0, STARTING_SOON_SHOWN)
  const open = rooms.filter((row) => !soon.includes(row))
  const card = (row: OpenRoomRow) => (
    <OpenRoomCard
      key={row.room.id}
      roomId={row.room.id}
      background={row.room.background}
      sound={row.room.sound}
      name={row.room.name}
      hostName={row.hostName}
      hostAvatarUrl={row.hostAvatarUrl}
      people={row.people}
      phase={row.room.phase}
      phaseEndsAt={row.room.phaseEndsAt}
      startingAt={row.room.startingAt}
      memberCount={row.memberCount}
      nextFocusMinutes={row.room.focusMinutes}
      featured={row.featured}
      // A press anywhere on the card joins (Tyler, 11 Oct 2026: "Link the
      // whole card to the room instead of just the join button"), or for a
      // logged-out visitor goes to the login page. The Join pill is then only
      // drawn, so the card holds one control, not two.
      cardLink={
        loginRedirect ? (
          <Link
            to="/login"
            search={{ redirect: loginRedirect }}
            aria-label={`Log in to join ${row.room.name}`}
            className={cardCover}
          />
        ) : (
          <button
            type="button"
            aria-label={`Join ${row.room.name}`}
            disabled={joiningSlug !== ""}
            onClick={() => onJoin(row)}
            className={`${cardCover} cursor-pointer disabled:cursor-wait`}
          />
        )
      }
      // Drawn with the same Button and classes as before the whole card
      // pressed, so it looks exactly as it did; the card's cover is the
      // control, so this one is only drawn.
      joinButton={
        <Button
          asChild
          // Black with white text in every theme, Tyler, 11 Oct 2026: "it
          // supposed to be black with white text". It used the page's ink,
          // which is light in dark mode. It dims while the pointer is
          // anywhere on the card.
          className="pointer-events-none h-11 rounded-full bg-black px-6 text-base text-white group-hover/room-card:bg-black/80"
        >
          <span aria-hidden="true">
            {joiningSlug === row.room.slug ? (
              <>
                <Loader2Icon className="animate-spin" aria-hidden="true" />
                Joining…
              </>
            ) : (
              "Join"
            )}
          </span>
        </Button>
      }
      problem={
        joinProblem?.slug === row.room.slug ? (
          <InlineError className="text-xs">{joinProblem.message}</InlineError>
        ) : null
      }
    />
  )

  return (
    <section
      ref={sectionRef}
      aria-label="Rooms to join"
      className={`flex scroll-mt-6 flex-col gap-10 ${className ?? ""}`}
    >
      {now === null ? null : soon.length ? (
        <div className="flex flex-col gap-5">
          <h3 className="text-3xl font-bold tracking-tight">Starting soon</h3>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{soon.map(card)}</div>
        </div>
      ) : null}
      {/* Every room under Starting soon leaves nothing to say here. */}
      {now === null || (!open.length && soon.length) ? null : (
        <div className="flex flex-col gap-5">
          <h3 className="text-3xl font-bold tracking-tight">Open to join</h3>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {open.slice(0, shown).map(card)}
            {!rooms.length ? <EmptyLine>No rooms here yet.</EmptyLine> : null}
          </div>
          {open.length > shown ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                className="rounded-full px-6"
                onClick={() => setShown((count) => count + OPEN_PAGE)}
              >
                Show more
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}

/**
 * Open to join under the Tasks card on the front page. Tyler, 7 Oct 2026: "add
 * the open to join on the index under the task. If user is not logged in, that
 * should link to the login page."
 *
 * The front page is your personal room, so a join here simply moves you into
 * the room: the room store learns the room, and the front page draws it.
 *
 * A logged-out visitor sees the same rooms (Tyler, 9 Oct 2026), and every
 * card leads to the login page and back here. Their list comes from
 * `listRoomsForGuest`, which never carries an account name.
 */
export function HomeOpenRooms({ className }: { className?: string }) {
  const { known, authenticated } = useProductAuth()
  const [rooms, setRooms] = React.useState<OpenRoomRow[] | null>(null)
  const [failed, setFailed] = React.useState(false)
  // Bumped by Try again, which reads at once rather than waiting a minute.
  const [attempt, setAttempt] = React.useState(0)
  const [joiningSlug, setJoiningSlug] = React.useState("")
  const [joinProblem, setJoinProblem] = React.useState<JoinProblem>(null)
  const joiningRef = React.useRef("")
  const pageVisible = usePageVisible()
  const switchRoom = useSwitchRoomConfirm()

  // Read on arrival and every minute while the tab is on screen, quietly: a
  // failed read keeps the cards already showing, and only a failure before
  // any list arrived is drawn. A logged-out visitor gets the guest list, with
  // no account names in it.
  React.useEffect(() => {
    if (!known || !pageVisible) return
    const read = () =>
      void (authenticated ? listRooms() : listRoomsForGuest()).then(
        (rows) => {
          setFailed(false)
          setRooms(rows.filter(({ room }) => room.phase !== "focus"))
        },
        () => setFailed(true)
      )
    read()
    const interval = window.setInterval(read, 60_000)
    return () => window.clearInterval(interval)
  }, [known, authenticated, pageVisible, attempt])

  const join = async (slug: string) => {
    if (joiningRef.current) return
    joiningRef.current = slug
    setJoiningSlug(slug)
    setJoinProblem(null)
    dismissErrorToast()
    try {
      applyRoomSnapshot(await joinRoom(slug))
    } catch (cause) {
      const message = joinRefusalMessage(cause)
      setJoinProblem({ slug, message })
      showErrorToast(message)
    } finally {
      joiningRef.current = ""
      setJoiningSlug("")
    }
  }

  if (!known) return null
  return (
    <>
    <OpenRoomsSection
      className={className}
      rooms={rooms}
      loadFailed={failed}
      onRetry={() => {
        dismissErrorToast()
        setFailed(false)
        setAttempt((count) => count + 1)
      }}
      joiningSlug={joiningSlug}
      joinProblem={joinProblem}
      onJoin={(row) => switchRoom.confirmJoin(previewOf(row), () => void join(row.room.slug))}
      loginRedirect={authenticated ? undefined : "/"}
    />
    {switchRoom.dialog}
    </>
  )
}
