import * as React from "react"
import { format } from "date-fns"
import {
  ArchiveIcon,
  BellIcon,
  CalendarIcon,
  CalendarOffIcon,
  CircleDotIcon,
  GlobeIcon,
  MegaphoneIcon,
  PanelTopIcon,
  SaveIcon,
  ShapesIcon,
  Trash2Icon,
} from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyDayRow, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  announcementStatus,
  announcementStatusLabels,
  windowText,
  announcementStatusDot,
} from "@/lib/admin-dashboard/announcement-status"
import {
  ANNOUNCEMENT_LEVELS,
  announcementLevelLabels,
  DEFAULT_ANNOUNCEMENT_LEVEL,
  type AnnouncementLevel,
} from "@/lib/announcement"
import {
  createAdminAnnouncement,
  deleteAdminAnnouncements,
  getAnnouncementErrorMessage,
  retireAdminAnnouncements,
  updateAdminAnnouncement,
  type Announcement,
} from "@/lib/api/content/announcements"
import { quoteOneLine } from "@/lib/format/quote-text"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

export const BANNER_TIP = "Across the top of the app. Each person can close it."
export const TRAY_TIP = "In the notification tray, which keeps the message readable after the banner is closed."
export const VISITORS_TIP =
  "Also shows the banner to people who are not signed in. They have no notification tray."

/** The ISO timestamp back as the whole day it belongs to, for the date picker. */
export function toDateField(value: string | null) {
  return value ? value.slice(0, 10) : ""
}

/**
 * The Announcements section's right panel: the announcement open, written
 * and changed in place (Tyler, 9 Nov 2026: "Move the announcement from the
 * top left settings into its own dashboard"; every editor in a merged
 * dashboard opens in the right panel). It replaced the announcement window,
 * in the CRM's one record frame:
 *
 * - **Header:** the title and when it runs. **On top:** its status.
 * - **Body:** Details (its kind, where it shows and when), then what you want
 *   to say.
 * - **Footer:** Save changes, or Create announcement for a new one, always
 *   there, and the ⋮ with Retire now and Delete, each asking first. Nothing
 *   goes live until Save is clicked, so a half-written banner never shows.
 *
 * What people see is the banner across the top of the shell
 * (`components/shell/announcement-banner`) and the notice in their tray.
 * Mounted fresh per announcement by its key, so the draft starts from the
 * right one. `onDirtyChange` tells the list there are unsaved changes, so
 * opening another row asks first.
 */
export function AnnouncementPanel({
  announcement,
  isNew,
  openId,
  onDirtyChange,
  onSaved,
  onRetired,
  onRemoved,
}: {
  /** The one open; null for a new one, or when the open id has gone. */
  announcement: Announcement | null
  /** A blank one being written, from New announcement. */
  isNew: boolean
  openId: string | undefined
  onDirtyChange: (dirty: boolean) => void
  /** After a create or a save, with what the server now holds. */
  onSaved: (announcement: Announcement) => void
  /** After a retire: the list reads the announcements again for its new end. */
  onRetired: () => void
  /** After a delete. */
  onRemoved: (announcementId: string) => void
}) {
  if (!announcement && !isNew) {
    return (
      <EmptyRecord
        hideLabel="Hide the announcement"
        title="Announcement"
        icon={<MegaphoneIcon aria-hidden />}
        line={openId ? "That announcement is not there any more." : "Click an announcement to change it here."}
      />
    )
  }
  return (
    <AnnouncementForm
      announcement={announcement}
      onDirtyChange={onDirtyChange}
      onSaved={onSaved}
      onRetired={onRetired}
      onRemoved={onRemoved}
    />
  )
}

