/**
 * Set on a box around the shell's `DashboardsRows`, so a row's name wraps to
 * a second line instead of being cut in the narrowest left panel
 * ("Thumbnail edi…", "Overvi…"). The rows are the shell's and cut every name,
 * so the wrap is set from Content's side. The Dashboards, Editors and Research
 * blocks all use it (polish batch 10, Polish/07 Part 6).
 */
export const WRAP_ROW_NAMES = "[&_.truncate]:leading-snug [&_.truncate]:break-words [&_.truncate]:whitespace-normal"
