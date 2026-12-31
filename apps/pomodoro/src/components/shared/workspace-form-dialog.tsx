"use client"

import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { FormDropdown, FormSection } from "@/components/shared/clicked-dropdown"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  createWorkspace,
  getWorkspaceErrorMessage,
  updateWorkspace,
  type WorkspaceItem,
  type WorkspaceCopyChoice,
} from "@/lib/api/people/workspaces"
import { workspaceWord } from "@/lib/app-options"
import { iconMeta, renderShellIcon, type IconKey } from "@/lib/custom-shell"
import {
  customDomainProblem,
  subdomainProblem,
  workspaceAddress,
} from "@/lib/workspaces/addresses"
import {
  WORKSPACE_STATUSES,
  type WorkspaceStatus,
} from "@/lib/workspaces/status"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { useAsyncAction } from "@/lib/hooks/use-async-action"

/** What the picker starts on before anything is chosen. */
const defaultIcon = "briefcaseBusiness" satisfies IconKey

type WorkspaceDraft = {
  name: string
  icon: IconKey
  subdomain: string
  customDomain: string
  status: WorkspaceStatus
  copySourceId: string
  copyChoices: string[]
}

function draftFor(workspace: WorkspaceItem | null): WorkspaceDraft {
  return workspace
    ? {
        name: workspace.name,
        icon: workspace.icon,
        subdomain: workspace.subdomain,
        customDomain: workspace.customDomain,
        status: workspace.status,
        copySourceId: "blank",
        copyChoices: [],
      }
    : {
        name: "",
        icon: defaultIcon,
        subdomain: "",
        customDomain: "",
        status: "active",
        copySourceId: "blank",
        copyChoices: [],
      }
}

const STATUS_LABELS: Record<WorkspaceStatus, string> = {
  active: "Live",
  draft: "Draft - answers, but not announced",
  inactive: "Switched off - answers nothing",
}

/**
 * The one form for making or renaming a workspace, in a dropdown hung from
 * whatever opened it.
 *
 * Both ways in — the sidebar switcher's "New workspace" and the Workspaces
 * page toolbar — open this, so the two are the same form rather than two
 * lookalikes that drift apart. It owns the typing, the save and the messages;
 * a caller only says whether it is open and, when editing, which workspace.
 */
