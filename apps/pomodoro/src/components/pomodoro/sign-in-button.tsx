import { Link, useRouterState } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"

/** The page they are on, sent to the log in and sign up pages so both come back to it. */
const useHere = () => useRouterState({ select: (state) => state.location.href })

/**
 * The Log in button that sits beside every sentence telling a guest to log
 * in, so nobody has to go looking for it. It sends the page they are on as
 * `redirect`, and the sign-in screen brings them back to it afterwards. The
 * sign-in screen checks that value itself (`safeRedirectPath`), so this only
 * has to pass it along.
 */
export function SignInButton({
  size = "sm",
  variant = "outline",
}: {
  size?: "xs" | "sm" | "default"
  variant?: "default" | "outline"
}) {
  const here = useHere()
  return (
    <Button asChild size={size} variant={variant}>
      <Link to="/login" search={{ redirect: here }}>
        Log in
      </Link>
    </Button>
  )
}

/**
 * Log in with Sign up beside it: the foot of every card that stands in for
 * something a guest cannot see. Both come back to this page, sign up after the
 * email is confirmed too.
 */
export function SignInButtons() {
  const here = useHere()
  return (
    <div className="flex flex-wrap gap-2">
      <SignInButton size="default" variant="default" />
      <Button asChild variant="outline">
        <Link to="/register" search={{ redirect: here }}>
          Sign up
        </Link>
      </Button>
    </div>
  )
}
