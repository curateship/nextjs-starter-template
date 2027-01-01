import * as React from "react"

import { searchEveryMessage } from "@/lib/api/dating/leads"
import { datingErrorMessage } from "@/lib/dating/errors"
import type { FoundInMessages } from "@/lib/dating/leads"
import { showErrorToast } from "@/lib/toast/error-toast"

const NOTHING_FOUND: FoundInMessages = new Map()

/** The leads with the searched words in a message, which only the server can look for. */
export function useMessageSearch(typed: string | undefined): { found: FoundInMessages; searching: boolean } {
  const words = typed?.trim() ?? ""
  const [searched, setSearched] = React.useState<{ words: string; found: FoundInMessages }>({ words: "", found: NOTHING_FOUND })
  React.useEffect(() => {
    if (!words) return
    let live = true
    searchEveryMessage(words).then(
      (rows) => live && setSearched({ words, found: new Map(rows.map(({ matchId, ...line }) => [matchId, line])) }),
      (error: unknown) => {
        if (!live) return
        setSearched({ words, found: NOTHING_FOUND })
        showErrorToast(datingErrorMessage(error))
      }
    )
    return () => {
      live = false
    }
  }, [words])
  // While new words are looked for, the last answer stays only if it is of the same words.
  const answered = searched.words === words
  return { found: answered ? searched.found : NOTHING_FOUND, searching: words !== "" && !answered }
}
