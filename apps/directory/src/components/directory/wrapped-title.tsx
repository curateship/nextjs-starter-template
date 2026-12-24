/**
 * A window's title that names a record, such as "Delete Quay Lofts?". The
 * shell cuts an admin window's title to one line, and a cut name can't be
 * checked before it is deleted, so this one wraps instead (polish/18, Parts
 * 10 and 26). The room on its right is the close button's.
 */
export function WrappedTitle({ children }: { children: React.ReactNode }) {
  return <span className="block pr-8 leading-snug wrap-anywhere whitespace-normal">{children}</span>
}
