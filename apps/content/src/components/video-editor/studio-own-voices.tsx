import * as React from "react"
import { EMPTY_NOTE } from "@/components/video-editor/empty-note"
import { PauseIcon, PlayIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import {
  deleteOwnVoice,
  getVoiceCloneErrorMessage,
  loadClonedVoices,
  type ClonedVoice,
} from "@/lib/api/video/cloned-voices"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { showErrorToast } from "@/lib/toast/error-toast"
import { VoiceCloneDialog } from "@/components/video-editor/voice-clone-dialog"
import { Hint } from "@/components/video-assets/hint"

/**
 * "Your voices", at the top of the Voices panel: the voices made from your
 * own recordings, each with its recording to hear and a delete. The panel
 * header's + menu opens "Make a voice of my own" (`making`). They are picked
 * in the Read a script with AI window, where they are marked (yours).
 */
export function OwnVoices({
  making,
  onMakingChange,
}: {
  making: boolean
  onMakingChange: (open: boolean) => void
}) {
  const [voices, setVoices] = React.useState<ClonedVoice[] | null>(null)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [refresh, setRefresh] = React.useState(0)
  const [deleting, setDeleting] = React.useState<ClonedVoice | null>(null)
  // The window keeps the name while it fades out.
  const named = useLastValue(deleting)
  const [busy, setBusy] = React.useState(false)
  const [playingId, setPlayingId] = React.useState<string | null>(null)

  React.useEffect(() => {
    let active = true
    loadClonedVoices()
      .then((loaded) => {
        if (!active) return
        setVoices(loaded)
        setLoadError(null)
      })
      .catch((error) => {
        if (!active) return
        setLoadError(getVoiceCloneErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [refresh])

  async function confirmDelete() {
    if (!deleting) return
    setBusy(true)
    try {
      await deleteOwnVoice(deleting.id)
      setVoices((current) =>
        (current ?? []).filter((voice) => voice.id !== deleting.id)
      )
      setDeleting(null)
    } catch (error) {
      showErrorToast(getVoiceCloneErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="grid min-w-0 gap-2 border-b p-4" aria-label="Your voices">
      <h3 className="text-xs font-medium text-muted-foreground">Your voices</h3>
      {loadError ? (
        <ErrorRow
          message={loadError}
          onRetry={() => setRefresh((count) => count + 1)}
          className="py-2"
        />
      ) : voices === null ? null : voices?.length ? (
        <ul className="grid gap-2">
          {voices.map((voice) => (
            <OwnVoiceRow
              key={voice.id}
              voice={voice}
              playing={playingId === voice.id}
              onPlayingChange={setPlayingId}
              onDelete={() => setDeleting(voice)}
            />
          ))}
        </ul>
      ) : (
        <p className={EMPTY_NOTE}>
          None yet. Click + at the top to record yourself for 10 to 60
          seconds and read scripts in your own voice.
        </p>
      )}

      <VoiceCloneDialog
        open={making}
        onOpenChange={onMakingChange}
        onCreated={(voice) =>
          setVoices((current) => [voice, ...(current ?? [])])
        }
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title="Delete this voice?"
        description={`This deletes "${named?.name ?? ""}" here and at ElevenLabs, so nobody can read with it again. Voiceovers already read in it keep playing, and the recording it was made from stays in your media library.`}
        confirmLabel="Delete voice"
        loading={busy}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  )
}

function OwnVoiceRow({
  voice,
  playing,
  onPlayingChange,
  onDelete,
}: {
  voice: ClonedVoice
  playing: boolean
  onPlayingChange: (id: string | null) => void
  onDelete: () => void
}) {
  const audioRef = React.useRef<HTMLAudioElement>(null)

  React.useEffect(() => {
    if (!playing) audioRef.current?.pause()
  }, [playing])

  // Closing the panel stops whatever is playing.
  React.useEffect(() => {
    const audio = audioRef.current
    return () => audio?.pause()
  }, [])

  async function togglePreview() {
    const audio = audioRef.current
    if (!audio) return
    if (playing) {
      onPlayingChange(null)
      return
    }
    onPlayingChange(voice.id)
    try {
      await audio.play()
    } catch {
      onPlayingChange(null)
      showErrorToast(
        "The recording could not be played. Its file may have been deleted."
      )
    }
  }

  return (
    <li className="flex items-center gap-2 rounded-lg border p-2">
      {voice.sampleUrl ? (
        <Hint label={playing ? "Pause" : "Play the recording"}>
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="shrink-0 rounded-full"
            aria-label={
              playing
                ? `Pause the recording of ${voice.name}`
                : `Play the recording of ${voice.name}`
            }
            onClick={() => void togglePreview()}
          >
            {playing ? <PauseIcon /> : <PlayIcon />}
          </Button>
        </Hint>
      ) : null}
      <span className="min-w-0 flex-1 truncate text-xs font-medium">
        {voice.name}
      </span>
      <Hint label="Delete">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label={`Delete ${voice.name}`}
          onClick={onDelete}
        >
          <Trash2Icon />
        </Button>
      </Hint>
      {voice.sampleUrl ? (
        <audio
          hidden
          ref={audioRef}
          src={voice.sampleUrl}
          preload="none"
          onEnded={() => onPlayingChange(null)}
        />
      ) : null}
    </li>
  )
}
