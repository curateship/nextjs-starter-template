import {
  CalendarIcon,
  CircleAlertIcon,
  ExternalLinkIcon,
  FileIcon,
  FileQuestionIcon,
  FolderIcon,
  HardDriveIcon,
  ImageIcon,
  MailIcon,
  SquareMousePointerIcon,
  TextIcon,
  Trash2Icon,
  UserIcon,
  VideoIcon,
} from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { OrphanPreview } from "@/components/media/media-orphan-rows"
import { ActionQuestion } from "@/components/shared/action-question"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter } from "@/components/shared/record-footer"
import { getAdminMediaErrorMessage, type AdminMediaItem, type MediaOrphan } from "@/lib/api/media/admin-media"
import { getMediaErrorMessage, updateMedia } from "@/lib/api/media/media"
import { formatFileSize } from "@/lib/format/format-bytes"
import { plural } from "@/lib/format/plural"
import { problemLabel } from "@/lib/media/media-orphans"
import { showErrorToast } from "@/lib/toast/error-toast"

/** What Delete asks, the same from the list and from the open file's footer. */
export function deleteFilesQuestion(count: number) {
  return {
    title: `Delete ${count} ${plural(count, "file", "files")}?`,
    description:
      "Unused files are erased from storage and removed from their owner's library. A logo already used in email is kept so old inbox copies do not break.",
    confirmLabel: `Delete ${plural(count, "file", "files")}`,
  }
}

function deleteOrphansQuestion(count: number) {
  return {
    title: `Delete ${count} ${plural(count, "orphan", "orphans")}?`,
    description:
      "Files with no record in the database are erased from storage, and records whose file is missing are removed from the database. This cannot be undone.",
    confirmLabel: `Delete ${plural(count, "orphan", "orphans")}`,
  }
}

/**
 * The Media library's right panel: the file open (Tyler, 8 Nov 2026: a file
 * opens "on the right, like a person in Users"; the file window went). In
 * the CRM's one record frame, as the person is:
 *
 * - **Header:** the file's kind, its name and its owner.
 * - **Body:** the picture or video, then Details. Alt text, or Description for
 *   a video, is changed there on your own files only, since it is saved
 *   through the owner's own endpoint.
 * - **Footer:** Open in a new tab and Delete file. A logo already sent in
 *   email cannot be deleted, and says why.
 */
