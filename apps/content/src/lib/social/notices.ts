import {
  AlertTriangleIcon,
  ArchiveIcon,
  BanIcon,
  BellRingIcon,
  CalendarClockIcon,
  CircleHelpIcon,
  DownloadIcon,
  EyeOffIcon,
  FlaskConicalIcon,
  GaugeIcon,
  GlobeLockIcon,
  HardDriveIcon,
  KeyRoundIcon,
  MailIcon,
  MailWarningIcon,
  MailXIcon,
  MessageCircleReplyIcon,
  MessageSquareIcon,
  NetworkIcon,
  OctagonPauseIcon,
  RotateCcwIcon,
  SearchXIcon,
  ShieldAlertIcon,
  ServerOffIcon,
  SignalZeroIcon,
  SmartphoneIcon,
  ThermometerIcon,
  TagIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react"

import type { AppNoticeDetail, NoticeToLink } from "@/lib/app-options"
import { NOTICE_HEADINGS, type PromoNoticeKind } from "@/lib/social/notice-words"

/**
 * Promo's own bell notices, as the browser draws them. The server side is
 * `src/server/social/notices.ts`.
 *
 * A row is drawn from the notice's own words, on the spot, so it is right on
 * its first paint: each kind's heading starts with words only that kind uses,
 * and those words pick the icon and the colour. Where clicking it goes comes
 * from the server afterwards (`detailsFor` in `src/app/options.ts`), because
 * a notice's id is worked out from what it is about and cannot carry it.
 */


const LOOKS: Record<PromoNoticeKind, Pick<AppNoticeDetail, "icon" | "toneClassName">> = {
  reply: { icon: MessageCircleReplyIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  removed: { icon: EyeOffIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  suspended: { icon: BanIcon, toneClassName: "bg-destructive/10 text-destructive" },
  failed: { icon: AlertTriangleIcon, toneClassName: "bg-destructive/10 text-destructive" },
  proxy_renewal: { icon: CalendarClockIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  phone_offline: { icon: SmartphoneIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  phone_hot: { icon: ThermometerIcon, toneClassName: "bg-destructive/10 text-destructive" },
  phone_signal: { icon: SignalZeroIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  phone_storage: { icon: HardDriveIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  rack_silent: { icon: ServerOffIcon, toneClassName: "bg-destructive/10 text-destructive" },
  ban_screen: { icon: BanIcon, toneClassName: "bg-destructive/10 text-destructive" },
  action_broken: { icon: FlaskConicalIcon, toneClassName: "bg-destructive/10 text-destructive" },
  app_update: { icon: DownloadIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  phone_address: { icon: GlobeLockIcon, toneClassName: "bg-destructive/10 text-destructive" },
  rack_wda: { icon: KeyRoundIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  shadowbanned: { icon: EyeOffIcon, toneClassName: "bg-destructive/10 text-destructive" },
  new_message: { icon: MailIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  new_comment: { icon: MessageSquareIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  medium_reply: { icon: MessageCircleReplyIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  medium_gone: { icon: EyeOffIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  medium_pulled: { icon: EyeOffIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  x_watched: { icon: BellRingIcon, toneClassName: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  x_reply: { icon: MessageCircleReplyIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  x_gone: { icon: EyeOffIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  x_searcher: { icon: SearchXIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  x_hidden: { icon: EyeOffIcon, toneClassName: "bg-destructive/10 text-destructive" },
  linkedin_watched: { icon: BellRingIcon, toneClassName: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  linkedin_reply: { icon: MessageCircleReplyIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  linkedin_gone: { icon: EyeOffIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  linkedin_searcher: { icon: SearchXIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  linkedin_hidden: { icon: EyeOffIcon, toneClassName: "bg-destructive/10 text-destructive" },
  linkedin_code: { icon: MailIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  ig_reader: { icon: SearchXIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  ig_outlier: { icon: TrendingUpIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  tiktok_outlier: { icon: TrendingUpIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  yt_outlier: { icon: TrendingUpIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  app_brake: { icon: OctagonPauseIcon, toneClassName: "bg-destructive/10 text-destructive" },
  appeal_waiting: { icon: CalendarClockIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  ban_unknown: { icon: CircleHelpIcon, toneClassName: "bg-destructive/10 text-destructive" },
  looks_back: { icon: RotateCcwIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  archive_arrived: { icon: ArchiveIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  named_you: { icon: TagIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  post_comment: { icon: MessageSquareIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  email_ban: { icon: MailWarningIcon, toneClassName: "bg-destructive/10 text-destructive" },
  mailbox_disabled: { icon: MailXIcon, toneClassName: "bg-destructive/10 text-destructive" },
  proxy_quality: { icon: ShieldAlertIcon, toneClassName: "bg-destructive/10 text-destructive" },
  proxy_address: { icon: GlobeLockIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  proxy_block: { icon: NetworkIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  ipqs_lookups: { icon: GaugeIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  site_leak: { icon: ShieldAlertIcon, toneClassName: "bg-destructive/10 text-destructive" },
  texted_code: { icon: MessageSquareIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  number_balance: { icon: WalletIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  emailed_code: { icon: MailIcon, toneClassName: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  ban_email: { icon: MailWarningIcon, toneClassName: "bg-destructive/10 text-destructive" },
  mailbox_warning: { icon: MailWarningIcon, toneClassName: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
}

/** Which of Promo's kinds a notice is, read off its heading, or null. */
export function promoNoticeKind(notice: NoticeToLink): PromoNoticeKind | null {
  if (notice.type !== "app_activity" || !notice.message) return null
  for (const kind of Object.keys(NOTICE_HEADINGS) as PromoNoticeKind[]) {
    if (notice.message.startsWith(NOTICE_HEADINGS[kind])) return kind
  }
  return null
}

/** The icon and colour of one of Promo's notices, from its words alone. */
export function promoNoticeLook(notice: NoticeToLink): AppNoticeDetail | null {
  const kind = promoNoticeKind(notice)
  return kind ? { ...LOOKS[kind] } : null
}
