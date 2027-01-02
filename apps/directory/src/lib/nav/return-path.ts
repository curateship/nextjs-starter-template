const SIGN_IN_PATHS = ["/login", "/register"]

/**
 * The signed-out pages. Each one's work is done once somebody signs in, and
 * the links that open them work once, so none is ever gone back to.
 */
const SIGNED_OUT_PATHS = [
  ...SIGN_IN_PATHS,
  "/change-email",
  "/forgot-password",
  "/maintenance",
  "/report-unwanted-sign-in",
  "/reset-password",
  "/revoke-email-change",
  "/sign-in-link",
  "/verify-email",
]

/**
 * The public header's Sign in and Create an account, carrying the page they
 * were clicked on, so signing in goes back to it (Tyler, 1 Jan 2027: "The page
 * they were on").
 *
 * Any other address an admin saved on those buttons is left as it is, one that
 * already says where to go included.
 */
export function withReturnPath(href: string, here: string): string {
  if (!SIGN_IN_PATHS.includes(href)) return href
  if (SIGNED_OUT_PATHS.includes(here.split(/[?#]/)[0]!)) return href
  return `${href}?redirect=${encodeURIComponent(here)}`
}