export function MediaFilePanel({
  item,
  reading,
  editable,
  onDelete,
  onSaved,
}: {
  item: AdminMediaItem | null
  /** A file opened by a link is being read on its own. */
  reading: boolean
  editable: boolean
  /** Deletes it, once its question has been answered. */
  onDelete: (item: AdminMediaItem) => Promise<void>
  onSaved: () => Promise<void>
}) {
  if (!item) {
    return reading ? (
      // Nothing while it is read, never a loading circle.
      <EmptyRecord hideLabel="Hide the file" title="File" icon={null} line="" loading />
    ) : (
      <EmptyRecord
        hideLabel="Hide the file"
        title="File"
        icon={<SquareMousePointerIcon aria-hidden />}
        line="Click a file to see it here."
      />
    )
  }
  const textLabel = item.file_type === "video" ? "Description" : "Alt text"
  return (
    <RecordFrame
      hideLabel="Hide the file"
      avatar={item.file_type === "video" ? <VideoIcon /> : <ImageIcon />}
      title={item.original_name}
      line={item.owner_name}
      body={
        <>
          {item.file_type === "video" ? (
            // Opened on purpose, so it plays with sound and seeks over range
            // requests rather than downloading in full.
            <video
              src={item.url}
              className="max-h-80 w-full rounded-lg bg-muted object-contain"
              controls
              playsInline
              preload="metadata"
            />
          ) : (
            <img
              src={item.url}
              alt={item.alt_text ?? item.original_name}
              className="max-h-80 w-full rounded-lg bg-muted object-contain"
            />
          )}
          <RecordDetails storageId="admin-media-file">
            <PropertyRows>
              {editable ? (
                <PropertyTextRow
                  icon={<TextIcon />}
                  label={textLabel}
                  value={item.alt_text ?? ""}
                  placeholder="Optional"
                  onCommit={(text) =>
                    void updateMedia(item.id, text)
                      .then(onSaved)
                      .catch((error) => showErrorToast(getMediaErrorMessage(error)))
                  }
                />
              ) : (
                <PropertyFact
                  icon={<TextIcon />}
                  label={textLabel}
                  value={item.alt_text || "None"}
                  tone={item.alt_text ? "plain" : "empty"}
                  tip={`Only the person who uploaded a file can change its ${textLabel.toLowerCase()}.`}
                />
              )}
              <PropertyFact icon={<UserIcon />} label="Owner" value={item.owner_name} />
              <PropertyFact icon={<MailIcon />} label="Email" value={item.owner_email} />
              <PropertyFact icon={<FileIcon />} label="Type" value={item.mime_type} />
              <PropertyFact icon={<HardDriveIcon />} label="Size" value={formatFileSize(item.file_size)} />
              <PropertyFact icon={<CalendarIcon />} label="Added" value={<PropertyDate value={item.created_at} />} />
              <PropertyFact icon={<FolderIcon />} label="Stored at" value={item.storage_path} />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={
        <RecordFooter
          kind="media-file"
          defaults={["open", "delete"]}
          label="More for this file"
          actions={[
            {
              tick: "open",
              label: "Open in a new tab",
              short: "Open",
              icon: ExternalLinkIcon,
              // A real link, so it can be opened in the background or copied.
              href: item.url,
            },
            {
              tick: "delete",
              label: "Delete file",
              short: "Delete",
              icon: Trash2Icon,
              destructive: true,
              refusal: item.email_protected_at
                ? "This logo appears in email already sent, so it must stay. Removing it would break those inbox copies."
                : null,
              view: (dropdown) => (
                <ActionQuestion
                  {...dropdown}
                  {...deleteFilesQuestion(1)}
                  describeError={getAdminMediaErrorMessage}
                  work={() => onDelete(item)}
                />
              ),
            },
          ]}
        />
      }
    />
  )
}

/**
 * An orphan on the right: a file in storage that nothing points at, or a
 * record whose file has gone. There is nothing to change on one, so its
 * footer holds Delete alone.
 */
export function OrphanPanel({
  orphan,
  scanning,
  onDelete,
}: {
  orphan: MediaOrphan | null
  scanning: boolean
  /** Deletes it, once its question has been answered. */
  onDelete: (orphan: MediaOrphan) => Promise<void>
}) {
  if (!orphan) {
    return scanning ? (
      <EmptyRecord hideLabel="Hide the orphan" title="Orphan" icon={null} line="" loading />
    ) : (
      <EmptyRecord
        hideLabel="Hide the orphan"
        title="Orphan"
        icon={<FileQuestionIcon aria-hidden />}
        line="Nothing orphaned to show."
      />
    )
  }
  return (
    <RecordFrame
      hideLabel="Hide the orphan"
      avatar={<FileQuestionIcon />}
      title={orphan.name}
      line={problemLabel(orphan.kind)}
      body={
        <>
          <OrphanPreview row={orphan} className="h-56 w-full rounded-lg border bg-muted" />
          <RecordDetails storageId="admin-media-orphan">
            <PropertyRows>
              <PropertyFact
                icon={<CircleAlertIcon />}
                label="Problem"
                value={problemLabel(orphan.kind)}
                tip={
                  orphan.kind === "unlinked_object"
                    ? "This file sits in storage but nothing in the database points at it, so it is costing money for nothing."
                    : "The database still lists this file, but it is no longer in storage."
                }
              />
              <PropertyFact icon={<HardDriveIcon />} label="Size" value={formatFileSize(orphan.bytes)} />
              <PropertyFact icon={<UserIcon />} label="Uploaded by" value={orphan.ownerName ?? "Unknown"} />
              <PropertyFact
                icon={<CalendarIcon />}
                label="Uploaded"
                value={orphan.createdAt ? <PropertyDate value={orphan.createdAt} /> : "Not known"}
              />
              <PropertyFact icon={<FolderIcon />} label="Stored at" value={orphan.storagePath} />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={
        <RecordFooter
          kind="media-orphan"
          defaults={["delete"]}
          label="More for this orphan"
          actions={[
            {
              tick: "delete",
              label: "Delete orphan",
              short: "Delete",
              icon: Trash2Icon,
              destructive: true,
              view: (dropdown) => (
                <ActionQuestion
                  {...dropdown}
                  {...deleteOrphansQuestion(1)}
                  describeError={getAdminMediaErrorMessage}
                  work={() => onDelete(orphan)}
                />
              ),
            },
          ]}
        />
      }
    />
  )
}
