import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import type { TraderSort } from "@/lib/copy-trade/filters"

/**
 * The Traders table's columns, in the order the site starts with. The ⋮ in the
 * headings hides and moves them. As the middle narrows, Folder drops out
 * first, then Style, Account size, Worst stretch and Made, then the rest.
 *
 * `className` is how wide the middle has to be for a column to show. Each
 * width is the columns before it added up, measured in Chromium on 1 Jan 2027
 * with the name at 224px, so a row's star and cog always fit.
 */
export const TRADER_COLUMNS: TableHeaderColumn<TraderSort>[] = [
  { key: "name", label: "Trader", column: "main", className: "min-w-56" },
  { key: "win", label: "Win rate", column: "meta" },
  { key: "trades", label: "Trades", column: "meta", className: "hidden @min-[550px]:table-cell" },
  { key: "average", label: "Average trade", column: "meta", className: "hidden @min-[705px]:table-cell" },
  { key: "age", label: "Account age", column: "meta", className: "hidden @min-[850px]:table-cell" },
  { key: "account", label: "Account size", column: "meta", className: "hidden @min-[1290px]:table-cell" },
  { key: "made", label: "Made / lost", column: "meta", className: "hidden @min-[990px]:table-cell" },
  { key: "stretch", label: "Worst stretch", column: "meta", className: "hidden @min-[1142px]:table-cell" },
  { key: "style", label: "Style", column: "meta", sortable: false, className: "hidden @min-[1620px]:table-cell" },
  { key: "folder", label: "Folder", column: "meta", sortable: false, className: "hidden @min-[1700px]:table-cell" },
]
