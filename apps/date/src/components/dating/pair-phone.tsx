import * as React from "react"
import { CheckIcon, KeyRoundIcon, Loader2Icon, PlusIcon, SmartphoneIcon } from "lucide-react"

import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { makePairCode, sharePhone } from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { appName, PAIR_CODE_MINUTES, type AnyApp } from "@/lib/dating/options"
import { useLoad } from "@/lib/hooks/use-load"

import { ADD_APP_ROW } from "./apps-menu"
import { NewCodeButton, PairingSteps, useCodeExpired } from "./pairing-steps"
import { appList, appsToAdd, phoneOf } from "./phone-apps"
import { ActionRow } from "./settings-rows"
import { useDating } from "./use-dating"
import { useVisiblePolling } from "./use-visible-polling"

/** How often it looks whether the phone has paired, while the code is up. */
const EVERY_MS = 4_000

/** Makes a pair code for an app and shows it with the steps, until a phone pairs with it. */
export function PairCodeView({ app, back, onLeave, onClose }: ActionView & { app: AnyApp }) {
  const { data, reload } = useDating()
  const code = useLoad(() => makePairCode(app), datingErrorMessage)
  useVisiblePolling(reload, EVERY_MS)
  const on = [...data.apps, ...data.chatApps].find((each) => each.app === app)
  const phone = on ? phoneOf(data, on) : null
  const madeAt = code.data ? new Date(code.data.expiresAt).getTime() - PAIR_CODE_MINUTES * 60_000 : null
  const paired = phone?.pairedAt && madeAt !== null && new Date(phone.pairedAt).getTime() > madeAt ? phone : null
  const expired = useCodeExpired(code.data)
  return (
    <DropdownView
      title={`Pair a phone for ${appName(app)}`}
      back={back}
      onLeave={onLeave}
      footer={
        paired ? (
          <Button type="button" size="sm" onClick={onClose}>
            Done
          </Button>
        ) : expired && !code.error ? (
          <NewCodeButton busy={false} onNew={code.retry} />
        ) : undefined
      }
    >
      {paired ? (
        <p className="flex items-center gap-2 text-sm" role="status">
          <CheckIcon aria-hidden className="size-4 text-emerald-600 dark:text-emerald-400" /> {paired.name} is paired.
        </p>
      ) : code.error ? (
        <ErrorRow message={code.error} onRetry={code.retry} />
      ) : code.data ? (
        <PairingSteps code={code.data} expired={expired} />
      ) : (
        <div className="min-h-40" aria-busy="true" aria-label="Making a code" />
      )}
    </DropdownView>
  )
}

/**
 * Pair a phone: which app it is for, then the code, or a phone already paired
 * for another app, which can run more than one (part 2 of "facebook/01"). With
 * a phone on every app, a code made for one pairs that app's phone again.
 */
function PairPhoneView(dropdown: ActionView) {
  const { data, busy, act, openMenu } = useDating()
  const { back, onLeave, onClose } = dropdown
  const [app, setApp] = React.useState<AnyApp | null>(null)
  const [coding, setCoding] = React.useState(false)
  const all = [...data.apps, ...data.chatApps]
  const without = all.filter((each) => !phoneOf(data, each))
  const paired = data.phones.filter((phone) => phone.paired)
  const choose = (next: AnyApp) => {
    setApp(next)
    // With no phone to share there is nothing else to ask.
    setCoding(!paired.length || !without.some((each) => each.app === next))
  }
  if (!data.apps.length) {
    return (
      <DropdownView
        title="Add an app first"
        back={back}
        onLeave={onLeave}
        footer={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onClose()
              openMenu("settings", ADD_APP_ROW)
            }}
          >
            <PlusIcon /> Add an app
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">Date runs {appList(appsToAdd(data))} from an Android phone with the Date app on it. Add an app, then pair its phone.</p>
      </DropdownView>
    )
  }
  if (app && coding) return <PairCodeView {...dropdown} app={app} back onLeave={() => (setCoding(false), setApp(null))} />
  if (app) {
    return (
      <DropdownView title={`A phone for ${appName(app)}`} tip="A phone can run more than one app: one at a time, each in its own swiping hours." back flush busy={busy?.startsWith("share:")} onLeave={() => setApp(null)}>
        <div className="grid p-1.5">
          {paired.map((phone) => {
            const key = `share:${app}:${phone.id}`
            return (
              <ActionRow
                key={phone.id}
                icon={busy === key ? <Loader2Icon className="animate-spin" /> : <SmartphoneIcon />}
                label={`Use ${phone.name}`}
                disabled={busy === key}
                onClick={() => void act(key, () => sharePhone(app, phone.id)).then((ok) => ok && onClose())}
              />
            )
          })}
          <ActionRow icon={<KeyRoundIcon />} label="Pair another phone" onClick={() => setCoding(true)} />
        </div>
      </DropdownView>
    )
  }
  return (
    <DropdownView title="Pair a phone" tip={without.length ? undefined : "Every app has a phone. A new code pairs that app's phone again."} back={back} flush onLeave={onLeave}>
      <div className="grid p-1.5">
        {(without.length ? without : all).map((each) => (
          <ActionRow key={each.app} icon={<SmartphoneIcon />} label={appName(each.app)} value={phoneOf(data, each)?.name ?? "No phone"} onClick={() => choose(each.app)} />
        ))}
      </div>
    </DropdownView>
  )
}

export const PAIR_PHONE: RecordAction = { tick: "pair", label: "Pair a phone", icon: KeyRoundIcon, view: (dropdown) => <PairPhoneView {...dropdown} /> }
