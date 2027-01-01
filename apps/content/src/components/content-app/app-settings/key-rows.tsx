import type * as React from "react"

import { ApiKeyRow } from "@/components/content-app/app-settings/api-key"
import { TextLink } from "@/components/content-app/text-link"
import { getSyncKeyErrorMessage, loadSyncKeyStatus, removeSyncKey, saveSyncKey, testSyncKey } from "@/lib/api/video/lip-sync"
import { getPexelsKeyErrorMessage, loadPexelsKeyStatus, removePexelsKey, savePexelsKey, testPexelsKey } from "@/lib/api/video/pexels-key"

type KeyRowProps = { icon: React.ReactNode; open: boolean; onOpenChange: (open: boolean) => void }

/** The key the carousel's photo search uses. */
export function PexelsRow(row: KeyRowProps) {
  return (
    <ApiKeyRow
      {...row}
      setting="pexels"
      storageId="video-pexels-key"
      company="Pexels"
      notSet="Photo search needs one."
      help={
        <>
          The carousel's photo search looks through Pexels, a free stock photo library. Get a key free at{" "}
          <TextLink href="https://www.pexels.com/api/">pexels.com/api</TextLink>. It allows 200 searches an hour and 20,000 a month.
        </>
      }
      removeWarning="Photo search stops until a key is pasted again. Photos already placed stay in the library and on their slides."
      load={loadPexelsKeyStatus}
      save={savePexelsKey}
      remove={removePexelsKey}
      test={testPexelsKey}
      errorMessage={getPexelsKeyErrorMessage}
    />
  )
}

/** The Sync Labs key that makes lips match a new voice (`workspace/docs/lip-sync.md`). */
export function LipSyncRow(row: KeyRowProps) {
  return (
    <ApiKeyRow
      {...row}
      setting="lip-sync"
      storageId="video-sync-key"
      company="Sync Labs"
      notSet="Match the lips needs one."
      help={
        <>
          Match the lips, on a video clip's right-click menu, sends the clip and its new voice to Sync Labs. Get a key at{" "}
          <TextLink href="https://sync.so">sync.so</TextLink>. It costs about $0.05 a second of video.
        </>
      }
      removeWarning="Match the lips stops until a key is pasted again. Clips already matched stay in the library and on the timeline."
      load={loadSyncKeyStatus}
      save={saveSyncKey}
      remove={removeSyncKey}
      test={testSyncKey}
      errorMessage={getSyncKeyErrorMessage}
    />
  )
}
