import { it, expect } from "vitest";
import { quote, timestamp, csv } from "@/domain/history";
import type { Visit } from "@/domain/visits";
it("includes local ISO offsets across both daylight saving boundaries", () => {
  const zone = "America/New_York";
  expect(timestamp("2026-03-08T06:59:00Z", zone)).toEqual("2026-03-08T01:59:00-05:00");
  expect(timestamp("2026-03-08T07:01:00Z", zone)).toEqual("2026-03-08T03:01:00-04:00");
  expect(timestamp("2026-11-01T05:30:00Z", zone)).toEqual("2026-11-01T01:30:00-04:00");
  expect(timestamp("2026-11-01T06:30:00Z", zone)).toEqual("2026-11-01T01:30:00-05:00");
  expect(timestamp(null, zone)).toBe("");
});
it.each(["=cmd", "+12", "@user", " -1", "\tfoo", "\n=1", "＝1"])(
  "neutralizes spreadsheet input %s",
  (input) => expect(quote(input).startsWith("\"'")).toBe(true),
);
it("escapes delimiters and omits internal fields with blank missing durations", () => {
  expect(quote('a,b"c')).toBe('"a,b""c"');
  const data = csv({
    total: 1,
    property: "Depot",
    timezone: "UTC",
    rows: [
      {
        name: "José",
        note: "secret",
        receipt_digest: "secret",
        instruction: "secret",
        requested_at: "2026-01-01T00:00:00Z",
        status: "declined",
      } as unknown as Visit,
    ],
  });
  expect(data).toContain("José");
  expect(data).not.toContain("secret");
  expect(data).toMatch(/"UTC","",""\r\n$/);
});
