import * as React from "react"
import { Loader2Icon, RefreshCwIcon } from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { TextLink } from "@/components/content-app/text-link"
import { textLinkClassName } from "@/components/content-app/text-link"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { ApiKeyCard } from "@/components/video-editor/api-key-card"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { Button } from "@/components/ui/button"
import { CardGroup } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { FieldLabel } from "@/components/ui/field-label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getNumbersErrorMessage,
  loadNumberKey,
  loadNumberSettings,
  readNumberBalances,
  removeNumberKey,
  revealNumberKey,
  saveNumberKey,
  saveTextVerifiedUsername,
  testNumberKey,
  type NumberServiceSettings,
} from "@/lib/api/phone-numbers"
import { dollars, LOW_BALANCE_CENTS, NUMBER_KEY_URLS, NUMBER_SERVICE_NAMES, NUMBER_TOP_UP_URLS } from "@/lib/phone-numbers/options"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** The username saves itself this long after the last keystroke, as every Settings tab does. */
const SAVE_DELAY_MS = 1200

/** The last read, kept for the page's life, so coming back to the tab draws at once. */
let held: NumberServiceSettings[] | null = null

function hold(next: NumberServiceSettings[]) {
  held = next
}

/**
 * Settings → Numbers (`workspace/docs/phone-numbers.md`): the TextVerified
 * key and username, which buy United States numbers, the SMSPool key, which
 * buys every other country's, and both balances with a Top up link. Content
 * never holds money: the numbers are paid from each service's own balance
 * (Tyler, 14 Dec 2026: "TextVerified balance"). Every change saves itself.
 */
function NumberSettingsPanel() {
  const [settings, setSettings] = React.useState<NumberServiceSettings[] | null>(held)
  const [username, setUsername] = React.useState(held?.find((one) => one.service === "textverified")?.username ?? "")
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reads, setReads] = React.useState(0)
  const [reading, setReading] = React.useState(false)
  const setSaveStatus = useReportedSaveStatus()
  const { later } = useSaveAfterTyping(SAVE_DELAY_MS)

  React.useEffect(() => {
    let live = true
    loadNumberSettings().then(
      (next) => {
        hold(next)
        if (!live) return
        setSettings(next)
        setUsername(next.find((one) => one.service === "textverified")?.username ?? "")
      },
      (error: unknown) => {
        if (live) setLoadError(getNumbersErrorMessage(error))
      }
    )
    return () => {
      live = false
    }
  }, [reads])

  function typeUsername(next: string) {
    setUsername(next)
    later(() => {
      setSaveStatus("saving")
      saveTextVerifiedUsername(next).then(
        () => {
          dismissErrorToast()
          setSaveStatus("saved")
        },
        (error: unknown) => {
          setSaveStatus("idle")
          showErrorToast(getNumbersErrorMessage(error))
        }
      )
    })
  }

  async function readBalances() {
    setReading(true)
    try {
      const next = await readNumberBalances()
      hold(next)
      setSettings(next)
    } catch (error) {
      showErrorToast(getNumbersErrorMessage(error))
    } finally {
      setReading(false)
    }
  }

  /** A key saved or removed changes what the Balances card can read, so it reads again behind the save. */
  function balancesAgain<Answer>(answer: Answer): Answer {
    void readBalances()
    return answer
  }

  return (
    <CardGroup>
      <ApiKeyCard
        storageId="promo-numbers-textverified-key"
        title="TextVerified"
        description={
          <>
            Buys United States numbers. Copy the key from <TextLink href={NUMBER_KEY_URLS.textverified}>{NUMBER_KEY_URLS.textverified.replace("https://", "")}</TextLink>.
          </>
        }
        company="TextVerified"
        notSet="United States numbers need one."
        removeWarning="Content stops buying and reading United States numbers until a key is pasted again. Numbers already bought keep working on TextVerified."
        load={() => loadNumberKey("textverified")}
        save={(key) => saveNumberKey("textverified", key).then(balancesAgain)}
        remove={() => removeNumberKey("textverified").then(balancesAgain)}
        test={(key) => testNumberKey("textverified", key)}
        reveal={() => revealNumberKey("textverified")}
        errorMessage={getNumbersErrorMessage}
      >
        {/* TextVerified signs in with the key and the account's email together, so the email sits under the key
            in its card, not in a card of its own (Polish/15 Part 22). Stored as the service's username. */}
        <div className="grid gap-2">
          <FieldLabel htmlFor="promo-numbers-tv-username" hint="TextVerified signs in with the email your TextVerified account uses, beside the key.">
            Email
          </FieldLabel>
          <Input
            id="promo-numbers-tv-username"
            type="email"
            autoComplete="off"
            className="sm:max-w-sm"
            placeholder="name@example.com"
            value={username}
            onChange={(event) => typeUsername(event.target.value)}
          />
        </div>
      </ApiKeyCard>

      <ApiKeyCard
        storageId="promo-numbers-smspool-key"
        title="SMSPool"
        description={
          <>
            Buys numbers for every country but the United States. Copy the key from <TextLink href={NUMBER_KEY_URLS.smspool}>{NUMBER_KEY_URLS.smspool.replace("https://", "")}</TextLink>.
          </>
        }
        company="SMSPool"
        notSet="Numbers outside the United States need one."
        removeWarning="Content stops buying and reading numbers outside the United States until a key is pasted again. Numbers already bought keep working on SMSPool."
        load={() => loadNumberKey("smspool")}
        save={(key) => saveNumberKey("smspool", key).then(balancesAgain)}
        remove={() => removeNumberKey("smspool").then(balancesAgain)}
        test={(key) => testNumberKey("smspool", key)}
        reveal={() => revealNumberKey("smspool")}
        errorMessage={getNumbersErrorMessage}
      />

      <CollapsibleSettingsCard
        storageId="promo-numbers-balances"
        title="Balances"
        description={`Numbers are paid from each service's own balance. The bell rings once when one goes under ${dollars(LOW_BALANCE_CENTS)}.`}
        contentClassName="grid gap-3"
        action={
          <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => void readBalances()}>
            {reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            Read now
          </Button>
        }
      >
        {loadError ? (
          <ErrorRow
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              setReads((count) => count + 1)
            }}
          />
        ) : !settings ? (
          <LoadingRow label="Reading the balances" />
        ) : (
          <ul className="grid gap-2">
            {settings.map((one) => (
              <li key={one.service} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
                <span>
                  <span className="font-medium">{NUMBER_SERVICE_NAMES[one.service]}</span>{" "}
                  <span className="text-muted-foreground">
                    {!one.key.configured
                      ? "No key yet"
                      : one.balanceCents === null
                        ? "Not read yet"
                        : `${dollars(one.balanceCents)}${one.balanceReadAt ? `, read ${editedWhen(one.balanceReadAt)}` : ""}`}
                  </span>
                </span>
                <a href={NUMBER_TOP_UP_URLS[one.service]} target="_blank" rel="noreferrer" className={textLinkClassName}>
                  Top up
                </a>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleSettingsCard>
    </CardGroup>
  )
}

export default NumberSettingsPanel
