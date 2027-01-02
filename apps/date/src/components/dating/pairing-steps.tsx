import { KeyRoundIcon, Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"

import { useNow } from "./use-now"
import { whenWords } from "./words"

export type PairCode = { code: string; expiresAt: Date }

/** True once the code's time is up, looked at every second. With no code yet, nothing has expired. */
export function useCodeExpired(code: PairCode | null | undefined): boolean {
  const now = useNow(1_000)
  return code ? new Date(code.expiresAt) <= now : false
}

/** What takes an expired code's place, in the footer of the view that showed it. */
export function NewCodeButton({ busy, onNew }: { busy: boolean; onNew: () => void }) {
  return (
    <Button type="button" size="sm" disabled={busy} onClick={onNew}>
      {busy ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
      New code
    </Button>
  )
}

/**
 * The pair code and what to do on the phone, from putting the Date app on it
 * to switching it on, in the order of `android/README.md`. Once the code's time
 * is up it says so, and the view it is in puts New code in its footer.
 */
export function PairingSteps({ code, expired }: { code: PairCode; expired: boolean }) {
  if (expired) {
    return (
      <p className="text-sm" role="status">
        This code has expired.
      </p>
    )
  }
  const origin = typeof window === "undefined" ? "" : window.location.origin
  const local = /localhost|127\.0\.0\.1/.test(origin)
  return (
    <div className="grid gap-3 rounded-lg border p-3 text-sm">
      <p className="text-3xl font-semibold tracking-[0.3em] tabular-nums" aria-label={`Pairing code ${code.code.split("").join(" ")}`}>
        {code.code.slice(0, 3)} {code.code.slice(3)}
      </p>
      <p className="text-muted-foreground">Works once, until {whenWords(code.expiresAt)}.</p>
      <p className="font-medium">Put the Date app on the phone, once</p>
      <ol className="grid list-decimal gap-1.5 pl-5">
        <li>On a computer with Android Studio, open the code's android folder. Choose Build, then Build App Bundles or APKs, then Build APKs.</li>
        <li>On the phone, open Settings, then About phone, and tap Build number seven times. Then open Developer options and switch on USB debugging.</li>
        <li>Plug the phone into the computer and allow the computer when the phone asks.</li>
        <li>
          In the android folder, run <code className="text-xs break-all">adb install -r app/build/outputs/apk/debug/app-debug.apk</code>
        </li>
      </ol>
      <p className="font-medium">Pair it</p>
      <ol start={5} className="grid list-decimal gap-1.5 pl-5">
        <li>
          Open Date on the phone and type this server's address:{" "}
          {local ? (
            <>
              this Mac's Wi-Fi address with <span className="font-medium">:3023</span> on the end, such as <span className="font-medium">http://192.168.1.20:3023</span>. A phone
              cannot reach "localhost", and it has to be on the same Wi-Fi.
            </>
          ) : (
            <span className="font-medium">{origin}</span>
          )}
        </li>
        <li>Type the code above and tap Pair.</li>
        <li>Tap Open accessibility settings, find Date in the list and switch it on.</li>
        <li>Allow its notification when the phone asks.</li>
        <li>For the chat apps, tap Allow beside Notifications and beside Contacts.</li>
      </ol>
    </div>
  )
}
