import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { SecretKeyField } from "@/components/settings/secret-key-field"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { SettingFooterButtons } from "@/components/shared/notes/setting-view"
import { Button } from "@/components/ui/button"
import { saveGeocodingKey, saveMapDisplayKey } from "@/lib/api/directory/geocoding-settings"
import { loadMapKey, removeGoogleKey, testTownKey } from "@/lib/api/directory/site-settings"
import { testMapKey } from "@/lib/directory/test-map-key"

const KEYS = {
  map: {
    label: "Key for the map",
    hint: "Enable the Maps JavaScript API in Google Cloud, then restrict this key to this site's web address. It is encrypted here and only its last four characters are shown again.",
    placeholder: "Paste your Maps JavaScript key",
    save: saveMapDisplayKey,
    removed: "Every map on the site goes, on the Directory page, on events, posts, properties and people, until a new key is saved.",
    test: async () => {
      const key = await loadMapKey()
      return key ? testMapKey(key) : { works: false as const, reason: "No key is saved yet." }
    },
  },
  town: {
    label: "Key for search by town",
    hint: "Enable Google's Geocoding API and billing in Google Cloud first. It is encrypted here and only its last four characters are shown again.",
    placeholder: "Paste your Geocoding key",
    save: saveGeocodingKey,
    removed: "Visitors can't search by town or postal code, and a new address gets no pin on the map, until a new key is saved.",
    test: testTownKey,
  },
}

/** One of the site's two Google keys: paste it, test it, take it out (Tyler's polish picks, 1 Jan 2027). A pasted key saves as its box is left. */
export function GoogleKey({ which }: { which: keyof typeof KEYS }) {
  const words = KEYS[which]
  const { data, change } = useSiteSettings()
  const [typed, setTyped] = React.useState("")
  const [testing, setTesting] = React.useState(false)
  const [verdict, setVerdict] = React.useState<{ works: boolean; words: string } | null>(null)
  const [asking, setAsking] = React.useState(false)
  // A test started while a pasted key is still on its way waits for it.
  const saving = React.useRef<Promise<unknown>>(Promise.resolve())
  if (!data) return null
  const masked = data.keys[which]
  const own = which === "map" ? Boolean(masked) : data.keys.townOwn

  const commit = () => {
    const key = typed.trim()
    if (!key) return
    setTyped("")
    setVerdict(null)
    const shown = `••••${key.slice(-4)}`
    const part = which === "map" ? { keys: { map: shown }, directory: { hasMapKey: true } } : { keys: { town: shown, townOwn: true } }
    saving.current = change(part, () => words.save(key)).then((saved) => {
      if (!saved) setTyped(key)
    })
  }
  const test = async () => {
    setTesting(true)
    setVerdict(null)
    await saving.current
    try {
      const answer = await words.test()
      setVerdict({ works: answer.works, words: answer.works ? "It works. Google accepted the key." : answer.reason })
    } catch {
      setVerdict({ works: false, words: "The test could not be run. Try again." })
    } finally {
      setTesting(false)
    }
  }
  const remove = () => {
    setAsking(false)
    setVerdict(null)
    void change(
      which === "map" ? { keys: { map: null }, directory: { hasMapKey: false } } : { keys: { town: null, townOwn: false } },
      () => removeGoogleKey(which)
    )
  }

  return (
    <SecretKeyField
      id={`google-key-${which}`}
      label={words.label}
      hint={words.hint}
      secret={masked ? { configured: true, unreadable: false, maskedKey: masked, source: own ? "settings" : "env" } : undefined}
      saved={own}
      placeholder={words.placeholder}
      value={typed}
      onChange={setTyped}
      onCommit={commit}
    >
      {masked || typed ? (
        <SettingFooterButtons>
          <Button type="button" variant="outline" aria-disabled={testing} onClick={() => (testing ? undefined : void test())}>
            {testing ? <Loader2Icon className="size-4 animate-spin" /> : null}
            Test this key
          </Button>
          {own ? (
            <Button type="button" variant="outline" onClick={() => setAsking(true)}>
              Remove
            </Button>
          ) : null}
        </SettingFooterButtons>
      ) : null}
      {verdict ? (
        <p role="status" className={verdict.works ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>
          {verdict.words}
        </p>
      ) : null}
      <QuestionDropdown
        open={asking}
        onOpenChange={setAsking}
        title={`Remove the ${words.label.toLowerCase()}?`}
        description={which === "town" && data.keys.townServer ? "The search keeps working, with the key set on the server." : words.removed}
        confirmLabel="Remove"
        onConfirm={remove}
      />
    </SecretKeyField>
  )
}
