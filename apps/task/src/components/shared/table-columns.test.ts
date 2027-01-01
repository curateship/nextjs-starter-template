import { expect, it } from "vitest"

import { arrangedKeys } from "@/components/shared/table-columns"

it("keeps the saved order, drops a column that is gone and puts a new one where the table has it", () => {
  expect(arrangedKeys(["status", "views", "updated"], undefined)).toEqual(["status", "views", "updated"])
  expect(arrangedKeys(["status", "views", "updated"], ["updated", "old", "status", "updated"])).toEqual(["updated", "views", "status"])
})
