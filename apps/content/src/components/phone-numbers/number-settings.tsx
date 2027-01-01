import * as React from "react"
import { KeyRoundIcon, Loader2Icon, RefreshCwIcon, WalletIcon } from "lucide-react"

import { ApiKeyField } from "@/components/content-app/app-settings/api-key"
import { editedWhen } from "@/lib/content-app/edited-when"
import { TextLink } from "@/components/content-app/text-link"
import { textLinkClassName } from "@/components/content-app/text-link"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { Button } from "@/components/ui/button"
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

/** The username saves itself this long after the last keystroke, as every setting does. */
const SAVE_DELAY_MS = 1200

/** The last read, kept for the page's life, so coming back to it draws at once. */
let held: NumberServiceSettings[] | null = null

/** Each service's own calls, made once, so a key's status is read once. */
const KEYS = {
  textverified: {
    load: () => loadNumberKey("textverified"),
    test: (key?: string) => testNumberKey("textverified", key),
    reveal: () => revealNumberKey("textverified"),
  },
  smspool: {
    load: () => loadNumberKey("smspool"),
    test: (key?: string) => testNumberKey("smspool", key),
    reveal: () => revealNumberKey("smspool"),
  },
}

function KeyPlace({ service }: { service: NumberServiceSettings["service"] }) {
  return (
    <>
      Copy the key from <TextLink href={NUMBER_KEY_URLS[service]}>{NUMBER_KEY_URLS[service].replace("https://", "")}</TextLink>.
    </>
  )
}

function hold(next: NumberServiceSettings[]) {
  held = next
}

/**
 * Numbers in the ⋮ of Anti Detect (`workspace/docs/phone-numbers.md`): the TextVerified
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

  /** A key saved or removed changes what Balances can read, so it reads again behind the save. */
  function balancesAgain<Answer>(answer: Answer): Answer {
    void readBalances()
    return answer
  }

  return (
    <>
      <MenuBand form storageId="promo-numbers-textverified-key" icon={<KeyRoundIcon />} title="TextVerified" tip="Buys United States numbers.">
        <ApiKeyField
          storageId="promo-numbers-textverified-key"
          company="TextVerified"
          notSet="United States numbers need one."
          help={<KeyPlace service="textverified" />}
          removeWarning="Content stops buying and reading United States numbers until a key is pasted again. Numbers already bought keep working on TextVerified."
          load={KEYS.textverified.load}
          save={(key) => saveNumberKey("textverified", key).then(balancesAgain)}
          remove={() => removeNumberKey("textverified").then(balancesAgain)}
          test={KEYS.textverified.test}
          reveal={KEYS.textverified.reveal}
          errorMessage={getNumbersErrorMessage}
        />
        {/* TextVerified signs in with the key and the account's email together (Polish/15 Part 22). Stored as the service's username. */}
        <div className="grid gap-2">
          <FieldLabel htmlFor="promo-numbers-tv-username" hint="TextVerified signs in with the email your TextVerified account uses, beside the key.">
            Email
          </FieldLabel>
          <Input
            id="promo-numbers-tv-username"
            type="email"
            autoComplete="off"
            placeholder="name@example.com"
            value={username}
            onChange={(event) => typeUsername(event.target.value)}
          />
        </div>
      </MenuBand>

      <MenuBand form storageId="promo-numbers-smspool-key" icon={<KeyRoundIcon />} title="SMSPool" tip="Buys numbers for every country but the United States.">
        <ApiKeyField
          storageId="promo-numbers-smspool-key"
          company="SMSPool"
          notSet="Numbers outside the United States need one."
          help={<KeyPlace service="smspool" />}
          removeWarning="Content stops buying and reading numbers outside the United States until a key is pasted again. Numbers already bought keep working on SMSPool."
          load={KEYS.smspool.load}
          save={(key) => saveNumberKey("smspool", key).then(balancesAgain)}
          remove={() => removeNumberKey("smspool").then(balancesAgain)}
          test={KEYS.smspool.test}
          reveal={KEYS.smspool.reveal}
          errorMessage={getNumbersErrorMessage}
        />
      </MenuBand>

      <MenuBand
        form
        storageId="promo-numbers-balances"
        icon={<WalletIcon />}
        title="Balances"
        tip={`Numbers are paid from each service's own balance. The bell rings once when one goes under ${dollars(LOW_BALANCE_CENTS)}.`}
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
        <div>
          <Button type="button" variant="outline" size="sm" disabled={reading} onClick={() => void readBalances()}>
            {reading ? <Loader2Icon className="animate-spin" /> : <RefreshCwIcon />}
            Read now
          </Button>
        </div>
      </MenuBand>
    </>
  )
}

export default NumberSettingsPanel
