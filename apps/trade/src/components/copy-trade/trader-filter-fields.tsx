import * as React from "react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  readStyles,
  TRADER_LIST_LABELS,
  TRADER_LISTS,
  TRADER_SHOW_LABELS,
  TRADER_SHOWS,
  traderListOf,
  type TraderFilters,
} from "@/lib/copy-trade/filters"
import {
  DEFAULT_TRADER_PERIOD,
  TRADER_PERIOD_LABELS,
  TRADER_PERIODS,
  type TraderRules,
} from "@/lib/copy-trade/rules"
import { STYLE_KEYS, styleLabel } from "@/lib/copy-trade/style-labels"
import type { TraderFolder } from "@/lib/copy-trade/trader"

/** A Select can't hold an empty value, so "no filter" has a word of its own. */
const ANY = "any"

/**
 * The Traders table's filters, one row each. Filter's dropdown, a saved view's
 * Edit view and a new scan all draw these, so a filter is set the same way
 * everywhere.
 */
export function TraderFilterFields({
  filters,
  folders,
  rules,
  withList = false,
  onChange,
}: {
  filters: TraderFilters
  folders: readonly TraderFolder[]
  rules: TraderRules
  /** A row for the tab, where the tabs themselves are out of reach: a saved view being edited. */
  withList?: boolean
  onChange: (change: Partial<TraderFilters>) => void
}) {
  const id = React.useId()
  const styles = readStyles(filters.style)
  return (
    <>
      <FilterRow id={`${id}-period`} label="Period">
        <Select
          value={filters.period ?? DEFAULT_TRADER_PERIOD}
          onValueChange={(value) => onChange({ period: TRADER_PERIODS.find((period) => period === value) })}
        >
          <SelectTrigger id={`${id}-period`} className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRADER_PERIODS.map((period) => (
              <SelectItem key={period} value={period}>
                {TRADER_PERIOD_LABELS[period]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      {withList ? (
        <FilterRow id={`${id}-list`} label="Tab">
          <Select
            value={traderListOf(filters)}
            onValueChange={(value) => onChange({ list: TRADER_LISTS.find((list) => list === value) })}
          >
            <SelectTrigger id={`${id}-list`} className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TRADER_LISTS.map((list) => (
                <SelectItem key={list} value={list}>
                  {TRADER_LIST_LABELS[list]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterRow>
      ) : null}
      <FilterRow id={`${id}-show`} label="Show">
        <Select
          value={filters.show ?? ANY}
          onValueChange={(value) => onChange({ show: TRADER_SHOWS.find((show) => show === value) })}
        >
          <SelectTrigger id={`${id}-show`} className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Everybody in this tab</SelectItem>
            {TRADER_SHOWS.map((show) => (
              <SelectItem key={show} value={show}>
                {TRADER_SHOW_LABELS[show]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterRow>
      {folders.length ? (
        <FilterRow id={`${id}-folder`} label="Folder">
          <Select
            value={folders.some((folder) => folder.id === filters.folder) ? filters.folder : ANY}
            onValueChange={(value) => onChange({ folder: value === ANY ? undefined : value })}
          >
            <SelectTrigger id={`${id}-folder`} className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any folder</SelectItem>
              {folders.map((folder) => (
                <SelectItem key={folder.id} value={folder.id}>
                  {folder.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterRow>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <NumberFilter
          id={`${id}-win`}
          label="Win rate from"
          placeholder="65 of 100"
          most={100}
          value={filters.win}
          onChange={(win) => onChange({ win })}
        />
        <NumberFilter
          id={`${id}-trades`}
          label="Trades from"
          placeholder="200"
          most={100_000}
          value={filters.trades}
          onChange={(trades) => onChange({ trades })}
        />
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Style</legend>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {STYLE_KEYS.map((key) => (
            <Label key={key} className="flex items-center gap-2 text-sm font-normal">
              <Checkbox
                checked={styles.includes(key)}
                onCheckedChange={(on) => {
                  const next = on === true ? [...styles, key] : styles.filter((other) => other !== key)
                  onChange({ style: next.length ? next.join(",") : undefined })
                }}
              />
              {styleLabel(key, rules)}
            </Label>
          ))}
        </div>
      </fieldset>
    </>
  )
}

/** A whole number that filters once the box is left or Enter is pressed. Anything unreadable goes back. */
function NumberFilter({
  id,
  label,
  placeholder,
  most,
  value,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  most: number
  value: number | undefined
  onChange: (value: number | undefined) => void
}) {
  const saved = value === undefined ? "" : String(value)
  const [text, setText] = useSyncedDraft(saved)
  const commit = () => {
    const typed = Number(text)
    if (text.trim() === "") return value === undefined ? undefined : onChange(undefined)
    if (!Number.isInteger(typed) || typed < 1 || typed > most) return setText(saved)
    if (typed !== value) onChange(typed)
  }
  return (
    <FilterRow id={id} label={label}>
      <Input
        id={id}
        className="h-8"
        inputMode="numeric"
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return
          event.preventDefault()
          commit()
        }}
      />
    </FilterRow>
  )
}