export function WorkspaceFormDialog({
  open,
  editing = null,
  baseDomain = "",
  availableWorkspaces = [],
  copyChoices = [],
  onClose,
}: {
  open: boolean
  /** The workspace being renamed, or null to make a new one. */
  editing?: WorkspaceItem | null
  /**
   * The domain workspaces hang off, for showing what the address will answer
   * on. Empty on an app that serves one site, which is most of them.
   */
  baseDomain?: string
  /** Workspaces the signed-in person may use as a starting point. */
  availableWorkspaces?: WorkspaceItem[]
  /** Optional app-owned content choices for a copied workspace. */
  copyChoices?: WorkspaceCopyChoice[]
  onClose: () => void
}) {
  const router = useRouter()
  // Read here rather than at the top of the module: an app's options file can
  // import its way back to this one.
  const word = workspaceWord()
  const [draft, setDraft] = React.useState<WorkspaceDraft>(() =>
    draftFor(editing)
  )
  const [run, saving] = useAsyncAction(getWorkspaceErrorMessage)
  const [nameInvalid, setNameInvalid] = React.useState(false)
  const fieldId = React.useId()
  const nameId = `${fieldId}-name`
  const iconId = `${fieldId}-icon`
  const subdomainId = `${fieldId}-subdomain`
  const domainId = `${fieldId}-domain`
  const statusId = `${fieldId}-status`
  const copySourceId = `${fieldId}-copy-source`

  // Opening is a fresh start: the window shows the workspace it was just
  // handed, never whatever the last one it opened for was left holding.
  const [wasOpen, setWasOpen] = React.useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (open) {
      setDraft(draftFor(editing))
      setNameInvalid(false)
    }
  }

  // A failure from somewhere else never expires on its own, so clear it as the
  // window opens rather than leaving a stale red toast over a fresh form.
  React.useEffect(() => {
    if (open) dismissErrorToast()
  }, [open])

  const opened = draftFor(editing)
  const dirty =
    draft.name !== opened.name ||
    draft.icon !== opened.icon ||
    draft.subdomain !== opened.subdomain ||
    draft.customDomain !== opened.customDomain ||
    draft.status !== opened.status ||
    draft.copySourceId !== opened.copySourceId ||
    draft.copyChoices.length > 0

  // Said as it is typed, so a refusal never waits for a save. The server checks
  // the same rules again — this half is a courtesy, not the gate.
  const addressProblem = draft.subdomain.trim()
    ? subdomainProblem(draft.subdomain)
    : null
  const domainProblem = customDomainProblem(draft.customDomain)

  async function save() {
    const name = draft.name.trim()
    if (!name) {
      setNameInvalid(true)
      showErrorToast(
        `Add a ${word.one} name. Settings can't be saved without one.`
      )
      return
    }

    setNameInvalid(false)
    await run(async () => {
      const address = {
        subdomain: draft.subdomain,
        customDomain: draft.customDomain,
        status: draft.status,
      }
      if (editing) {
        await updateWorkspace(editing.id, name, draft.icon, address)
      } else {
        await createWorkspace(
          name,
          draft.icon,
          address,
          draft.copySourceId === "blank"
            ? undefined
            : {
                workspaceId: draft.copySourceId,
                choices: draft.copyChoices,
              }
        )
      }
      await router.invalidate()
      onClose()
    })
  }

  return (
    <FormDropdown
      open={open}
      title={editing ? `Edit ${word.one}` : `New ${word.one}`}
      tip={`Choose the name and icon shown in the ${word.one} switcher.`}
      dirty={dirty}
      busy={saving}
      submitLabel={editing ? "Save changes" : `Create ${word.one}`}
      onSubmit={() => void save()}
      onClose={onClose}
    >
              <div className="grid gap-4">
                    <div className="grid gap-2">
                      <FieldLabel
                        htmlFor={iconId}
                        hint="Sits next to the name in the left menu's switcher. The logo from Settings → General shows instead, once one is uploaded."
                      >
                        Icon
                      </FieldLabel>
                      <Select
                        value={draft.icon}
                        disabled={saving}
                        onValueChange={(value) =>
                          setDraft((current) => ({
                            ...current,
                            icon: value as IconKey,
                          }))
                        }
                      >
                        <SelectTrigger id={iconId} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(iconMeta).map(([icon, meta]) => (
                            <SelectItem key={icon} value={icon}>
                              {renderShellIcon(icon as IconKey)}
                              {meta.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <FieldLabel
                        htmlFor={nameId}
                        hint={`What this ${word.one} is called everywhere in the app.`}
                      >
                        Name
                      </FieldLabel>
                      <Input
                        id={nameId}
                        autoFocus={!editing}
                        value={draft.name}
                        disabled={saving}
                        aria-invalid={nameInvalid || undefined}
                        onChange={(event) => {
                          // Drop the red ring the moment the field is answered,
                          // rather than leaving it on a field that now has a name.
                          if (event.target.value.trim()) setNameInvalid(false)
                          setDraft((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }}
                      />
                    </div>
                  </div>

              {!editing ? (
                <FormSection
                  title="Starting point"
                  tip="Copies site settings and written pages. Contacts, segments, broadcasts, members, traffic, announcements, automations, media-library records and billing never copy."
                >
                    <div className="grid gap-2">
                      <FieldLabel htmlFor={copySourceId}>Start from</FieldLabel>
                      <Select
                        value={draft.copySourceId}
                        disabled={saving}
                        onValueChange={(value) => {
                          const source = availableWorkspaces.find(
                            (workspace) => workspace.id === value
                          )
                          setDraft((current) => ({
                            ...current,
                            copySourceId: value,
                            copyChoices: [],
                            icon: source?.icon ?? defaultIcon,
                            status: source ? "draft" : "active",
                          }))
                        }}
                      >
                        <SelectTrigger
                          id={copySourceId}
                          className="w-full"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="blank">Blank</SelectItem>
                          {availableWorkspaces.map((workspace) => (
                            <SelectItem key={workspace.id} value={workspace.id}>
                              {workspace.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {draft.copySourceId !== "blank"
                      ? copyChoices.map((choice) => {
                          const checked = draft.copyChoices.includes(choice.key)
                          const choiceId = `${fieldId}-copy-${choice.key}`
                          return (
                            <div
                              key={choice.key}
                              className="flex items-center gap-2"
                            >
                              <Checkbox
                                id={choiceId}
                                checked={checked}
                                disabled={saving}
                                onCheckedChange={(next) =>
                                  setDraft((current) => ({
                                    ...current,
                                    copyChoices: next
                                      ? [...current.copyChoices, choice.key]
                                      : current.copyChoices.filter(
                                          (key) => key !== choice.key
                                        ),
                                  }))
                                }
                              />
                              <label htmlFor={choiceId} className="text-sm">
                                {choice.label}
                              </label>
                            </div>
                          )
                        })
                      : null}
                  </FormSection>
              ) : null}

              <FormSection
                title="Where it answers"
                tip="Only used when this deployment serves more than one site. Leave it alone otherwise."
              >
                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor={subdomainId}
                      hint="Lowercase letters, numbers and hyphens. This is the part in front of the base domain."
                    >
                      Address
                    </FieldLabel>
                    <Input
                      id={subdomainId}
                      value={draft.subdomain}
                      placeholder="alpha"
                      disabled={saving}
                      aria-invalid={addressProblem ? true : undefined}
                      aria-describedby={`${subdomainId}-note`}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          subdomain: event.target.value,
                        }))
                      }
                    />
                    <p
                      id={`${subdomainId}-note`}
                      className={
                        addressProblem
                          ? "text-xs text-destructive"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {addressProblem ??
                        (baseDomain
                          ? workspaceAddress(
                              draft.subdomain,
                              baseDomain,
                              `your-${word.one}`
                            )
                          : "No base domain is configured, so this is not reachable yet.")}
                    </p>
                  </div>

                  <div className="grid gap-2">
                    <FieldLabel
                      htmlFor={domainId}
                      hint="Optional. Point this domain at this server yourself. Nothing here is checked or set up automatically."
                    >
                      Its own domain
                    </FieldLabel>
                    <Input
                      id={domainId}
                      value={draft.customDomain}
                      placeholder="joes-diner.com"
                      disabled={saving}
                      aria-invalid={domainProblem ? true : undefined}
                      aria-describedby={`${domainId}-note`}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          customDomain: event.target.value,
                        }))
                      }
                    />
                    <p
                      id={`${domainId}-note`}
                      className={
                        domainProblem
                          ? "text-xs text-destructive"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {domainProblem ?? "When set, this wins over the address above."}
                    </p>
                  </div>

                  <div className="grid gap-2">
                    <FieldLabel htmlFor={statusId}>State</FieldLabel>
                    <Select
                      value={draft.status}
                      disabled={saving || draft.copySourceId !== "blank"}
                      onValueChange={(value) =>
                        setDraft((current) => ({
                          ...current,
                          status: value as WorkspaceStatus,
                        }))
                      }
                    >
                      <SelectTrigger id={statusId} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WORKSPACE_STATUSES.map((choice) => (
                          <SelectItem key={choice} value={choice}>
                            {STATUS_LABELS[choice]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </FormSection>
                </FormDropdown>
  )
}
