import * as React from "react"
import { getRouteApi } from "@tanstack/react-router"
import { BookmarkIcon, SmartphoneIcon, UserRoundIcon } from "lucide-react"

import { IphoneShortcutSteps, SaveToNoteButton } from "@/components/note-library/save-to-note"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuBoxRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { ChangesLine } from "@/components/shared/notes/setting-view"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getLibraryErrorMessage } from "@/lib/api/note/library"
import { loadAboutYou, saveAboutYouLine } from "@/lib/api/note/settings"
import type { SaveState } from "@/lib/hooks/use-auto-save"
import { ABOUT_YOU_MAX } from "@/lib/note/library/notes"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const authenticatedRoute = getRouteApi("/_authenticated")

/** How long after the last keystroke the line saves itself. */
const SAVE_AFTER_MS = 700

/**
 * The line as last read or saved, held for the life of the page, so opening
 * the ⋮ again draws at once instead of loading again. An edit goes in before
 * its save is sent, and comes back out if the save is refused.
 */
let held: string | null = null

/**
 * Note's own settings, as rows of the Library dashboard's left ⋮, where every
 * dashboard's own settings are (UI standard, "The left ⋮"). They were
 * Settings → App settings → Library until 1 Jan 2027.
 *
 * - **About you:** the one line every imported note's plan is written for
 *   (Tyler, 19 Oct 2026: "One line for the whole app"). One box drops from the
 *   row and saves itself as it is typed, with no button. The line at the
 *   box's foot says how the change stands, as every setting's box does. It
 *   changes the plans for everybody on the site, so the server lets only an
 *   admin read or save it, as when it was on Settings, and only an admin
 *   sees the row.
 * - **Save to Note:** the button to drag to the bookmarks bar.
 * - **Save from your iPhone:** the steps for the same thing from an iPhone.
 *
 * The last two have a lot in them, so each takes the menu's place under a
 * back arrow. A row's `id` is what `?setting=` names, so it is never renamed.
 */
export function LibrarySettingsRows() {
  const admin = authenticatedRoute.useLoaderData().user.role === "admin"
  return (
    <>
      {admin ? <AboutYouRow /> : null}
      <MenuViewRow
        id="save-to-note"
        icon={<BookmarkIcon />}
        label="Save to Note"
        view={(leave) => (
          // The button is the view's one button, so it is in the grey footer
          // (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot
          // dropdown are in the footer (gray bg)").
          <DropdownView title="Save to Note" onLeave={leave} footer={<SaveToNoteButton />}>
            <p className="text-sm text-muted-foreground">
              Drag the button below to your bookmarks bar once. On a YouTube, Instagram, TikTok, X, LinkedIn, Facebook
              or Reddit page, click it and the link is imported into the library you opened last.
            </p>
          </DropdownView>
        )}
      />
      <MenuViewRow
        id="save-from-iphone"
        icon={<SmartphoneIcon />}
        label="Save from your iPhone"
        view={(leave) => (
          <DropdownView title="Save from your iPhone" onLeave={leave}>
            <p className="text-sm text-muted-foreground">
              An Apple Shortcut puts Save to Note in your iPhone's Share menu. Make it once with these steps.
            </p>
            <IphoneShortcutSteps />
          </DropdownView>
        )}
      />
    </>
  )
}

/** About you: the row says the line, and its box is where the line is typed. */
function AboutYouRow() {
  const [text, setText] = React.useState(() => held ?? "")
  const [ready, setReady] = React.useState(held !== null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  const [invalid, setInvalid] = React.useState(false)
  const [state, setState] = React.useState<SaveState>("saved")
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined)
  const queue = React.useRef<Promise<void>>(Promise.resolve())

  React.useEffect(() => () => clearTimeout(timer.current), [])

  React.useEffect(() => {
    if (held !== null) return
    let cancelled = false
    loadAboutYou()
      .then((loaded) => {
        held = loaded
        if (cancelled) return
        setText(loaded)
        setReady(true)
      })
      .catch((error) => {
        if (!cancelled) setLoadError(getLibraryErrorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  // `value` rides in as an argument: the timer must save exactly what was
  // typed when it was set. Saves go one at a time, so a slow answer never
  // lands after a newer one.
  function save(value: string) {
    queue.current = queue.current.then(async () => {
      const clean = value.replace(/\s+/g, " ").trim()
      if (held === null) return
      if (clean === held) {
        setState((was) => (was === "waiting" ? "saved" : was))
        return
      }
      const before = held
      held = clean
      setState("saving")
      dismissErrorToast()
      try {
        held = await saveAboutYouLine(clean)
        setInvalid(false)
        setState("saved")
      } catch (error) {
        // What was typed stays in the box, marked, so a refused save loses nothing.
        held = before
        setInvalid(true)
        setState("failed")
        showErrorToast(getLibraryErrorMessage(error))
      }
    })
  }

  const line = text.trim()
  return (
    <MenuBoxRow
      id="about-you"
      icon={<UserRoundIcon />}
      label="About you"
      tip="Every imported video's and post's action plan is written for this. It is one line for the whole app."
      value={ready ? line || "None" : ""}
      empty={!line}
    >
      {(close) =>
        loadError ? (
          <ErrorRow
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              setReloads((reload) => reload + 1)
            }}
          />
        ) : !ready ? (
          <LoadingRow label="Reading the line…" />
        ) : (
          <>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor="note-library-about-you"
                hint="Say what you do, so the plans fit it. Leave it empty for plans anybody could follow."
              >
                Write the plans for someone who
              </FieldLabel>
              <Textarea
                id="note-library-about-you"
                rows={1}
                value={text}
                maxLength={ABOUT_YOU_MAX}
                aria-invalid={invalid || undefined}
                placeholder="writes a newsletter about AI and Notion"
                onChange={(event) => {
                  const next = event.target.value
                  setText(next)
                  setState("waiting")
                  clearTimeout(timer.current)
                  timer.current = setTimeout(() => save(next), SAVE_AFTER_MS)
                }}
                onBlur={() => {
                  clearTimeout(timer.current)
                  save(text)
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    clearTimeout(timer.current)
                    save(text)
                    close()
                  }
                }}
              />
            </div>
            {/* How the change stands, at the box's foot, as every setting's box says it. */}
            <ChangesLine state={state} className="border-t pt-3" />
          </>
        )
      }
    </MenuBoxRow>
  )
}
