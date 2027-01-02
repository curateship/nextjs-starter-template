import * as React from "react"

import type { RowMenuItem } from "@/components/crm/crm-row"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A record's actions done from its row: the right-click menu, the bin and the
 * row's own icons take the same `RecordAction`s its footer does, so the two
 * never offer different things (Tyler's polish pick, 31 Dec 2026). What an
 * action asks first hangs from the row's button, or from where the right-click
 * was. `asked` is drawn once beside the list.
 */
export function useRowActions() {
  const [asking, setAsking] = React.useState<{ action: RecordAction; nth: number } | null>(null)
  const opened = React.useRef(0)

  const start = async (action: RecordAction) => {
    if (action.refusal) return showErrorToast(action.refusal)
    // A menu's row is no link, so a page outside the app is opened for it.
    if (action.href) return void window.open(action.href, "_blank", "noopener,noreferrer")
    if (action.act) return action.act()
    if (action.before && !(await action.before())) return
    setAsking({ action, nth: ++opened.current })
  }

  const items = (actions: RecordAction[]): RowMenuItem[] =>
    actions.map((action) => ({
      label: action.label,
      icon: <action.icon className="size-4" />,
      destructive: action.destructive,
      onSelect: () => void start(action),
    }))

  const view = asking?.action.view
  return {
    start: (action: RecordAction) => void start(action),
    items,
    asked: view ? (
      <ViewDropdown
        key={asking.nth}
        label={asking.action.label}
        width={asking.action.width}
        view={view}
        onClose={() => setAsking((now) => (now?.nth === asking.nth ? null : now))}
      />
    ) : null,
  }
}
