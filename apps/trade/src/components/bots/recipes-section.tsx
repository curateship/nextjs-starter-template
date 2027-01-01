import * as React from "react"
import { Trash2Icon } from "lucide-react"

import { deleteAction, RECIPE_GOES, recipeActions } from "@/components/bots/bots-actions"
import type { BotsSectionProps } from "@/components/bots/bots-dashboard"
import { RecordMenu } from "@/components/bots/bots-record"
import { NewRecipe } from "@/components/bots/new-recipe"
import { RecipeSavedResults } from "@/components/bots/recipe-saved-results"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { RecipeEditor } from "@/components/recipes/recipe-editor"
import { RecipeOverviewPanel } from "@/components/recipes/recipe-overview-panel"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { TableCell } from "@/components/ui/table"
import {
  deleteRecipes,
  duplicateRecipe,
  getRecipeErrorMessage,
  renameRecipe,
  toRecipeListItem,
  type RecipeDetail,
  type RecipeListItem,
} from "@/lib/api/trade/recipes"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { formatDate } from "@/lib/format/format-time"
import { useRememberedTableSort } from "@/components/trade/use-remembered-table-sort"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What the route read for Recipes: the workspace's recipes, and the one opened on its canvas. */
export type RecipesLoaded = {
  view: "recipes"
  recipes: RecipeListItem[]
  opened: RecipeDetail | null
}

type Column = "name" | "status" | "steps" | "updated"

/** Every column Recipes sorts by, for the sort this browser remembers. */
const SORTS: readonly Column[] = ["name", "status", "steps", "updated"]

/** When each column joins, by the list's own width, so nothing is cut. Measured with long names and five-figure amounts. */
const SHOWS = {
  updated: "hidden @min-[680px]:table-cell",
  steps: "hidden @min-[790px]:table-cell",
}

const COLUMNS: TableHeaderColumn<Column>[] = [
  { key: "name", label: "Name", column: "main", className: "min-w-56" },
  { key: "status", label: "Status", column: "meta" },
  { key: "steps", label: "Steps", column: "meta", className: SHOWS.steps },
  { key: "updated", label: "Updated", column: "meta", className: SHOWS.updated },
]

/**
 * A recipe's name split at its dashes, drawn as the name and a chip per part
 * (Tyler, 11 Nov 2026: "revamp the recipes table design", after his drawing):
 * "Hyper Liquid - Large cap - DCA ladder" reads Hyper Liquid, then Large cap
 * and DCA ladder as chips.
 */
function nameParts(name: string): { name: string; chips: string[] } {
  const [first, ...rest] = name.split(" - ").map((part) => part.trim()).filter(Boolean)
  return { name: first ?? name, chips: rest }
}

/** The dot's colour for where a recipe's bot stands. */
const STATUS_DOT: Record<string, string> = {
  Running: "bg-emerald-500",
  Paused: "bg-amber-500",
  Stopping: "bg-amber-500",
  Stopped: "bg-muted-foreground",
}

/**
 * Where a recipe's bot stands: a dot and a word, on a grey pill once it has
 * run, then the day it stopped or where it runs, in grey.
 */
function RunStatus({ recipe }: { recipe: RecipeListItem }) {
  const run = recipe.run
  if (!run) {
    return (
      <span className="inline-flex items-center gap-2 px-2 text-muted-foreground">
        <span className="size-1.5 rounded-full bg-muted-foreground/40" aria-hidden />
        Never run
      </span>
    )
  }
  const after =
    run.status === "Stopped"
      ? run.stoppedAt
        ? formatDate(run.stoppedAt)
        : null
      : run.activeCount > 1
        ? `${run.activeCount} wallets`
        : run.walletLabel
  return (
    <span className="inline-flex items-center gap-3 whitespace-nowrap">
      <span className="inline-flex items-center gap-2 rounded-md bg-muted px-2 py-0.5 font-medium">
        <span className={cn("size-1.5 rounded-full", STATUS_DOT[run.status] ?? "bg-muted-foreground")} aria-hidden />
        {run.status}
      </span>
      {after ? <span className="hidden text-muted-foreground @md:inline">{after}</span> : null}
    </span>
  )
}

