import type * as React from "react"

import { PropertyMenuRow } from "@/components/shared/property-rows"
import { loadVoices } from "@/lib/api/video/ai-tools"
import { useLoad } from "@/lib/hooks/use-load"

/** The pick's value for "no voice", since a choice's value can't be empty. */
const NONE = "none"

/**
 * The voice an actor speaks in (actors.md), as a line of its Details: the same
 * list the Voice window offers, your own voices included, plus "No voice". `""`
 * is no voice. A saved voice that is no longer on the list (its key was
 * removed) is still named, so it is never changed without a pick.
 */
export function ActorVoiceRow({ icon, value, busy, onChange }: { icon: React.ReactNode; value: string; busy: boolean; onChange: (voiceId: string) => void }) {
  const voices = useLoad(loadVoices, () => "No voices", { remember: "content-ai-voices" })
  const named = voices.data?.find((voice) => voice.id === value)
  const label = (voice: { name: string; yours?: boolean }) => `${voice.name}${voice.yours ? " (yours)" : ""}`
  return (
    <PropertyMenuRow
      icon={icon}
      label="Voice"
      value={!value ? "None" : named ? label(named) : voices.data ? "No longer listed" : voices.error ? "Saved" : "Reading"}
      tone={value ? "plain" : "empty"}
      busy={busy}
      selected={value || NONE}
      options={[{ value: NONE, label: "No voice" }, ...(voices.data ?? []).map((voice) => ({ value: voice.id, label: label(voice) }))]}
      onPick={(next) => onChange(next === NONE ? "" : next)}
      tip={voices.error ? "The voice list needs an ElevenLabs or OpenAI key, in Settings → AI." : undefined}
    />
  )
}
