import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import type { TraderSort } from "@/lib/copy-trade/filters"

/**
 * The Traders table's columns, in the order the site starts with. The ⋮ in the
 * headings hides and moves them. As the middle narrows, Folder drops out
 * first, then Style, Account size, Worst stretch, Win / loss and Made, then
 * the rest. Trader and Rating always show. Status is kept for longer than the
 * figures after it, and its 150px hold "Downloading 10,000".
 *
 * `className` is how wide the middle has to be for a column to show. Each
 * width is the columns before it added up, measured in Chromium on 1 Jan 2027
 * with the name at 224px, so a row's star and cog always fit. A phone has
 * neither, and a name of 160px leaves room for the Win rate there.
 */
export const TRADER_COLUMNS: TableHeaderColumn<TraderSort>[] = [
  { key: "name", label: "Trader", column: "main", className: "min-w-40 sm:min-w-56" },
  { key: "rating", label: "Rating", column: "meta" },
  {
    key: "win",
    label: "Win rate",
    column: "meta",
    className: "hidden max-sm:@min-[370px]:table-cell @min-[550px]:table-cell",
  },
  { key: "trades", label: "Trades", column: "meta", className: "hidden @min-[660px]:table-cell" },
  { key: "status", label: "Status", column: "meta", sortable: false, className: "hidden @min-[810px]:table-cell" },
  { key: "average", label: "Average trade", column: "meta", className: "hidden @min-[965px]:table-cell" },
  { key: "winloss", label: "Win / loss", column: "meta", className: "hidden @min-[1430px]:table-cell" },
  { key: "age", label: "Account age", column: "meta", className: "hidden @min-[1110px]:table-cell" },
  { key: "account", label: "Account size", column: "meta", className: "hidden @min-[1735px]:table-cell" },
  { key: "made", label: "Made / lost", column: "meta", className: "hidden @min-[1250px]:table-cell" },
  { key: "stretch", label: "Worst stretch", column: "meta", className: "hidden @min-[1585px]:table-cell" },
  { key: "style", label: "Style", column: "meta", sortable: false, className: "hidden @min-[2240px]:table-cell" },
  { key: "folder", label: "Folder", column: "meta", sortable: false, className: "hidden @min-[2350px]:table-cell" },
]
