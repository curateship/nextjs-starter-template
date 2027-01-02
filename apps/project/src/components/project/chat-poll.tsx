import * as React from "react"
import { CheckIcon, PlusIcon, XIcon } from "lucide-react"

import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { sendChatPoll, voteOnChatPoll, type ChatPoll } from "@/lib/api/project/chat"
import { plural } from "@/lib/format/plural"
import { namesLine } from "@/lib/project/names-line"
import { LIMITS } from "@/lib/project/rules"
import { cn } from "@/lib/utils"
import { focusRing } from "@/lib/layout/focus-ring"

type Change = (work: () => Promise<unknown>) => Promise<boolean>

/**
 * A poll's choices under its question. Each person picks one; picking another
 * moves the vote, and picking mine again takes it back. Each choice shows its
 * count, and hovering it says who picked it, as reactions do (Tyler, 13 Oct
 * 2026). A vote tells nobody.
 */
export function PollChoices({
  commentId,
  poll,
  readOnly,
  change,
}: {
  commentId: string
  poll: ChatPoll
  readOnly: boolean
  change: Change
}) {
  const [busy, setBusy] = React.useState(false)

  async function vote(choice: number | null) {
    if (busy) return
    setBusy(true)
    await change(() => voteOnChatPoll({ commentId, choice }))
    setBusy(false)
  }

  return (
    <div className="grid gap-1.5">
      <ul className="grid gap-1" aria-label="Poll choices">
        {poll.choices.map((choice, index) => {
          const share = poll.voters ? Math.round((choice.people.length / poll.voters) * 100) : 0
          const who = choice.people.length ? namesLine(choice.people) : "Nobody yet"
          return (
            <li key={index}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-pressed={choice.mine}
                    aria-label={`${choice.text}: ${choice.people.length} ${plural(choice.people.length, "vote")}${choice.mine ? ", your pick" : ""}`}
                    disabled={readOnly || busy}
                    onClick={() => void vote(choice.mine ? null : index)}
                    className={cn(
                      "relative flex h-8 w-full max-w-md items-center gap-2 overflow-hidden rounded-md border px-2 text-left text-sm",
                      "hover:bg-accent/40 disabled:cursor-default disabled:hover:bg-transparent",
                      focusRing,
                      choice.mine && "border-primary"
                    )}
                  >
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-primary/10"
                      style={{ width: `${share}%` }}
                    />
                    <span className="relative flex size-4 shrink-0 items-center justify-center">
                      {choice.mine ? <CheckIcon className="size-4 text-primary" aria-hidden /> : null}
                    </span>
                    <span className="relative min-w-0 flex-1 truncate">{choice.text}</span>
                    <span className="relative shrink-0 text-xs text-muted-foreground">{choice.people.length}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{who}</TooltipContent>
              </Tooltip>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        {poll.voters
          ? `${poll.voters} ${plural(poll.voters, "person", "people")} voted`
          : readOnly
            ? "Nobody voted."
            : "Nobody has voted yet. Pick one."}
      </p>
    </div>
  )
}

const FIRST_CHOICES = ["", ""]

/** "New poll": a question and 2 to 6 choices, sent into the project's chat. */
export function PollView({ projectId, change, back, onLeave, onClose }: ActionView & { projectId: string; change: Change }) {
  const [question, setQuestion] = React.useState("")
  const [choices, setChoices] = React.useState(FIRST_CHOICES)
  /** Why the question and each choice can't go yet, by its place. */
  const [wrong, setWrong] = React.useState<{ question?: string; choices: Record<number, string> }>({ choices: {} })
  const [busy, setBusy] = React.useState(false)

  async function send() {
    const asked = question.trim()
    const filled = choices.map((choice) => choice.trim())
    const lower = filled.map((choice) => choice.toLowerCase())
    const bad = Object.fromEntries(
      filled.flatMap((choice, index) =>
        !choice
          ? [[index, filled.length > LIMITS.pollChoicesMin ? "Write this choice, or take it out." : "Write this choice."]]
          : lower.indexOf(lower[index]) !== index
            ? [[index, "This choice is already there."]]
            : []
      )
    )
    if (!asked || Object.keys(bad).length) {
      setWrong({ question: asked ? undefined : "Write the question first.", choices: bad })
      return
    }
    setBusy(true)
    const ok = await change(() => sendChatPoll({ projectId, question: asked, choices: filled }))
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <DropdownView
      back={back}
      title="New poll"
      tip="Everyone on the project picks one choice, and can see who picked what."
      dirty={Boolean(question.trim() || choices.some((choice) => choice.trim()))}
      busy={busy}
      onLeave={onLeave}
      onSubmit={() => void send()}
      footer={<FormButtons submitLabel="Send poll" busy={busy} onCancel={onLeave} />}
    >
      <div className="grid gap-4">
        <PollField id="poll-question" label="What are you asking?" wrong={wrong.question}>
          <Input
            id="poll-question"
            value={question}
            maxLength={LIMITS.pollQuestion}
            autoFocus
            aria-invalid={Boolean(wrong.question) || undefined}
            onChange={(event) => {
              setQuestion(event.target.value)
              setWrong((current) => ({ ...current, question: undefined }))
            }}
          />
        </PollField>
        {choices.map((choice, index) => (
          <PollField key={index} id={`poll-choice-${index}`} label={`Choice ${index + 1}`} wrong={wrong.choices[index]}>
            <div className="flex items-center gap-2">
              <Input
                id={`poll-choice-${index}`}
                value={choice}
                maxLength={LIMITS.pollChoice}
                aria-invalid={Boolean(wrong.choices[index]) || undefined}
                onChange={(event) => {
                  const text = event.target.value
                  setChoices((current) => current.map((old, at) => (at === index ? text : old)))
                  setWrong(({ question: asked, choices: { [index]: _fixed, ...rest } }) => ({ question: asked, choices: rest }))
                }}
              />
              {choices.length > LIMITS.pollChoicesMin ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Take out choice ${index + 1}`}
                  onClick={() => {
                    setChoices((current) => current.filter((_, at) => at !== index))
                    setWrong((current) => ({ ...current, choices: {} }))
                  }}
                >
                  <XIcon className="size-4" />
                </Button>
              ) : null}
            </div>
          </PollField>
        ))}
        {choices.length < LIMITS.pollChoicesMax ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={() => setChoices((current) => [...current, ""])}
          >
            <PlusIcon className="size-4" />
            Add a choice
          </Button>
        ) : null}
      </div>
    </DropdownView>
  )
}

function PollField({ id, label, wrong, children }: { id: string; label: string; wrong?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {wrong ? (
        <p role="alert" className="text-sm text-destructive">
          {wrong}
        </p>
      ) : null}
    </div>
  )
}
