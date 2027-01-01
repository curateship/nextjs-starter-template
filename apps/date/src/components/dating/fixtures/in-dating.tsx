import type * as React from "react"
import { vi } from "vitest"

import { DatingProvider, type Dating } from "@/components/dating/use-dating"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import type { RecordAction } from "@/components/shared/record-footer"
import { TooltipProvider } from "@/components/ui/tooltip"

import { drawnDashboard } from "./drawn"

/**
 * The dashboard around a part of it, for the tests that draw one part alone.
 * What a part does runs the real work it was given, so a test checks the call
 * to the server.
 */
export function drawnDating(over: Partial<Dating> = {}): Dating {
  return {
    data: drawnDashboard(),
    busy: null,
    reload: vi.fn(async () => {}),
    act: vi.fn(async (_key: string, work: () => Promise<unknown>) => {
      await work()
      return true
    }),
    fetchIt: async (_key, work) => await work(),
    openPicture: vi.fn(),
    openLead: vi.fn(),
    openPhones: vi.fn(),
    openMenu: vi.fn(),
    openAppSettings: vi.fn(),
    ...over,
  }
}

export function InDating({ dating, children }: { dating: Dating; children: React.ReactNode }) {
  return (
    <DatingProvider value={dating}>
      <TooltipProvider>{children}</TooltipProvider>
    </DatingProvider>
  )
}

/** A part that asks before it does something: its question opens as it does in the open lead. */
export function WithQuestions({ children }: { children: (start: (action: RecordAction) => void) => React.ReactNode }) {
  const { start, asked } = useRowActions()
  return (
    <>
      {children(start)}
      {asked}
    </>
  )
}
