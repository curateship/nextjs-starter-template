import * as React from "react"
import { AppWindowIcon, HashIcon, NetworkIcon, SmartphoneIcon } from "lucide-react"

import type { SettingAsk } from "@/components/content-app/app-settings/open-setting"
import { SettingViewRow, useSettingAsked } from "@/components/content-app/app-settings/setting-rows"

const Browsers = React.lazy(() => import("@/components/browser/browser-settings"))
const Proxies = React.lazy(() => import("@/components/browser/proxy-settings"))
const Numbers = React.lazy(() => import("@/components/phone-numbers/number-settings"))
const Phones = React.lazy(() => import("@/components/phones/phone-settings"))

const NO_BOXES = [] as const

/** Content's settings in the left ⋮ of Anti Detect, under Rack program (`workspace/docs/where-settings-live.md`). */
export function AntiDetectSettings({ ask, onAsked }: { ask: SettingAsk | null; onAsked: () => void }) {
  useSettingAsked(ask, onAsked, NO_BOXES)
  return (
    <>
      <SettingViewRow setting="browsers" icon={<AppWindowIcon />}>
        <Browsers />
      </SettingViewRow>
      <SettingViewRow setting="proxies" icon={<NetworkIcon />} flush>
        <Proxies />
      </SettingViewRow>
      <SettingViewRow setting="numbers" icon={<HashIcon />} flush>
        <Numbers />
      </SettingViewRow>
      <SettingViewRow setting="phones" icon={<SmartphoneIcon />} flush>
        <Phones />
      </SettingViewRow>
    </>
  )
}