function AnnouncementForm({
  announcement,
  onDirtyChange,
  onSaved,
  onRetired,
  onRemoved,
}: {
  announcement: Announcement | null
  onDirtyChange: (dirty: boolean) => void
  onSaved: (announcement: Announcement) => void
  onRetired: () => void
  onRemoved: (announcementId: string) => void
}) {
  // When the panel opened, so whether it is still showing is read once.
  const [openedAt] = React.useState(() => Date.now())
  const [title, setTitle] = React.useState(announcement?.title ?? "")
  const [body, setBody] = React.useState(announcement?.body ?? "")
  const [level, setLevel] = React.useState<AnnouncementLevel>(announcement?.level ?? DEFAULT_ANNOUNCEMENT_LEVEL)
  const [showBanner, setShowBanner] = React.useState(announcement?.showBanner ?? true)
  const [notify, setNotify] = React.useState(announcement?.notify ?? false)
  const [showToVisitors, setShowToVisitors] = React.useState(
    announcement?.showBanner === true && announcement.audience === "everyone"
  )
  const [startsOn, setStartsOn] = React.useState(toDateField(announcement?.startsAt ?? null))
  const [endsOn, setEndsOn] = React.useState(toDateField(announcement?.endsAt ?? null))
  const [saving, setSaving] = React.useState(false)
  // Flagged per field and only when Save is pressed, so a new one is not
  // marked wrong before anything has been typed in it.
  const [titleInvalid, setTitleInvalid] = React.useState(false)
  const [bodyInvalid, setBodyInvalid] = React.useState(false)

  // What the panel opened holding. Anything different is work that opening
  // another row would throw away, so the list asks first.
  const dirty =
    title !== (announcement?.title ?? "") ||
    body !== (announcement?.body ?? "") ||
    level !== (announcement?.level ?? DEFAULT_ANNOUNCEMENT_LEVEL) ||
    showBanner !== (announcement?.showBanner ?? true) ||
    notify !== (announcement?.notify ?? false) ||
    showToVisitors !== (announcement?.audience === "everyone") ||
    startsOn !== toDateField(announcement?.startsAt ?? null) ||
    endsOn !== toDateField(announcement?.endsAt ?? null)
  React.useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])
  React.useEffect(() => () => onDirtyChange(false), [onDirtyChange])

  const save = async () => {
    dismissErrorToast()
    // The server rejects all of these too; caught here, the message is
    // instant and the text typed stays put.
    const titleMissing = !title.trim()
    const bodyMissing = !body.trim()
    setTitleInvalid(titleMissing)
    setBodyInvalid(bodyMissing)
    const failedCode = titleMissing
      ? "ANNOUNCEMENT_TITLE_REQUIRED"
      : bodyMissing
        ? "ANNOUNCEMENT_BODY_REQUIRED"
        : !showBanner && !notify
          ? "ANNOUNCEMENT_CHANNEL_REQUIRED"
          : startsOn && endsOn && endsOn < startsOn
            ? "ANNOUNCEMENT_WINDOW_INVALID"
            : null
    if (failedCode) {
      showErrorToast(getAnnouncementErrorMessage(new Error(failedCode)))
      return
    }
    const input = {
      title,
      body,
      level,
      audience: showBanner && showToVisitors ? ("everyone" as const) : ("app" as const),
      showBanner,
      notify,
      startsOn,
      endsOn,
    }
    setSaving(true)
    try {
      const saved = announcement
        ? await updateAdminAnnouncement(announcement.id, input)
        : await createAdminAnnouncement(input)
      onDirtyChange(false)
      onSaved(saved)
    } catch (saveError) {
      showErrorToast(getAnnouncementErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  const status = announcement ? announcementStatus(announcement, openedAt) : null
  const actions: RecordAction[] = [
    {
      tick: "save",
      label: announcement ? "Save changes" : "Create announcement",
      short: announcement ? "Save" : "Create",
      icon: SaveIcon,
      primary: true,
      pinned: true,
      busy: saving,
      act: () => void save(),
    },
  ]
  if (announcement && status !== "ended") {
    actions.push({
      tick: "retire",
      label: "Retire now",
      short: "Retire",
      icon: ArchiveIcon,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          {...retireAnnouncementQuestion(announcement)}
          describeError={getAnnouncementErrorMessage}
          work={async () => {
            await retireAdminAnnouncements([announcement.id])
            onRetired()
          }}
        />
      ),
    })
  }
  if (announcement) {
    actions.push({
      tick: "delete",
      label: "Delete announcement",
      short: "Delete",
      icon: Trash2Icon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          {...deleteAnnouncementQuestion(announcement)}
          describeError={getAnnouncementErrorMessage}
          work={async () => {
            await deleteAdminAnnouncements([announcement.id])
            onDirtyChange(false)
            onRemoved(announcement.id)
          }}
        />
      ),
    })
  }

  return (
    <RecordFrame
      hideLabel="Hide the announcement"
      avatar={<MegaphoneIcon aria-hidden />}
      title={announcement ? announcement.title : "New announcement"}
      line={announcement ? windowText(announcement) : "Not saved yet"}
      status={status ? { label: announcementStatusLabels[status], dot: announcementStatusDot[status] } : undefined}
      body={
        // Enter in the title saves, as in any form.
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault()
            void save()
          }}
        >
          <RecordDetails storageId="admin-announcement-details">
            <PropertyRows>
              <PropertyFact
                icon={<CircleDotIcon />}
                label="Status"
                value={dirty ? "Unsaved changes" : status ? announcementStatusLabels[status] : "Not saved yet"}
                tone={dirty ? "missing" : "plain"}
              />
              <PropertyMenuRow
                icon={<ShapesIcon />}
                label="Kind"
                value={announcementLevelLabels[level]}
                tip="Only changes how loud the banner looks. News is blue, a heads-up is amber, a problem is red."
                options={ANNOUNCEMENT_LEVELS.map((value) => ({ value, label: announcementLevelLabels[value] }))}
                selected={level}
                onPick={(value) => setLevel(value as AnnouncementLevel)}
              />
              <OnOffRow
                icon={<PanelTopIcon />}
                label="Banner"
                tip={BANNER_TIP}
                on={showBanner}
                onChange={(on) => {
                  setShowBanner(on)
                  if (!on) setShowToVisitors(false)
                }}
              />
              <OnOffRow
                icon={<BellIcon />}
                label="Tray notice"
                tip={TRAY_TIP}
                on={notify}
                onChange={setNotify}
              />
              {/* Visitors have no tray, so without a banner there is nothing to show them. */}
              {showBanner ? (
                <OnOffRow
                  icon={<GlobeIcon />}
                  label="Visitors"
                  tip={VISITORS_TIP}
                  on={showToVisitors}
                  onChange={setShowToVisitors}
                />
              ) : null}
              <PropertyDayRow
                icon={<CalendarIcon />}
                label="Starts on"
                value={startsOn ? <PropertyDate value={dayOf(startsOn)} /> : "Right away"}
                tone={startsOn ? "plain" : "empty"}
                day={startsOn ? dayOf(startsOn) : null}
                onPick={(day) => setStartsOn(day ? format(day, "yyyy-MM-dd") : "")}
                clearLabel="Start right away"
              />
              <PropertyDayRow
                icon={<CalendarOffIcon />}
                label="Ends on"
                value={endsOn ? <PropertyDate value={dayOf(endsOn)} /> : "Until retired"}
                tone={endsOn ? "plain" : "empty"}
                day={endsOn ? dayOf(endsOn) : null}
                onPick={(day) => setEndsOn(day ? format(day, "yyyy-MM-dd") : "")}
                clearLabel="Keep it up until retired"
              />
            </PropertyRows>
          </RecordDetails>

          <PanelCard
            icon={<MegaphoneIcon />}
            storageId="admin-announcement-say"
            title="What you want to say"
            openWhen={!announcement || titleInvalid || bodyInvalid}
          >
            <div className="grid gap-4">
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="announcement-title"
                  hint="One line, the way you would say it out loud, for example: Uploads are slow this morning."
                >
                  Title
                </FieldLabel>
                <Input
                  id="announcement-title"
                  // A new one opens with the cursor in Title so you can just type.
                  autoFocus={!announcement}
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value)
                    if (event.target.value.trim()) setTitleInvalid(false)
                  }}
                  aria-invalid={titleInvalid || undefined}
                />
              </div>
              <div className="grid gap-2">
                <FieldLabel
                  htmlFor="announcement-body"
                  hint="Line breaks are kept, so a couple of short sentences read fine here."
                >
                  Message
                </FieldLabel>
                <Textarea
                  id="announcement-body"
                  rows={3}
                  value={body}
                  onChange={(event) => {
                    setBody(event.target.value)
                    if (event.target.value.trim()) setBodyInvalid(false)
                  }}
                  aria-invalid={bodyInvalid || undefined}
                />
              </div>
            </div>
          </PanelCard>
        </form>
      }
      footer={
        <RecordFooter kind="announcement" defaults={[]} label="More for this announcement" actions={actions} />
      }
    />
  )
}

