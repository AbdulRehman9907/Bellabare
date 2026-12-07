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

describe("keepKnownColumns on the new money tables", () => {
  it("keeps a supplier bill's columns and drops unknown ones", () => {
    expect(keepKnownColumns([{ id: "p1", supplierId: "s", total: 5000, status: "RECEIVED", junk: 1 }], "Purchase")).toEqual([{ id: "p1", supplierId: "s", total: 5000, status: "RECEIVED" }]);
  });
});
