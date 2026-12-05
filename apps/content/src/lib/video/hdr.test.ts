import { describe, expect, it } from "vitest"

import { hdrKindOf, hdrNote, hdrTransfer, toneMapFilter } from "@/lib/video/hdr"

describe("HDR footage (Features task Part 11)", () => {
  it("tells an iPhone's Dolby Vision, Android's HDR10 and HLG from normal colour", () => {
    const dovi = [{ side_data_type: "DOVI configuration record" }]
    expect(hdrKindOf({ color_transfer: "arib-std-b67", side_data_list: dovi })).toBe("dolby-vision-hlg")
    expect(hdrKindOf({ color_transfer: "smpte2084", side_data_list: [{ side_data_type: "Mastering display metadata" }] })).toBe("pq")
    expect(hdrKindOf({ color_transfer: "arib-std-b67" })).toBe("hlg")
    expect(hdrKindOf({ side_data_list: dovi })).toBe("dolby-vision")
    expect(hdrKindOf({ color_transfer: "bt709" })).toBeNull()
    expect(hdrKindOf({})).toBeNull()
    expect(hdrKindOf(undefined)).toBeNull()
  })

  it("converts every kind with a picture curve underneath, and only those", () => {
    expect(hdrTransfer("dolby-vision-hlg")).toBe("arib-std-b67")
    expect(hdrTransfer("pq")).toBe("smpte2084")
    expect(hdrTransfer("dolby-vision")).toBeNull()
    expect(hdrTransfer(null)).toBeNull()
    expect(toneMapFilter("smpte2084")).toBe(
      "zscale=tin=smpte2084:min=bt2020nc:pin=bt2020:rin=tv:t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p"
    )
  })

  it("says so under the tile only when the colours were left as they are", () => {
    expect(hdrNote(null, false)).toBeNull()
    expect(hdrNote("hlg", true)).toBeNull()
    expect(hdrNote("pq", false)).toBe("Colours not converted, may look washed out")
    expect(hdrNote("dolby-vision", false)).toBe("Dolby Vision kind not converted, may look washed out")
  })
})
