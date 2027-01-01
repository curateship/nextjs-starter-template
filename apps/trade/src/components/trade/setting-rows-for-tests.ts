import { act } from "react"

/** The row of a setting, whose name for a screen reader is "Line alerts, On". */
export function settingRow(label: string): HTMLButtonElement {
  const row = [...document.querySelectorAll<HTMLButtonElement>("[data-setting-row]")].find((one) =>
    one.getAttribute("aria-label")?.startsWith(`${label}, `)
  )
  if (!row) throw new Error(`No setting called ${label}.`)
  return row
}

/** Opens a setting's small dropdown and picks an answer in it, such as Off. */
export async function pickAnswer(label: string, choice: string) {
  await act(async () => {
    settingRow(label).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  const item = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((one) => one.textContent?.trim() === choice)
  if (!item) throw new Error(`${label} does not offer ${choice}.`)
  await act(async () => item.click())
}
