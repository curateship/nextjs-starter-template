import { RecordNotice } from "@/components/shared/record-status"
import type { TakeDownRequest } from "@/lib/api/directory-people/people"
import { formatDate } from "@/lib/format/format-time"

/** "This is me and I want it taken down", on top of the person it is about. The page stays up until the admin answers. */
export function TakeDownCard({ requests, onTheSite }: { requests: TakeDownRequest[]; onTheSite: boolean }) {
  return (
    <RecordNotice>
      <p className="font-medium">
        {onTheSite ? "Somebody says this is them, and wants the page taken down." : "Somebody asked for this page to come down. It is a draft already."}
      </p>
      {requests.map((request) => (
        <div key={request.id} className="grid gap-1">
          <p>
            <a className="underline underline-offset-2" href={`mailto:${request.email}`}>
              {request.email}
            </a>{" "}
            on {formatDate(request.createdAt)}
          </p>
          {request.note ? <p className="whitespace-pre-line">{request.note}</p> : null}
        </div>
      ))}
    </RecordNotice>
  )
}
