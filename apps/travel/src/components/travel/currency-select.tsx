import * as React from "react"
import { ChevronDownIcon } from "lucide-react"

import { FindChoices } from "@/components/travel/find-choices"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CURRENCIES, currencyLabel, type Currency } from "@/lib/travel/rules"

const ROWS = CURRENCIES.map((code) => ({ value: code, label: currencyLabel(code) }))
const NOUN = { one: "currency", many: "currencies" }

/** Every currency with a search box over them, for a row or a box that opens straight onto it. */
export function CurrencyChoices({ value, onPick }: { value: string; onPick: (currency: Currency) => void }) {
  return <FindChoices rows={ROWS} value={value} noun={NOUN} onPick={(code) => onPick(code as Currency)} />
}

/** A form's currency box: the picked one as its short code. */
export function CurrencyBox({ id, value, onPick }: { id: string; value: string; onPick: (currency: Currency) => void }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className="w-full justify-between px-2.5 font-normal">
          {value}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Currency" className="gap-0 p-0">
        <CurrencyChoices
          value={value}
          onPick={(currency) => {
            setOpen(false)
            onPick(currency)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
