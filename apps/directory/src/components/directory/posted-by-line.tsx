import { MailIcon, UserRoundIcon } from "lucide-react"

import { PropertyFact } from "@/components/shared/property-rows"

/** Who sent a job, a property or a change, or made a saved list: their name, and their email to write back to. */
export function PostedByLines({ postedBy, label = "Posted by" }: { postedBy: { name: string; email: string } | null; label?: string }) {
  if (!postedBy) return null
  const { name, email } = postedBy
  return (
    <>
      {name ? <PropertyFact icon={<UserRoundIcon />} label={label} value={name} /> : null}
      <PropertyFact
        icon={<MailIcon />}
        label={name ? "Email" : label}
        value={
          <a href={`mailto:${email}`} className="truncate underline underline-offset-2">
            {email}
          </a>
        }
      />
    </>
  )
}
