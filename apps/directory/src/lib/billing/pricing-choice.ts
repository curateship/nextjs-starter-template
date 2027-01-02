import { safeRedirectPath } from "@/lib/nav/redirect-path"

export type BillingInterval = "monthly" | "yearly"

export type PricingChoice = {
  plan?: string
  interval?: BillingInterval
}

export type RegistrationChoice = PricingChoice & {
  /** An address typed on a public page, carried over to save retyping it. */
  email?: string
  /** The page to go back to after signing up, checked by `safeRedirectPath`. */
  redirect?: string
}

export const MAX_CARRIED_EMAIL_LENGTH = 254

/**
 * The address as it will be dropped into the register form's email box. It is
 * checked for shape only, the way a browser checks an email input, because the
 * register form and the server both check it again before anything is made.
 */
export function readCarriedEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim() : ""
  return email.length > 0 &&
    email.length <= MAX_CARRIED_EMAIL_LENGTH &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : undefined
}

/** Keeps only plan choices the pricing and registration routes understand. */
export function readPricingChoice(
  search: Record<string, unknown>
): PricingChoice {
  const plan =
    typeof search.plan === "string" &&
    search.plan.length <= 50 &&
    /^[a-z0-9-]+$/.test(search.plan)
      ? search.plan
      : undefined
  const interval =
    search.interval === "monthly" || search.interval === "yearly"
      ? search.interval
      : undefined

  return { plan, interval }
}

/**
 * Keeps plan choices, an address carried from a public page and the page to go
 * back to, such as a room invite (Tyler, 1 Jan 2027). Anything else
 * in the address bar, such as an old invite link's `ref`, is dropped.
 */
export function readRegistrationChoice(
  search: Record<string, unknown>
): RegistrationChoice {
  const pricing = readPricingChoice(search)
  const email = readCarriedEmail(search.email)
  return {
    ...pricing,
    ...(email ? { email } : {}),
    // Always named: the router fills a key left out from the raw address.
    redirect: safeRedirectPath(search.redirect),
  }
}
