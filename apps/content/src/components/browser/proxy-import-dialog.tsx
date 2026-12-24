import * as React from "react"
import { format } from "date-fns"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DatePicker } from "@/components/ui/date-picker"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  getProxyErrorMessage,
  pasteProxies,
  testPasted,
  type ImportProblem,
  type PasteExtras,
} from "@/lib/api/browser/proxies"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Lines tested side by side in one request, so the progress line moves every few seconds. */
const TEST_BATCH = 5

/**
 * Pasting in a list of proxies, one per line.
 *
 * The good lines are saved and the bad ones are listed by line number with
 * what was wrong. The box is then left holding only the bad lines, so fixing
 * them and pressing Add again is the whole repair. A line already saved is
 * skipped and listed, never left in the box (part 51 of
 * `workspace/tasks/Features/10-proxy-quality.md`).
 *
 * The seller, cost and renewal day typed above the list go on every line
 * (part 52). **Test them first** tests each line before anything is saved,
 * finding the protocol of a line that names none, and saves only the lines
 * that answered (parts 49 and 50).
 */
export function ProxyImportDialog({
  open,
  onClose,
  onImported,
}: {
  open: boolean
  onClose: () => void
  onImported: () => Promise<void>
}) {
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const dirty = Boolean(text.trim())
  const [report, setReport] = React.useState<{ added: number; problems: ImportProblem[]; skipped: ImportProblem[] } | null>(null)
  const [seller, setSeller] = React.useState("")
  const [cost, setCost] = React.useState("")
  const [renewsOn, setRenewsOn] = React.useState("")
  const [progress, setProgress] = React.useState<string | null>(null)

  /** The three fields above the list, or a sentence saying which is wrong. */
  function extras(): PasteExtras | string {
    const typed = cost.replace(/[$,\s]/g, "")
    const monthlyCost = typed ? Number(typed) : null
    if (monthlyCost !== null && (!Number.isFinite(monthlyCost) || monthlyCost < 0 || monthlyCost > 100_000)) {
      return "The cost each has to be an amount from 0 to 100000."
    }
    return {
      ...(seller.trim() ? { seller: seller.trim() } : {}),
      ...(monthlyCost !== null ? { monthlyCost } : {}),
      ...(renewsOn ? { renewsOn } : {}),
    }
  }

  /**
   * Saves these lines, then leaves the box holding the ones that failed, with the testing's failures first.
   * `numbers` is each line's own number in the paste, when only some of its lines are being saved.
   */
  async function save(toSave: string, failed: ImportProblem[], failedText: string[], given: PasteExtras, numbers?: number[]) {
    const result = toSave.trim() ? await pasteProxies(toSave, given) : { added: 0, problems: [], skipped: [] }
    const lines = toSave.split(/\r?\n/)
    const inPaste = (problem: ImportProblem) => ({ ...problem, line: numbers?.[problem.line - 1] ?? problem.line })
    const problems = [...failed, ...result.problems.map(inPaste)].sort((a, b) => a.line - b.line)
    setReport({ ...result, problems, skipped: result.skipped.map(inPaste) })
    setText([...failedText, ...result.problems.map((problem) => lines[problem.line - 1] ?? "")].join("\n"))
    if (result.added) await onImported()
    if (!problems.length && !result.skipped.length) onClose()
  }

  async function run() {
    const given = extras()
    if (typeof given === "string") return showErrorToast(given)
    if (!text.trim()) return showErrorToast("There are no proxies in that paste.")
    setBusy(true)
    try {
      await save(text, [], [], given)
    } catch (error) {
      showErrorToast(getProxyErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function testFirst() {
    const given = extras()
    if (typeof given === "string") return showErrorToast(given)
    const filled = text
      .split(/\r?\n/)
      .map((line, index) => ({ line: index + 1, text: line.trim() }))
      .filter((line) => line.text)
    if (!filled.length) return showErrorToast("There are no proxies in that paste.")
    setBusy(true)
    try {
      const passed: string[] = []
      const passedLines: number[] = []
      const failed: ImportProblem[] = []
      const failedText: string[] = []
      for (let start = 0; start < filled.length; start += TEST_BATCH) {
        setProgress(`Testing ${Math.min(start + TEST_BATCH, filled.length)} of ${filled.length}`)
        const answers = await testPasted(filled.slice(start, start + TEST_BATCH))
        for (const answer of answers) {
          if (answer.ok && answer.text) {
            passed.push(answer.text)
            passedLines.push(answer.line)
          } else {
            failed.push({ line: answer.line, reason: answer.reason ?? "it did not answer" })
            failedText.push(filled.find((line) => line.line === answer.line)?.text ?? "")
          }
        }
      }
      setProgress(null)
      await save(passed.join("\n"), failed, failedText, given, passedLines)
    } catch (error) {
      showErrorToast(getProxyErrorMessage(error))
    } finally {
      setProgress(null)
      setBusy(false)
    }
  }

  return (
    <FormDialog open={open} dirty={dirty} busy={busy} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin">
          <DialogHeader>
            <DialogTitle>Paste in proxies</DialogTitle>
            <DialogDescription>
              One per line, as host:port, host:port:user:password, or
              socks5://user:password@host:port. Each one's kind is set from its
              network on its first test.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault()
              void run()
            }}
          >
            <DialogBody>
              <div className="grid gap-6">
                {report && (report.problems.length || report.skipped.length) ? (
                  <Card size="sm" aria-live="polite">
                    <CardHeader>
                      <CardTitle>
                        {report.added} added.
                        {report.problems.length ? ` ${report.problems.length} could not be.` : ""}
                        {report.skipped.length ? ` ${report.skipped.length} already saved.` : ""}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-1 text-sm">
                      {report.problems.map((problem) => (
                        <p key={`problem-${problem.line}`}>
                          Line {problem.line}: {problem.reason}.
                        </p>
                      ))}
                      {report.skipped.map((problem) => (
                        <p key={`skipped-${problem.line}`} className="text-muted-foreground">
                          Line {problem.line}: {problem.reason}.
                        </p>
                      ))}
                      {report.problems.length ? (
                        <p className="pt-2 text-muted-foreground">
                          The lines that could not be added are left in the box below. Fix them and add again.
                        </p>
                      ) : null}
                    </CardContent>
                  </Card>
                ) : null}
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>For every line</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4 sm:grid-cols-3">
                    <div className="grid gap-2">
                      <Label htmlFor="proxy-import-seller">Seller</Label>
                      <Input id="proxy-import-seller" value={seller} placeholder="Not said" onChange={(event) => setSeller(event.target.value)} />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="proxy-import-cost">Cost each a month ($)</Label>
                      <Input id="proxy-import-cost" inputMode="decimal" value={cost} placeholder="12.00" onChange={(event) => setCost(event.target.value)} />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="proxy-import-renews">Renews on</Label>
                      {/* The app's date picker, the same as New proxy's (Polish/13 Part 36). */}
                      <DatePicker
                        id="proxy-import-renews"
                        placeholder="Not set"
                        value={renewsOn ? new Date(`${renewsOn}T00:00:00`) : undefined}
                        onChange={(date) => setRenewsOn(date ? format(date, "yyyy-MM-dd") : "")}
                      />
                    </div>
                  </CardContent>
                </Card>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle>The list</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-2">
                    <Label htmlFor="proxy-import" className="sr-only">
                      Proxies, one per line
                    </Label>
                    <Textarea
                      id="proxy-import"
                      rows={8}
                      spellCheck={false}
                      className="font-mono text-xs"
                      value={text}
                      placeholder={"gate.example.com:8080:user:password\n198.51.100.10:3128"}
                      onChange={(event) => setText(event.target.value)}
                    />
                  </CardContent>
                </Card>
              </div>
            </DialogBody>
            <DialogFooter>
              {progress ? (
                <p className="mr-auto self-center text-sm text-muted-foreground" aria-live="polite">
                  {progress}
                </p>
              ) : null}
              <Button type="button" variant="outline" disabled={busy} onClick={requestClose}>
                Cancel
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void testFirst()}>
                {progress ? <Loader2Icon className="animate-spin" /> : null}
                Test them first
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && !progress ? <Loader2Icon className="animate-spin" /> : null}
                Add them
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </FormDialog>
  )
}
