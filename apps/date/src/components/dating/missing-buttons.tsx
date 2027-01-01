import { MousePointerClickIcon } from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import { teachAppButton, type AppButtons } from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { boxWords, appName, type DatingApp, type ScreenBox } from "@/lib/dating/options"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

import { DatingPicture } from "./picture"

type Missing = AppButtons["missing"][number]

/**
 * A button Date could not find on an app's screen (part 32 of "features/10"):
 * the picture of the screen it looked on, with every box on it outlined. A
 * click on one asks before that box's own words are kept as the button, since
 * a wrong one makes the phone click the wrong thing. The check that swipes
 * nothing runs again after it. With more than one missing they are asked for
 * one at a time.
 */
export function MissingButtons({ app, missing, stopped, start, change }: { app: DatingApp; missing: Missing[]; stopped: boolean; start: (action: RecordAction) => void; change: (key: string, work: () => Promise<unknown>) => Promise<boolean> }) {
  const onApp = appName(app)
  const [now, ...rest] = missing
  const { screen } = now
  const ask = (box: number, words: string) =>
    start({
      tick: "teach",
      label: "Use this as the button",
      icon: MousePointerClickIcon,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Use this as the ${now.name}?`}
          description={`On ${onApp}'s screen it is "${words}". From now on the phone looks for that first. Then it checks every button again before it swipes or sends. If it was the wrong one, delete it with Delete buttons at the foot of this panel.`}
          confirmLabel="Use this"
          destructive={false}
          describeError={datingErrorMessage}
          work={() => change(`teach:${app}`, () => teachAppButton(app, now.button, box))}
        />
      ),
    })
  // A box with no words can't be found again, so it is not offered. The biggest first, so a button inside a bigger box is on top of it and takes the click.
  const boxes = screen.boxes
    .map((box, index) => ({ index, words: boxWords(box), bounds: box.bounds }))
    .filter((box) => box.words)
    .sort((a, b) => area(b.bounds) - area(a.bounds))
  return (
    <div data-answers="missing-button" className="grid gap-2 rounded-lg border p-3 text-sm">
      <p className="flex gap-2 font-medium">
        <MousePointerClickIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        Click {onApp}'s {now.name} on this picture
      </p>
      <p className="text-muted-foreground">
        {stopped ? `Date could not find it on the phone, so nothing swipes or sends on ${onApp}.` : `Date could not find it on the phone a moment ago. It looks for every button on ${onApp} again before it goes on.`}
        {rest.length ? ` Then ${rest.map((one) => one.name).join(", ")}.` : ""}
      </p>
      <div className="relative w-full max-w-80 justify-self-center overflow-hidden rounded-md border" style={{ aspectRatio: `${screen.width} / ${screen.height}` }}>
        <DatingPicture pictureId={now.pictureId} alt={`What ${onApp} showed`} fit="contain" className="absolute inset-0 size-full" />
        {boxes.map(({ index, words, bounds: [left, top, right, bottom] }) => (
          <button
            key={index}
            type="button"
            aria-label={words}
            className={cn("absolute rounded-sm border border-primary/60 hover:bg-primary/20", focusRing)}
            style={{
              left: `${(left / screen.width) * 100}%`,
              top: `${(top / screen.height) * 100}%`,
              width: `${((right - left) / screen.width) * 100}%`,
              height: `${((bottom - top) / screen.height) * 100}%`,
            }}
            onClick={() => ask(index, words)}
          />
        ))}
      </div>
    </div>
  )
}

function area([left, top, right, bottom]: ScreenBox["bounds"]): number {
  return Math.max(0, right - left) * Math.max(0, bottom - top)
}
