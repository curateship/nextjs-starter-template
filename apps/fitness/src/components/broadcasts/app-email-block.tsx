import * as React from "react"
import type { ComponentType } from "react"

import {
  appEmailBlockKind,
  type AppEmailBlockPanelProps,
  type AppEmailBlockProps,
} from "@/lib/app-options"

/**
 * An app's own email block in the editor: its drawing, and the box its cog
 * opens. Both sit behind a pointer in the app's options, so each is wrapped
 * once, outside any render, for the reason `app-front-page-row.tsx` gives.
 */
const lazyDrawings = new Map<string, React.LazyExoticComponent<ComponentType<AppEmailBlockProps>>>()
const lazyPanels = new Map<string, React.LazyExoticComponent<ComponentType<AppEmailBlockPanelProps>>>()

function lazyFor<Props>(
  made: Map<string, React.LazyExoticComponent<ComponentType<Props>>>,
  appKind: string,
  load: (() => Promise<{ default: ComponentType<Props> }>) | undefined
) {
  const found = made.get(appKind)
  if (found || !load) return found ?? null
  const component = React.lazy(load)
  made.set(appKind, component)
  return component
}

export function AppEmailBlockDrawing({ appKind, ...props }: AppEmailBlockProps & { appKind: string }) {
  const Drawing = lazyFor(lazyDrawings, appKind, appEmailBlockKind(appKind)?.component)
  if (!Drawing) return <p className="px-5 py-6 text-center text-xs text-muted-foreground">This app no longer has this block. It is left out of the email.</p>
  return (
    // Its own buttons and boxes take their own keys, so Enter and Space work
    // them rather than picking the block around them.
    <div
      onKeyDown={(event) => {
        if (event.key !== "Escape") event.stopPropagation()
      }}
    >
      <React.Suspense fallback={<div className="h-24" />}>{React.createElement(Drawing, props)}</React.Suspense>
    </div>
  )
}

export function AppEmailBlockPanel({
  appKind,
  fallback,
  ...props
}: AppEmailBlockPanelProps & {
  appKind: string
  /** Shown while the app's box loads, and for a kind the app no longer has. */
  fallback: React.ReactNode
}) {
  const Panel = lazyFor(lazyPanels, appKind, appEmailBlockKind(appKind)?.panel)
  if (!Panel) return fallback
  return <React.Suspense fallback={fallback}>{React.createElement(Panel, props)}</React.Suspense>
}
