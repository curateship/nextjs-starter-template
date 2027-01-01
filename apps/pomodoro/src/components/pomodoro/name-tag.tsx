/** The small tag after a person's name: Host, Owner, Staff or You. One look on every member page. */
export function NameTag({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-full border border-[color:var(--p-accent)]/60 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-wider text-[var(--p-accent-2)]">
      {children}
    </span>
  )
}
