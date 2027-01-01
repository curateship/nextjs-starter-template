import { listTimeText } from "@/lib/content-app/list-time"
import { proxyPicks } from "@/lib/browser/proxy-picks"
import {
  CableIcon,
  ClockIcon,
  FolderIcon,
  GlobeIcon,
  HashIcon,
  LayersIcon,
  PhoneIcon,
  RadioTowerIcon,
  ShapesIcon,
  SmartphoneIcon,
  StickyNoteIcon,
  TagIcon,
  TagsIcon,
  WarehouseIcon,
  WifiIcon,
} from "lucide-react"

import { PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { getPhoneErrorMessage, savePhoneFields, type PhoneFormInput, type PhoneRecord, type PhonesPage } from "@/lib/api/phones/phones"
import { NONE } from "@/lib/browser/sorting"
import { PHONE_KIND_WORDS, PHONE_KINDS, type PhoneConnection, type PhoneKind } from "@/lib/phones/options"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A phone's fields (Racks dashboard, part 111), as the lines of its Details,
 * in two tabs: General and Connection. Each saves itself, and only the field that changed is sent,
 * so the rack's own readings, such as the system version, are never written
 * back from an older copy.
 */
export function PhoneDetails({
  phone,
  page,
  onSaved,
}: {
  phone: PhoneRecord
  page: Pick<PhonesPage, "folders" | "labels" | "proxies">
  onSaved: () => Promise<void>
}) {
  async function send(patch: Partial<PhoneFormInput>) {
    try {
      await savePhoneFields(phone.id, patch)
      await onSaved()
    } catch (error) {
      showErrorToast(getPhoneErrorMessage(error))
    }
  }

  const orNull = (value: string) => (value === NONE ? null : value)
  const iphone = phone.kind === "iphone"
  const sim = phone.connection === "sim"
  const folder = page.folders.find((one) => one.id === phone.folderId)
  const label = page.labels.find((one) => one.id === phone.labelId)
  const HOUSE = "The house's own address"

  return (
    <RecordDetails
      storageId="anti-detect-phone-details"
      tabs={[
        {
          key: "general",
          name: "General",
          lines: (
            <PropertyRows>
              <PropertyTextRow
                icon={<SmartphoneIcon />}
                label="Name"
                value={phone.name}
                placeholder="Pixel 8a"
                onCommit={(name) => {
                  if (name) return void send({ name })
                  showErrorToast("A phone needs a name.")
                  return false
                }}
              />
              <PropertyMenuRow
                icon={<ShapesIcon />}
                label="Kind"
                value={PHONE_KIND_WORDS[phone.kind]}
                options={PHONE_KINDS.map((kind) => ({ value: kind, label: PHONE_KIND_WORDS[kind] }))}
                selected={phone.kind}
                onPick={(kind) => void send({ kind: kind as PhoneKind })}
              />
              <PropertyTextRow icon={<SmartphoneIcon />} label="Model" value={phone.model} onCommit={(model) => void send({ model })} />
              <PropertyTextRow
                icon={<LayersIcon />}
                label={iphone ? "iOS version" : "Android version"}
                value={phone.androidVersion}
                placeholder={iphone ? "17.6" : "16"}
                onCommit={(androidVersion) => void send({ androidVersion })}
              />
              <PropertyTextRow
                icon={<HashIcon />}
                label={iphone ? "UDID" : "Serial number"}
                value={phone.serial}
                tip="Filled in when the rack sees the phone."
                onCommit={(serial) => void send({ serial })}
              />
              <PropertyTextRow
                icon={<WarehouseIcon />}
                label="Shelf slot"
                value={phone.shelfSlot}
                placeholder="4"
                tip="Type it here, or click an empty slot on the rack's Shelf tab."
                onCommit={(shelfSlot) => void send({ shelfSlot })}
              />
              <PropertyFact
                icon={<CableIcon />}
                label="USB port"
                value={phone.usbPort || "Not plugged in yet"}
                tone={phone.usbPort ? "plain" : "empty"}
                tip="The rack fills it in, and moving the cable changes it."
              />
              <PropertyFact icon={<ClockIcon />} label="Last seen" value={phone.lastSeenAt ? listTimeText(phone.lastSeenAt) : "Never"} tone={phone.lastSeenAt ? "plain" : "empty"} />
              <PropertyMenuRow
                icon={<FolderIcon />}
                label="Folder"
                value={folder?.name ?? "None"}
                tone={folder ? "plain" : "empty"}
                options={[{ value: NONE, label: "No folder" }, ...page.folders.map((one) => ({ value: one.id, label: one.name }))]}
                selected={phone.folderId ?? NONE}
                onPick={(value) => void send({ folderId: orNull(value) })}
              />
              <PropertyMenuRow
                icon={<TagIcon />}
                label="Label"
                value={label?.name ?? "None"}
                tone={label ? "plain" : "empty"}
                options={[{ value: NONE, label: "No label" }, ...page.labels.map((one) => ({ value: one.id, label: one.name }))]}
                selected={phone.labelId ?? NONE}
                onPick={(value) => void send({ labelId: orNull(value) })}
              />
              <PropertyTextRow
                icon={<TagsIcon />}
                label="Tags"
                value={phone.tags.join(", ")}
                placeholder="important, us-east"
                onCommit={(tags) => void send({ tags: tags.split(",") })}
              />
              <PropertyTextRow icon={<StickyNoteIcon />} label="Notes" value={phone.notes} multiline onCommit={(notes) => void send({ notes })} />
            </PropertyRows>
          ),
        },
        {
          key: "connection",
          name: "Connection",
          lines: (
            <PropertyRows>
              <PropertyMenuRow
                icon={<WifiIcon />}
                label="Goes online"
                value={sim ? "Its own SIM" : "House Wi-Fi"}
                options={[
                  { value: "sim", label: "Its own SIM" },
                  { value: "wifi", label: "House Wi-Fi" },
                ]}
                selected={phone.connection}
                onPick={(next) => void send({ connection: next as PhoneConnection, proxyId: next === "wifi" ? (phone.proxy?.id ?? null) : null })}
              />
              {sim ? (
                <>
                  <PropertyTextRow icon={<RadioTowerIcon />} label="SIM carrier" value={phone.simCarrier} placeholder="Mint Mobile" onCommit={(simCarrier) => void send({ simCarrier })} />
                  <PropertyTextRow icon={<PhoneIcon />} label="SIM number" value={phone.simNumber} onCommit={(simNumber) => void send({ simNumber })} />
                </>
              ) : (
                <PropertyMenuRow
                  icon={<GlobeIcon />}
                  label="Proxy"
                  value={phone.proxy ? phone.proxy.label || phone.proxy.host : HOUSE}
                  // Good first, Bad left out (Proxy quality, parts 28 and 32).
                  options={[{ value: NONE, label: HOUSE }, ...proxyPicks(page.proxies, phone.proxy?.id ?? null)]}
                  selected={phone.proxy?.id ?? NONE}
                  onPick={(next) => void send({ proxyId: orNull(next) })}
                />
              )}
            </PropertyRows>
          ),
        },
      ]}
    />
  )
}
