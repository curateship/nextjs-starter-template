import * as React from "react"
import { ExternalLinkIcon, LinkIcon } from "lucide-react"

import { DraftCard } from "@/components/content-app/draft-details/draft-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getArchivedErrorMessage, saveArchivedAddresses } from "@/lib/api/video/archived-videos"
import type { ArchivedDetails } from "@/lib/content-app/draft-details"
import { useAutoSave } from "@/lib/hooks/use-auto-save"
import { archiveAddress, ARCHIVE_ADDRESS_MAX, type AddressBox } from "@/lib/video/archived-videos"

/**
 * Where an Archived video lives now (`workspace/docs/archived-videos.md`;
 * Tyler, 19 Dec 2026: "Add a new card for me to input a youtube url where
 * this video was posted and another url for cloud drive where I stored the
 * video"). First in the panel, on Archived videos only. Titled "Addresses":
 * "YouTube and cloud drive" read "YouTube and clou…" in the panel at its
 * narrowest (Polish/18 Part 8). The id is kept, so a folded card stays folded.
 */
export function ArchiveAddressesCard({ videoId, saved }: { videoId: string; saved: ArchivedDetails }) {
  return (
    <DraftCard id="archive-addresses" title="Addresses" icon={<LinkIcon />}>
      <div className="grid gap-4">
        <AddressField
          videoId={videoId}
          box="youtube"
          label="YouTube address"
          placeholder="https://www.youtube.com/watch?v=…"
          open="Open the YouTube video"
          saved={saved.youtubeUrl ?? ""}
        />
        <AddressField
          videoId={videoId}
          box="drive"
          label="Cloud drive address"
          placeholder="https://drive.google.com/…"
          open="Open the cloud drive"
          saved={saved.cloudDriveUrl ?? ""}
        />
      </div>
    </DraftCard>
  )
}

/** One address: saved when typing stops and when the box is left, kept as typed when it can't be, with Open once there is one. */
function AddressField({
  videoId,
  box,
  label,
  placeholder,
  open,
  saved,
}: {
  videoId: string
  box: AddressBox
  label: string
  placeholder: string
  /** What Open opens, read out by screen readers. */
  open: string
  saved: string
}) {
  const id = `archive-${box}-${videoId}`
  const [address, setAddress] = React.useState(saved)
  // An address that is no good is said under the box; a save that failed is said in the red note, and marks the box.
  const [problem, setProblem] = React.useState<string | null>(null)
  const [failed, setFailed] = React.useState(false)
  const { value, change, saveNow } = useAutoSave(saved, {
    save: async (typed) => {
      const checked = archiveAddress(box, typed)
      if ("problem" in checked) {
        setProblem(checked.problem)
        return false
      }
      try {
        const kept = await saveArchivedAddresses(videoId, { [box]: typed })
        setAddress((box === "youtube" ? kept.youtubeUrl : kept.cloudDriveUrl) ?? "")
        return true
      } catch (failure) {
        setFailed(true)
        throw failure
      }
    },
    describeError: getArchivedErrorMessage,
  })
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="url"
        inputMode="url"
        autoComplete="off"
        value={value}
        maxLength={ARCHIVE_ADDRESS_MAX}
        placeholder={placeholder}
        aria-invalid={problem || failed ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onChange={(event) => {
          setProblem(null)
          setFailed(false)
          change(() => event.target.value)
        }}
        onBlur={() => void saveNow()}
        onKeyDown={(event) => {
          if (event.key === "Enter") void saveNow()
        }}
      />
      {problem ? (
        <p id={`${id}-problem`} className="text-sm [overflow-wrap:anywhere] text-destructive">
          {problem}
        </p>
      ) : null}
      {address ? (
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <a href={address} target="_blank" rel="noreferrer" aria-label={open}>
            <ExternalLinkIcon />
            Open
          </a>
        </Button>
      ) : null}
    </div>
  )
}
