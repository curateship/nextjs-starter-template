import { MessageRow } from "@/components/directory/public/message-owner-button"
import { messagePerson } from "@/lib/api/directory-people/messages"
import type { PublicPerson } from "@/lib/api/directory-people/public"

/** "Message Anna", a line of the narrow card on a claimed page (task people/01, Part 54). */
export function MessagePerson({ person, humanCheckSiteKey }: { person: PublicPerson; humanCheckSiteKey: string | null }) {
  const called = person.firstName || person.shortName
  return (
    <MessageRow
      subjectId={person.id}
      label={`Message ${called}`}
      sentWords={`Message sent. ${called} replies to you by email.`}
      description={`To ${person.shortName}, who looks after this page. They answer you by email, and their address stays private.`}
      reader={called}
      placeholder="Are you taking new clients in January?"
      humanCheckSiteKey={humanCheckSiteKey}
      send={(typed) => messagePerson({ personId: person.id, ...typed })}
    />
  )
}
