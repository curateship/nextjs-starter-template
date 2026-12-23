import * as React from "react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { dollars } from "@/lib/jobs/job-fields"
import {
  ESTIMATE_DOWN_PERCENT,
  ESTIMATE_MAX_YEARS,
  ESTIMATE_YEARS,
  monthlyPaymentCents,
  readEstimateNumber,
} from "@/lib/real-estate/payment-estimate"

/**
 * The monthly payment estimate on a property for sale (task real-estate/01,
 * Part 28). It starts at 20% down, 25 years and the site's own rate, and the
 * figure follows whatever the visitor types. The sum runs here, in the
 * browser: nothing typed is sent or stored.
 */
export function PaymentEstimate({ priceCents, rateBps }: { priceCents: number; rateBps: number }) {
  const [down, setDown] = React.useState(String(ESTIMATE_DOWN_PERCENT))
  const [rate, setRate] = React.useState(String(rateBps / 100))
  const [years, setYears] = React.useState(String(ESTIMATE_YEARS))

  const downPercent = readEstimateNumber(down)
  const ratePercent = readEstimateNumber(rate)
  const yearCount = readEstimateNumber(years)
  // Each box is marked on its own, so a wrong one is found without reading the line above.
  const downWrong = downPercent === null || downPercent >= 100
  const rateWrong = ratePercent === null || ratePercent > 30
  const yearsWrong = yearCount === null || yearCount < 1 || yearCount > ESTIMATE_MAX_YEARS
  const payment =
    downWrong || rateWrong || yearsWrong
      ? null
      : monthlyPaymentCents({ priceCents, downPercent, ratePercent, years: yearCount })

  return (
    <Card>
      <CardHeader>
        <CardTitle>Monthly payment estimate</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {/* Read out when it changes, because the figure is the answer to what was just typed. */}
        <div aria-live="polite" className="grid gap-1">
          {payment === null ? (
            <p className="text-sm text-muted-foreground">
              Type a down payment under 100, a rate up to 30 and from 1 to {ESTIMATE_MAX_YEARS} years to see a figure.
            </p>
          ) : (
            <>
              {/* To the dollar: cents on an estimate would claim more than it knows. */}
              <p className="text-2xl leading-tight font-bold">{dollars(Math.round(payment / 100) * 100)} a month</p>
              {downPercent ? (
                <p className="text-sm text-muted-foreground">
                  With {dollars(Math.round((priceCents * downPercent) / 100))} down.
                </p>
              ) : null}
            </>
          )}
          <p className="text-sm text-muted-foreground">An estimate. It leaves out taxes, fees and insurance.</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="grid content-start gap-2">
            <FieldLabel htmlFor="estimate-down">Down, %</FieldLabel>
            <Input
              id="estimate-down"
              inputMode="decimal"
              value={down}
              aria-invalid={downWrong || undefined}
              onChange={(event) => setDown(event.target.value)}
            />
          </div>
          <div className="grid content-start gap-2">
            <FieldLabel htmlFor="estimate-rate">Rate, %</FieldLabel>
            <Input
              id="estimate-rate"
              inputMode="decimal"
              value={rate}
              aria-invalid={rateWrong || undefined}
              onChange={(event) => setRate(event.target.value)}
            />
          </div>
          <div className="grid content-start gap-2">
            <FieldLabel htmlFor="estimate-years">Years</FieldLabel>
            <Input
              id="estimate-years"
              inputMode="numeric"
              value={years}
              aria-invalid={yearsWrong || undefined}
              onChange={(event) => setYears(event.target.value)}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
