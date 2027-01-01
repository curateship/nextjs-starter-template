import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { BoxProblem } from "@/components/shared/box-problem"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { appName, CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"

import { addressHint, addressLabel, addressProblem, isTesting, needsOwnAddress, testWords, type ChatAppRow } from "./chat-app-words"

/** What Move to and Add a lead both ask: which chat app, and the number or username there, or a test of an app that never had one. */

const ADDRESS_MAX = 120

/** A number or username. What is wrong with one typed is said once the box is left, never while it is typed (part 10 of "features/13"). `problem` is why the form was refused. */
export function AddressField({
  id,
  app,
  whose,
  value,
  problem: refused,
  disabled,
  onChange,
}: {
  id: string
  app: ChatAppRow
  whose?: string
  value: string
  problem?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const [left, setLeft] = React.useState(false)
  const problem = refused ?? (left && value.trim() ? (addressProblem(app, value) ?? undefined) : undefined)
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{addressLabel(app.app, whose)}</Label>
      <Input
        id={id}
        value={value}
        disabled={disabled}
        maxLength={ADDRESS_MAX}
        inputMode={CHAT_APP_WORDS[app.app].by === "number" ? "tel" : undefined}
        autoComplete="off"
        placeholder={addressHint(app.app)}
        aria-invalid={Boolean(problem)}
        aria-describedby={problem ? `${id}-problem` : undefined}
        onBlur={() => setLeft(true)}
        onChange={(event) => {
          setLeft(false)
          onChange(event.target.value)
        }}
      />
      <BoxProblem id={id} words={problem} />
    </div>
  )
}

/** The chat apps to pick from, each with what is to say about it. */
export function AppField({ id, apps, value, disabled, note, onPick }: { id: string; apps: ChatAppRow[]; value: ChatApp; disabled?: boolean; note: (app: ChatAppRow) => string; onPick: (app: ChatApp) => void }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>App</Label>
      <Select value={value} disabled={disabled} onValueChange={(next) => onPick(next as ChatApp)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {apps.map((item) => (
            <SelectItem key={item.app} value={item.app}>
              {appName(item.app)}
              {note(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** In place of a lead's number while an app is not tested: where its test stands, and the member's own number when Date has none to test with. */
export function TestFirst({ id, app, own, problem, onOwn }: { id: string; app: ChatAppRow; own: string; problem?: string; onOwn: (own: string) => void }) {
  return (
    <>
      <p className="flex gap-2 text-sm text-muted-foreground" aria-live="polite">
        {isTesting(app) ? <Loader2Icon className="mt-0.5 size-4 shrink-0 animate-spin" /> : null}
        <span>{testWords(app)}</span>
      </p>
      {needsOwnAddress(app) && !isTesting(app) ? <AddressField id={id} app={app} whose="Your own" value={own} problem={problem} onChange={onOwn} /> : null}
    </>
  )
}

/** Why Test it can't be asked yet, or undefined. */
export function testProblem(app: ChatAppRow, own: string): string | undefined {
  if (!needsOwnAddress(app)) return undefined
  return own.trim() ? (addressProblem(app, own) ?? undefined) : `Type your own ${appName(app.app)} ${CHAT_APP_WORDS[app.app].by} for the test.`
}

/** What is wrong with a lead's number or username as typed, or undefined. */
export function theirAddressProblem(app: ChatAppRow, name: string, address: string): string | undefined {
  if (address.trim()) return addressProblem(app, address) ?? undefined
  return CHAT_APP_WORDS[app.app].by === "number" ? `Type ${name}'s number with its country, such as ${addressHint(app.app)}.` : `Type ${name}'s ${appName(app.app)} username.`
}
