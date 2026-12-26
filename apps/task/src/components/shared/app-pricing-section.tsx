import * as React from "react"
import type { ComponentType } from "react"

import { appPricingSection } from "@/lib/app-options"

/**
 * The app's component, wrapped once outside any render: a component type
 * made during a render is a new type every time, and React throws its state
 * away with it. Made on first use, so an app without the option never asks.
 */
let lazySection: React.LazyExoticComponent<
  ComponentType<{ data: unknown }>
> | null = null

function lazyComponent() {
  if (lazySection) return lazySection
  const section = appPricingSection()
  if (!section) return null
  lazySection = React.lazy(section.component)
  return lazySection
}

/**
 * The app's part of the Pricing page, under the plans (`pages.pricingSection`
 * in `src/lib/app-options.ts`). Draws nothing when the app has none or its
 * loader answered null, and nothing while the component loads: a section
 * appearing a moment late is better than a grey box that turns into one.
 */
export function AppPricingSection({ data }: { data: unknown }) {
  if (data === null || data === undefined) return null
  const Component = lazyComponent()
  if (!Component) return null
  return (
    <React.Suspense fallback={null}>
      {React.createElement(Component, { data })}
    </React.Suspense>
  )
}

/**
 * Runs the app's loader for the Pricing page, or answers null. A loader that
 * throws is logged and answers null, so the plans still draw.
 */
export async function loadAppPricingSection(): Promise<unknown> {
  const section = appPricingSection()
  if (!section) return null
  try {
    return await section.loader()
  } catch (error) {
    console.error("The app's part of the Pricing page failed to load", error)
    return null
  }
}
