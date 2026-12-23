import { SidebarSettings } from "@/components/settings/sidebar-settings"
import { TopLeftNavigationSettings } from "@/components/settings/top-left-navigation-settings"
import {
  createDefaultMemberSections,
  type ShellConfig,
} from "@/lib/custom-shell"

/** The sidebar editor on Members → Navigation. */
export function MemberSettings({
  config,
  onConfigChange,
  onSaveConfig,
}: {
  config: ShellConfig
  onConfigChange: (config: ShellConfig) => void
  onSaveConfig: () => Promise<boolean>
}) {
  return (
    <SidebarSettings
      topLeftNavigation={
        <TopLeftNavigationSettings
          config={config}
          onConfigChange={onConfigChange}
          audience="member"
        />
      }
      sections={config.memberSections}
      onSectionsChange={(memberSections) =>
        onConfigChange({ ...config, memberSections })
      }
      onSaveConfig={onSaveConfig}
      card={{
        storageId: "member-sidebar",
        title: "Member left menu",
        description:
          "The links every member sees, in the order you put them. Your own left menu is on the Platform tab and is not affected.",
      }}
      reset={{
        label: "Reset member left menu",
        description:
          "Every section and link members can see is deleted, and the starting set is put back. Your own left menu is not touched. This cannot be undone.",
        onReset: () =>
          onConfigChange({
            ...config,
            memberSections: createDefaultMemberSections(),
          }),
      }}
    />
  )
}
