import { Link } from "@tanstack/react-router"
import { KeyRoundIcon, SmartphoneIcon, TimerIcon } from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { SecretRow } from "@/components/content-app/secret-row"
import { AuthenticatorCode, StoredPassword } from "@/components/content-app/stored-secret"
import { PropertyBoxRow, PropertyFact } from "@/components/shared/property-rows"
import {
  getRedditAccountsErrorMessage,
  loadRedditAccountCode,
  setRedditAccountPassword,
  setRedditAccountTwoFactor,
  showRedditAccountPassword,
  type RedditAccountRow,
} from "@/lib/api/social/reddit-accounts"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * How an account signs in, as lines of its Sign-in card (Features/16, Parts 7
 * and 12; `workspace/docs/accounts/passwords.md`): its password, its
 * authenticator and the code that one shows now. Removing either is in the
 * record's footer.
 *
 * A YouTube channel has no password of its own, so its line shows its Google
 * email's, with a link to that email. Medium signs in with an emailed link
 * and has no password line at all.
 */
export function SignInRows({ account, onChanged }: { account: RedditAccountRow; onChanged: () => Promise<void> }) {
  const { kept, saved } = account.password

  /** Saves one of the two. A refusal is said and keeps what was typed. */
  async function save(job: () => Promise<unknown>) {
    try {
      await job()
      await onChanged()
      return true
    } catch (error) {
      showErrorToast(getRedditAccountsErrorMessage(error))
      return false
    }
  }

  const stored = <StoredPassword read={() => showRedditAccountPassword(account.id)} describeError={getRedditAccountsErrorMessage} onGone={onChanged} />
  return (
    <>
      {kept === "own" ? (
        <SecretRow icon={<KeyRoundIcon />} label="Password" stored={saved} placeholder="The account's password" onSave={(password) => save(() => setRedditAccountPassword(account.id, password))}>
          {stored}
        </SecretRow>
      ) : null}
      {kept === "email" ? (
        account.email ? (
          <PropertyBoxRow icon={<KeyRoundIcon />} label="Password" value={saved ? "Stored" : "None"} tone={saved ? "plain" : "empty"}>
            <div className="grid gap-2">
              {saved ? stored : null}
              <p className="text-sm text-muted-foreground">
                A YouTube channel signs in with its Google email, so this is the password of{" "}
                <Link to="/admin/anti-detect" search={{ section: "emails", open: account.email.id }} className={textLinkClassName}>
                  {account.email.address}
                </Link>
                {saved ? ". It is kept on that email, and changed there." : ". Save it on that email."}
              </p>
            </div>
          </PropertyBoxRow>
        ) : (
          <PropertyFact icon={<KeyRoundIcon />} label="Password" value="None" tone="empty" tip="A YouTube channel signs in with its Google email. Type that email on the Email line, and its password shows here." />
        )
      ) : null}
      <SecretRow
        icon={<SmartphoneIcon />}
        label="Authenticator"
        stored={account.twoFactor}
        placeholder="The letters, or the otpauth:// link"
        onSave={(secret) => save(() => setRedditAccountTwoFactor(account.id, secret))}
      />
      {account.twoFactor ? (
        <PropertyFact
          icon={<TimerIcon />}
          label="Code"
          value={<AuthenticatorCode id={account.id} read={loadRedditAccountCode} describeError={getRedditAccountsErrorMessage} />}
          tip="The same code an authenticator app shows. It is also beside the phone's screen when the account runs on a phone."
        />
      ) : null}
    </>
  )
}