/** Switched-on recipes first, then paused, stopping, stopped, never run. */
function runRank(recipe: RecipeListItem) {
  return ({ Running: 0, Paused: 1, Stopping: 2, Stopped: 3 })[recipe.run?.status ?? "Stopped"] + (recipe.run ? 0 : 1)
}

/**
 * Recipes on the Bots dashboard: the workspace's trading plans. A line picked
 * shows the recipe's Last result and Parameters on the right, with Open canvas
 * in the footer, and the line's cog opens the canvas too (Tyler, 11 Nov 2026,
 * replacing 9 Nov's "clicking on the recipe should just go to the canvas").
 * Opened, the canvas fills the middle with its step list beside it; the right
 * panel holds the picked step's settings, or the same two cards with no step
 * picked. New recipe is the header's one New button, a dropdown holding the
 * name.
 */
export function RecipesSection({
  loaded,
  search,
  heading,
  headingEnd,
  frame,
  go,
  openElsewhere,
  onChanged,
  onCreated,
}: BotsSectionProps & { loaded: RecipesLoaded; onCreated: (recipe: RecipeDetail) => unknown }) {
  const [read, setRead] = React.useState({ from: loaded.recipes, recipes: loaded.recipes })
  if (read.from !== loaded.recipes) setRead({ from: loaded.recipes, recipes: loaded.recipes })
  const recipes = read.recipes
  const setRecipes = (change: (current: RecipeListItem[]) => RecipeListItem[]) =>
    setRead((was) => ({ from: was.from, recipes: change(was.recipes) }))
  const [massOn, setMassOn] = React.useState(false)
  const [ticked, setTicked] = React.useState<Set<string>>(() => new Set())
  const rowActions = useRowActions()
  const [duplicating, setDuplicating] = React.useState<string | null>(null)
  const [rowMenu, setRowMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const { sort, direction, toggleSort, resetSort } = useRememberedTableSort<Column>(
    "bots-recipes",
    SORTS,
    "status",
    "asc",
    (column) => (column === "updated" ? "desc" : "asc")
  )

  const query = (search.q ?? "").trim().toLowerCase()
  const sorted = React.useMemo(() => {
    const way = direction === "asc" ? 1 : -1
    return recipes
      .filter(
        (recipe) =>
          !query || recipe.name.toLowerCase().includes(query) || recipe.summary.toLowerCase().includes(query)
      )
      .sort((left, right) => {
        if (sort === "status") return way * (runRank(left) - runRank(right) || left.name.localeCompare(right.name))
        if (sort === "name") return way * left.name.localeCompare(right.name)
        if (sort === "steps") return way * (left.nodeCount - right.nodeCount || left.name.localeCompare(right.name))
        return way * left.updated_at.localeCompare(right.updated_at)
      })
  }, [recipes, query, sort, direction])

  const ids = sorted.map((recipe) => recipe.id)
  const openId = search.open
  const chosen = recipes.filter((recipe) => ticked.has(recipe.id) && ids.includes(recipe.id))

  const rename = async (recipe: RecipeListItem, name: string) => {
    if (!name) {
      showErrorToast("Recipe name is required.")
      return
    }
    try {
      const saved = await renameRecipe(recipe.id, name)
      setRecipes((current) =>
        current.map((one) => (one.id === saved.id ? { ...toRecipeListItem(saved), run: one.run } : one))
      )
    } catch (error) {
      showErrorToast(getRecipeErrorMessage(error))
    }
  }

  const duplicate = async (recipe: RecipeListItem) => {
    if (duplicating) return
    setDuplicating(recipe.id)
    try {
      const copied = await duplicateRecipe(recipe.id)
      // Under the one it came from, and picked, so the copy is where you are
      // looking rather than wherever the list happens to start.
      setRecipes((current) => {
        const at = current.findIndex((one) => one.id === recipe.id)
        const next = [...current]
        next.splice(at + 1, 0, toRecipeListItem(copied))
        return next
      })
      onChanged()
      go({ view: "recipes", open: copied.id, q: search.q })
    } catch (error) {
      showErrorToast(getRecipeErrorMessage(error))
    } finally {
      setDuplicating(null)
    }
  }

  const remove = async (targets: RecipeListItem[]) => {
    try {
      const gone = new Set(targets.map((recipe) => recipe.id))
      const { count } = await deleteRecipes([...gone])
      setRecipes((current) => current.filter((recipe) => !gone.has(recipe.id)))
      setTicked(new Set())
      onChanged()
      if (count < gone.size) {
        showErrorToast(describeBulkResult({ done: count, kept: gone.size - count, one: "recipe", many: "recipes", verb: "deleted" }))
      }
      // The picked or opened recipe went: the first row opens in its place.
      if (openId && gone.has(openId)) go({ view: "recipes", q: search.q })
    } catch (error) {
      // A recipe with a live run cannot be deleted; the server says which.
      showErrorToast(getRecipeErrorMessage(error))
    }
  }

  const actionsOf = (recipe: RecipeListItem, onOpenCanvas?: () => void) =>
    recipeActions({
      name: recipe.name,
      busy: duplicating !== null,
      onOpenCanvas,
      onDuplicate: () => void duplicate(recipe),
      onDelete: () => remove([recipe]),
    })
  const openCanvas = (recipeId: string, node?: string) =>
    go({ view: "recipes", open: recipeId, full: true, q: search.q, node }, { push: true })

  const menuFor = (recipe: RecipeListItem) => (
    <RecordMenu
      label="Recipe menu"
      name={{ value: recipe.name, onCommit: (name) => void rename(recipe, name) }}
      actions={actionsOf(recipe)}
      start={rowActions.start}
      tabs={[
        {
          value: "saved-results",
          label: "Saved results",
          content: (close) => (
            <RecipeSavedResults
              recipeId={recipe.id}
              onOpen={(runId) => {
                close()
                openElsewhere("backtests", runId)
              }}
            />
          ),
        },
      ]}
    />
  )

  const windows = (
    <>
      {rowActions.asked}
      {rowMenu ? (
        <CrmRowMenu
          at={rowMenu}
          massSelect={{
            on: massOn,
            onToggle: () => {
              setMassOn(!massOn)
              setTicked(massOn ? new Set() : new Set([rowMenu.id]))
            },
          }}
          items={(() => {
            const recipe = recipes.find((one) => one.id === rowMenu.id)
            return recipe ? rowActions.items(actionsOf(recipe, () => openCanvas(recipe.id))) : []
          })()}
          onClose={() => setRowMenu(null)}
        />
      ) : null}
    </>
  )

  if (search.full && loaded.opened && loaded.opened.id === openId) {
    const opened = loaded.opened
    const listed = recipes.find((recipe) => recipe.id === opened.id)
    return (
      <RecipeEditor
        key={opened.id}
        initial={opened}
        node={search.node}
        onNode={(node) => go({ ...search, node: node ?? undefined })}
        heading={headingEnd}
        menu={listed ? menuFor(listed) : null}
        onBack={() => go({ view: "recipes", open: opened.id, q: search.q }, { push: true })}
        onOpenBacktest={(runId) => openElsewhere("backtests", runId)}
        frame={(panels) => frame({ ...panels, ids, openId, windows })}
      />
    )
  }

  const header = (
    <CrmListHeader
      tabs={heading}
      // The button that reopens a shut right panel, last in the header.
      end={headingEnd}
      selected={
        chosen.length ? (
          <SelectedMenu
            count={chosen.length}
            onClear={() => setTicked(new Set())}
            pages={{}}
            main={(menu) => (
              <SelectedMenuRow
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  menu.close()
                  rowActions.start(
                    deleteAction({
                      title: chosen.length === 1 ? `Delete ${chosen[0].name}?` : `Delete ${chosen.length} recipes?`,
                      description: RECIPE_GOES,
                      onDelete: () => remove(chosen),
                    })
                  )
                }}
              >
                <Trash2Icon className="size-4" />
                Delete
              </SelectedMenuRow>
            )}
          />
        ) : null
      }
      primary={<NewRecipe onCreated={onCreated} />}
      menuLabel="More for recipes"
      search={{
        name: "recipes-search",
        label: "Search recipes",
        placeholder: "Search recipes",
        value: search.q ?? "",
        onChange: (q) => go({ ...search, q: q || undefined }),
      }}
      massSelect={{
        on: massOn,
        onToggle: () => {
          setMassOn(!massOn)
          setTicked(new Set())
        },
      }}
    />
  )

  const allTicked = ids.length > 0 && ids.every((id) => ticked.has(id))
  const table = (
    <CrmTable<Column>
      name="bots-recipes"
      columns={COLUMNS}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      onSortReset={resetSort}
      listKey={JSON.stringify([query, sort, direction])}
      select={
        massOn
          ? {
              noun: "recipes",
              disabled: ids.length === 0,
              checked: allTicked ? true : ids.some((id) => ticked.has(id)) ? "indeterminate" : false,
              onToggle: () => setTicked(allTicked ? new Set() : new Set(ids)),
            }
          : null
      }
      empty={
        sorted.length > 0 ? null : query ? (
          <span className="grid justify-items-center gap-2 whitespace-normal">
            {`No recipes match "${search.q}".`}
            <Button type="button" variant="outline" size="sm" onClick={() => go({ view: "recipes" })}>
              Clear filters
            </Button>
          </span>
        ) : (
          <span className="grid justify-items-center gap-2 whitespace-normal">
            No recipes yet.
            <NewRecipe onCreated={onCreated} />
          </span>
        )
      }
    >
      {sorted.map((recipe) => (
        <CrmTableRow
          key={recipe.id}
          open={recipe.id === openId}
          label={recipe.name}
          tick={
            massOn
              ? {
                  shown: true,
                  ticked: ticked.has(recipe.id),
                  onToggle: () =>
                    setTicked((current) => {
                      const next = new Set(current)
                      if (next.has(recipe.id)) next.delete(recipe.id)
                      else next.add(recipe.id)
                      return next
                    }),
                }
              : null
          }
          // A press opens the recipe on its canvas; the cog shows its Last
          // result and Parameters on the right (Tyler, 14 Nov 2026: "clicking
          // on the table item should always lead to another dashboard (if
          // there is one) and the cog icon should always open up the right
          // panel"). Until then the cog opened the canvas (11 Nov 2026).
          onOpen={() => go({ view: "recipes", open: recipe.id, full: true, q: search.q }, { push: true })}
          cog={{
            label: `Show ${recipe.name} on the right`,
            onPress: () => go({ view: "recipes", open: recipe.id, q: search.q }),
          }}
          onDelete={() => rowActions.start(actionsOf(recipe).at(-1)!)}
          onRightClick={(x, y) => setRowMenu({ id: recipe.id, x, y })}
        >
          <MainCell name={nameParts(recipe.name).name}>
            {nameParts(recipe.name).chips.map((chip) => (
              <Chip key={chip} muted className="bg-muted/60">
                {chip}
              </Chip>
            ))}
            {recipe.isValid ? null : <Chip muted>Draft</Chip>}
          </MainCell>
          <TableCell column="meta">
            <RunStatus recipe={recipe} />
          </TableCell>
          <TableCell column="meta" className={SHOWS.steps}>
            <span className="inline-flex min-w-6 items-center justify-center rounded-md border bg-muted px-1.5 font-mono text-xs tabular-nums">
              {recipe.nodeCount}
            </span>
            <span className="ml-2 text-muted-foreground">{recipe.nodeCount === 1 ? "step" : "steps"}</span>
          </TableCell>
          <TableCell column="meta" className={SHOWS.updated}>
            {formatDate(recipe.updated_at)}
          </TableCell>
        </CrmTableRow>
      ))}
    </CrmTable>
  )

  // The line picked shows its Last result and Parameters on the right, with
  // Open canvas in the footer, as a picked backtest shows its Result.
  const picked = loaded.opened && loaded.opened.id === openId ? loaded.opened : null
  const pickedRow = picked ? recipes.find((recipe) => recipe.id === picked.id) : undefined
  const right = picked
    ? {
        label: "Recipe",
        content: (
          <RecipeOverviewPanel
            key={picked.id}
            recipeId={picked.id}
            graph={picked.graph}
            record={
              pickedRow
                ? {
                    row: pickedRow,
                    status: <RunStatus recipe={pickedRow} />,
                    actions: actionsOf(pickedRow, () => openCanvas(pickedRow.id)),
                    onRename: (name) => void rename(pickedRow, name),
                  }
                : undefined
            }
            onPickStep={(nodeId) => openCanvas(picked.id, nodeId)}
            onOpenBacktest={(runId) => openElsewhere("backtests", runId)}
          />
        ),
      }
    : undefined

  return frame({ header, middle: table, right, ids, openId, windows })
}
