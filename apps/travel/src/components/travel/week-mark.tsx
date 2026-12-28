/**
 * The thin upright line before a Monday on the Board, with "Week 3 · January"
 * at its top (Travel features 9, part 95). It goes across with the days and
 * stays in view down a long one. A card let go on it lands on the nearest day.
 */
export function WeekMark({ words }: { words: string }) {
  return (
    <div data-week-mark="" className="flex shrink-0 flex-col items-center gap-2 self-stretch text-xs text-muted-foreground">
      <span className="sticky top-3 whitespace-nowrap [writing-mode:vertical-rl]">{words}</span>
      <span aria-hidden className="w-px flex-1 bg-border" />
    </div>
  )
}