/** "2026-12-30" as that day here, for the month and the line. */
export const dayOf = (day: string) => new Date(`${day}T00:00:00`)

/** One place it can show, on or off. */
export function OnOffRow({
  on,
  onChange,
  ...look
}: {
  icon: React.ReactNode
  label: string
  tip: string
  on: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <PropertyMenuRow
      {...look}
      value={on ? "On" : "Off"}
      tone={on ? "plain" : "empty"}
      options={[
        { value: "on", label: "On" },
        { value: "off", label: "Off" },
      ]}
      selected={on ? "on" : "off"}
      onPick={(value) => onChange(value === "on")}
    />
  )
}

/** What Retire and Delete ask, the same from a row and from the open announcement's footer. */
export function retireAnnouncementQuestion(announcement: Pick<Announcement, "title"> | null) {
  return {
    title: "Take this announcement down?",
    description: announcement
      ? `${quoteOneLine(announcement.title)} disappears from everyone's banner straight away. Notices already in people's trays stay there, and you can put it back up by giving it a new end date.`
      : "",
    confirmLabel: "Retire",
    // Retiring loses nothing, so only Delete is a red button.
    destructive: false,
  }
}

export function deleteAnnouncementQuestion(announcement: Pick<Announcement, "title"> | null) {
  return {
    title: "Delete this announcement?",
    description: announcement
      ? `${quoteOneLine(announcement.title)} disappears from everyone's banner and from their notification tray. This cannot be undone.`
      : "",
    confirmLabel: "Delete announcement",
  }
}
