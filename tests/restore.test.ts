import { describe, expect, it } from "vitest";
import { keepKnownColumns } from "../scripts/restore";

describe("keepKnownColumns", () => {
  it("drops columns this version doesn't have and skips junk rows", () => {
    const rows = keepKnownColumns([{ key: "a", value: "1", fromTheFuture: true }, null, "x"], "Setting");
    expect(rows).toEqual([{ key: "a", value: "1" }]);
  });
  it("keeps nulls so empty dates stay empty", () => {
    expect(keepKnownColumns([{ email: "a@b.co", otpHash: null }], "User")).toEqual([{ email: "a@b.co", otpHash: null }]);
  });
});
