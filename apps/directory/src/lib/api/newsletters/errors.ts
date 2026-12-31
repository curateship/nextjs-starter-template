import { createErrorMessage } from "@/lib/api/error-message"
import { NEWSLETTER_PAGE_ERRORS } from "@/lib/newsletters/dashboard-page"

/** What a Newsletters endpoint's error says, in one list for the dashboard, its records and Settings. */
export const getNewsletterErrorMessage = createErrorMessage(
  {
    [NEWSLETTER_PAGE_ERRORS.tooLong]: NEWSLETTER_PAGE_ERRORS.tooLong,
    [NEWSLETTER_PAGE_ERRORS.locked]: NEWSLETTER_PAGE_ERRORS.locked,
    NEWSLETTER_BEING_WRITTEN: "A newsletter is being written already. Wait for it to finish.",
    NEWSLETTER_TEMPLATE_NOT_FOUND: "That template was deleted. Pick another one.",
    TEMPLATE_NOT_FOUND: "That template was deleted.",
    TEMPLATE_NAME_TAKEN: "A template has that name already. Type another one.",
    NEWSLETTER_NOT_FOUND: "That newsletter was deleted.",
    NOT_A_DRAFT: "Only a draft can be skipped or brought back.",
    BLOCK_NOT_FOUND: "That block is no longer in the email.",
    PLACE_NOT_FOUND: "That is no longer on the site.",
    NOTHING_TO_TRY: "There is nothing new on the site to write about.",
    BAD_DATES: "The last day can't be before the first.",
  },
  "That did not work. Please try again."
)
