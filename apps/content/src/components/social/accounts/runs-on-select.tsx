import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

/**
 * Where an account runs: one browser profile or one phone, picked from one
 * list. The value is `runsOnValue` from `@/lib/social/runs-on`. A phone that is not ready
 * for an account says why beside its name, such as "needs wiping"; picking
 * it is refused with what to do. An important account, and an Instagram or
 * TikTok one, is offered phones only, since it never runs on a browser
 * profile.
 */
export function RunsOnSelect({
  id,
  value,
  onChange,
  profiles,
  phones,
  invalid,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  profiles: Array<{ id: string; name: string; note?: string }>
  phones: Array<{ id: string; name: string; note?: string }>
  invalid?: boolean
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full" aria-invalid={invalid || undefined}>
        <SelectValue placeholder={profiles.length ? "Pick a browser profile or a phone" : "Pick a phone"} />
      </SelectTrigger>
      <SelectContent>
        {profiles.map((profile) => (
          <SelectItem key={`profile:${profile.id}`} value={`profile:${profile.id}`}>
            Browser profile: {profile.name}
            {profile.note ? ` (${profile.note})` : ""}
          </SelectItem>
        ))}
        {phones.map((phone) => (
          <SelectItem key={`phone:${phone.id}`} value={`phone:${phone.id}`}>
            Phone: {phone.name}
            {phone.note ? ` (${phone.note})` : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
