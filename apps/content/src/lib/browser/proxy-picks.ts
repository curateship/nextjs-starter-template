import { GRADE_RANK, GRADE_WORDS, type ProxyGrade } from "./proxy-quality"

/** What a pick list needs to know about a proxy. */
export type PickableProxy = {
  id: string
  label: string
  host: string
  country: string
  grade: ProxyGrade | null
  /** Past its renewal day and failing its tests (part 56): left out like a Bad one. */
  expired?: boolean
}

/**
 * Past its renewal day and failing its tests: the seller stopped it (part 56
 * of `workspace/tasks/Features/10-proxy-quality.md`). It is shown as Expired
 * and left out of every pick list; its ⋮ offers Delete.
 */
export function isExpired(proxy: { renewsOn: string | null; lastTestResult: { ok: boolean } | null }, today: string = new Date().toISOString().slice(0, 10)): boolean {
  return Boolean(proxy.renewsOn && proxy.renewsOn < today && proxy.lastTestResult?.ok === false)
}

/**
 * The proxies a pick list offers, best first: Good, then Watch, then not
 * checked yet, each named with its grade and country (part 28 of
 * `workspace/tasks/Features/10-proxy-quality.md`). Bad ones are left out,
 * since no account goes out through one, except the one already picked, so
 * the list still shows what is there now.
 */
export function proxyPicks(proxies: PickableProxy[], current: string | null): Array<{ value: string; label: string }> {
  const rank = (grade: ProxyGrade | null) => (grade ? GRADE_RANK[grade] : 1.5)
  return proxies
    .filter((proxy) => (proxy.grade !== "bad" && !proxy.expired) || proxy.id === current)
    .sort((a, b) => rank(b.grade) - rank(a.grade) || (a.label || a.host).localeCompare(b.label || b.host))
    .map((proxy) => {
      const facts = [proxy.grade ? GRADE_WORDS[proxy.grade] : "Not checked yet", proxy.country].filter(Boolean).join(", ")
      return { value: proxy.id, label: `${proxy.label || proxy.host} (${facts})` }
    })
}
