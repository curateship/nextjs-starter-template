/** The one field an action bar change writes. */
export type BulkRecordChange =
  | { kind: "status"; status: "draft" | "published" }
  | {
      kind: "category"
      categoryId: string
      /** Add it to the categories the record already has, or replace them. */
      mode: "add" | "replace"
    }
  /** Events only: the free featured switch an admin sets by hand. */
  | { kind: "featured"; featured: boolean }
  /** Listings only: what kind of place each is, or null for none. */
  | { kind: "type"; typeId: string | null }

/**
 * The four dashboards hand their action bar the same change object, and each
 * screen's door takes only the actions that screen offers. These narrow it
 * on the way. A change a screen never shows reaching its door is a caller bug,
 * so it is said out loud rather than quietly dropped.
 */
export function withoutFeatured(
  change: BulkRecordChange
): Exclude<BulkRecordChange, { kind: "featured" }> {
  if (change.kind === "featured") {
    throw new Error("Only an event has a free featured flag.")
  }
  return change
}

export function withoutType<Change extends BulkRecordChange>(
  change: Change
): Exclude<Change, { kind: "type" }> {
  if (change.kind === "type") {
    throw new Error("Only a listing has a type.")
  }
  return change as Exclude<Change, { kind: "type" }>
}

export function statusOnly(
  change: BulkRecordChange
): Extract<BulkRecordChange, { kind: "status" }> {
  if (change.kind !== "status") {
    throw new Error("A deal has no categories, no type and no featured flag.")
  }
  return change
}
