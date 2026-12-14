import { DealGrid } from "@/components/promotions/public/deal-grid"
import type { PricingMemberDeals as PricingMemberDealsData } from "@/lib/promotions/deal-content"

/**
 * Under the plans on the Pricing page (the shell's `pages.pricingSection`):
 * the site's members-only deals running now, so a visitor who tapped Join to
 * unlock on one sees what joining gets them. Each card opens its deal.
 */
export function PricingMemberDeals({ data }: { data: PricingMemberDealsData }) {
  return (
    <section aria-labelledby="pricing-member-deals" className="grid gap-4 pt-6">
      <div className="grid gap-1">
        <h2 id="pricing-member-deals" className="text-lg font-semibold">
          Members-only deals
        </h2>
        <p className="text-sm text-muted-foreground">
          Running now and kept for paying members. Join to see their codes.
        </p>
      </div>
      <DealGrid deals={data.deals} columns={3} />
    </section>
  )
}
