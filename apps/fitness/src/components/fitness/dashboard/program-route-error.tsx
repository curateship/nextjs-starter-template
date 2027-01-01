import { Link, useParams, useRouter, type ErrorComponentProps } from "@tanstack/react-router"
import { Undo2Icon } from "lucide-react"

import { runBin } from "@/components/fitness/move-to-bin"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { FITNESS_ERRORS, getFitnessErrorMessage } from "@/lib/fitness/errors"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/**
 * A program that won't open. One that is missing won't open on a second try
 * either, so it offers the way back in place of Try again. One in the Bin says
 * so, with Put back: the server only tells somebody who may change it.
 */
export function ProgramRouteError({ error }: ErrorComponentProps) {
  const router = useRouter()
  const message = getFitnessErrorMessage(error)
  const inBin = message === FITNESS_ERRORS.programInBin
  return (
    <Card size="sm">
      {inBin || message === FITNESS_ERRORS.programNotFound ? (
        <div className="grid min-h-32 content-center justify-items-center gap-3 p-4 text-center text-sm">
          <p>{message}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {inBin ? <PutBack /> : null}
            <Button asChild variant="outline">
              <Link to="/programs">Back to Programs</Link>
            </Button>
          </div>
        </div>
      ) : (
        <ErrorRow className="min-h-32" message={message} onRetry={() => void router.invalidate()} />
      )}
    </Card>
  )
}

function PutBack() {
  const router = useRouter()
  const { programId } = useParams({ strict: false })
  const [run, busy] = useAsyncAction(getFitnessErrorMessage)
  if (!programId) return null
  return (
    <Button
      type="button"
      disabled={busy}
      onClick={() =>
        void run(async () => {
          await runBin("putBack", "program", [programId])
          await router.invalidate()
        })
      }
    >
      <Undo2Icon />
      Put back
    </Button>
  )
}
