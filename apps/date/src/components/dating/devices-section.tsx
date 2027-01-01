import { KeyRoundIcon, SmartphoneIcon, UserRoundIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { EmptyRow } from "@/components/shared/feed-card"
import { ChoiceCell, NoneCell } from "@/components/shared/table-cells"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { InfoTip } from "@/components/ui/field-label"
import { switchDateInControl, type PhoneView } from "@/lib/api/dating/phone"
import { datingErrorMessage } from "@/lib/dating/errors"
import { LEAD_TAB_WORDS, MY_PROFILE } from "@/lib/dating/leads"

import { MyProfileRecord } from "./my-profile-panel"
import { PAIR_PHONE } from "./pair-phone"
import { appNames, appsOnPhone, chatAppsOnPhone } from "./phone-apps"
import { CONTROL_CHOICES, controlWords, whereWords } from "./phone-cards"
import { PhoneRecord } from "./phone-record"
import { useDating } from "./use-dating"
import { whenSaid } from "./words"

type Device = { id: string; name: string; apps: string; phone: PhoneView | null }

/** The phones, and the member's own Tinder profile once Tinder is set up. Also its count on the left. */
export function useDevices(): Device[] {
  const { data } = useDating()
  const phones = data.phones.map((phone) => ({
    id: phone.id,
    name: phone.name,
    apps: appNames([...appsOnPhone(data, phone.id), ...chatAppsOnPhone(data, phone.id)].map((app) => app.app)),
    phone,
  }))
  return data.apps.some((app) => app.app === "tinder") ? [...phones, { id: MY_PROFILE, name: "My Tinder profile", apps: "Tinder", phone: null }] : phones
}

const WHY_A_PHONE = "Date runs your apps from an Android phone with the Date app on it."

/** Beside Pair a phone until there is one. With no room for the whole of it, the second sentence is behind an "i". */
function NoPhoneYet() {
  return (
    <span className="mr-1.5 flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
      <span>
        No phone yet.<span className="@max-5xl:hidden"> {WHY_A_PHONE}</span>
      </span>
      <InfoTip about="No phone yet" tip={WHY_A_PHONE} className="@5xl:hidden" />
    </span>
  )
}

/**
 * Phone and profile (section F of "Polish/01"): a row for each phone, with its
 * apps and whether Date is in control of it, then My Tinder profile. The two
 * opened over the leads from the left ⋮ until 31 Dec 2026. A phone is paired
 * from the button in the list's header.
 */
export function DevicesSection({ frame, asked }: { frame: CrmFrame; /** What the address opens. `phone` is the first one. */ asked: string | undefined }) {
  const { data, reload, act } = useDating()
  const rows = useDevices()
  const open = asked === "phone" ? rows.find((row) => row.phone) : rows.find((row) => row.id === asked)
  const ids = rows.map((row) => row.id)
  const work = useRecordWork({ describeError: datingErrorMessage, refresh: reload })
  const list = useRecordsList({ noun: { one: "phone or profile", many: "phones and profile" }, rows, openId: open?.id, filterKey: "", listKey: "", work, describeError: datingErrorMessage })
  const { start } = list.rowActions
  return frame({
    ids,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Device, "name" | "apps" | "control" | "seen">
        name="dating-devices"
        list={list}
        rows={rows}
        heading={{ icon: SmartphoneIcon, label: LEAD_TAB_WORDS.devices }}
        search={null}
        primary={
          <>
            {data.phones.length ? null : <NoPhoneYet />}
            <DashboardToolbarButton type="button" onClick={() => start(PAIR_PHONE)}>
              <KeyRoundIcon />
              <span className="@max-3xl:sr-only">Pair a phone</span>
            </DashboardToolbarButton>
          </>
        }
        main={{
          key: "name",
          label: "Name",
          sortable: false,
          cell: (row) => ({
            lead: (
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&>svg]:size-4">
                {row.phone ? <SmartphoneIcon /> : <UserRoundIcon />}
              </span>
            ),
            name: row.name,
            line: row.phone ? whereWords(row.phone) : data.own ? `Read ${whenSaid(data.own.readAt)}` : "Not read yet",
          }),
        }}
        columns={[
          { key: "apps", label: "Apps", sortable: false, cell: (row) => row.apps || <NoneCell /> },
          {
            key: "control",
            label: "Control",
            sortable: false,
            cell: ({ phone }) =>
              phone?.paired ? (
                <ChoiceCell label={`Who is in control of ${phone.name}`} value={phone.inControl ? "on" : "off"} options={CONTROL_CHOICES} onPick={(next) => act("control", () => switchDateInControl(phone.id, next === "on"))}>
                  {(value) => controlWords(value === "on")}
                </ChoiceCell>
              ) : (
                <NoneCell />
              ),
          },
        ]}
        sort="name"
        direction="asc"
        onSort={() => {}}
        bulk={null}
        empty={<EmptyRow>A phone you pair shows here.</EmptyRow>}
      />
    ),
    right: {
      label: open && !open.phone ? "My Tinder profile" : "Phone",
      showLabel: open && !open.phone ? "Show my Tinder profile" : "Show the phone",
      content: open?.phone ? (
        <PhoneRecord key={open.id} phone={open.phone} />
      ) : open ? (
        <MyProfileRecord />
      ) : (
        <EmptyRecord title="Phone" icon={<SmartphoneIcon aria-hidden />} line="A phone you pair shows here." hideLabel="Hide the phone" />
      ),
    },
  })
}
