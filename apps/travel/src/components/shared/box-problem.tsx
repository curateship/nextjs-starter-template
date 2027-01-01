/** What is wrong with what was typed, under its box. The box points at it with `aria-describedby`. */
export function BoxProblem({ id, words }: { id: string; words?: string }) {
  return words ? (
    <p id={`${id}-problem`} role="status" className="text-xs text-destructive">
      {words}
    </p>
  ) : null
}
