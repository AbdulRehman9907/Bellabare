import { describe, expect, it } from "vitest";
import { cut, firstName, isImageUrl, noLinks, oneLine, param, readDate, removeLinks, tidy, wholeNumber } from "@/lib/input";
import { isLocalPath } from "@/lib/utils";
import { sizesIn } from "@/lib/catalog";
import { checkoutSchema, registerSchema, supportSchema } from "@/lib/validation";
import { trackedOrder } from "@/lib/tracked-order";

const NUL = String.fromCharCode(0);
const HALF = String.fromCharCode(0xd83d); // half of an emoji

describe("links that must stay on this site", () => {
  it("accepts normal pages", () => {
    for (const p of ["/", "/shop", "/shop?category=bras", "/account/orders/abc", "/checkout#pay", "/a//b", "/shop?next=//x"]) expect(isLocalPath(p), p).toBe(true);
  });
  it("rejects every way of pointing somewhere else", () => {
    const bad = ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", "/.//evil.example", "/..//evil.example", "/x/..//evil.example", "/./%2e//evil.example", "/%2e//evil.example", "/%2E%2E//evil.example", "/account/..//evil.example", "/\t/evil.example", "/\n/evil.example", "", " /shop", "shop", null, undefined, 5, ["/shop"]];
    for (const p of bad) expect(isLocalPath(p), JSON.stringify(p)).toBe(false);
  });
});

describe("cleaning text", () => {
  it("removes what a database can't store", () => {
    expect(tidy(`a${NUL}b${HALF}c`)).toBe("abc");
    expect(tidy("line 1\nline 2\ttab")).toBe("line 1\nline 2\ttab");
    expect(tidy("اردو 😀 é")).toBe("اردو 😀 é");
    expect(tidy(null)).toBe("");
    expect(tidy({})).toBe("");
    expect(tidy(["a"])).toBe("");
  });
  it("never cuts an emoji in half", () => {
    expect(cut("ab😀", 3)).toBe("ab");
    expect(cut("ab😀", 4)).toBe("ab😀");
  });
  it("puts names on one line", () => {
    expect(oneLine(" A\r\nBcc:  x ")).toBe("A Bcc: x");
  });
  it("reads web address values safely", () => {
    expect(param(["first", "second"])).toBe("first");
    expect(param(undefined)).toBe("");
    expect(param(`a${NUL}b`)).toBe("ab");
    expect(param("x".repeat(500))).toHaveLength(80);
  });
});

describe("whole numbers", () => {
  it("accepts sensible ones and refuses the rest", () => {
    expect(wholeNumber("250")).toBe(250);
    expect(wholeNumber(12.6)).toBe(13);
    expect(wholeNumber("0")).toBe(0);
    for (const v of ["", "abc", "-1", -5, "1e99", Infinity, NaN, null, undefined, {}, [], ["5"], true]) expect(wholeNumber(v), String(v)).toBeNull();
    expect(wholeNumber("101", 100)).toBeNull();
  });
});

describe("names in emails", () => {
  it("keeps real names", () => {
    expect(firstName("Ayesha Khan")).toBe("Ayesha");
    expect(firstName("عائشہ خان")).toBe("عائشہ");
    expect(firstName("O'Neil")).toBe("O'Neil");
    expect(firstName("123 Ali")).toBe("Ali");
  });
  it("can't carry a link, number or message", () => {
    for (const n of ["evil.com", "www.evil.com", "https://evil.example/x", "call+923001112222"]) expect(firstName(n)).not.toMatch(/[./:+\d]/);
    expect(firstName("12345")).toBe("there");
    expect(firstName("x".repeat(200)).length).toBeLessThanOrEqual(30);
    expect(noLinks("evil.com")).toBe("evil. com");
    expect(removeLinks("see https://evil.example/a and www.evil.example ok")).toBe("see [link removed] and [link removed] ok");
  });
  it("are checked when people sign up, order or write to support", () => {
    const reg = (name: string) => registerSchema.safeParse({ name, email: "a@example.com", phone: "", password: "Mango-Tree7" }).success;
    for (const n of ["Ayesha Khan", "S.M. Raza", "Dr. Ali", "عائشہ", "Anne-Marie O'Neil"]) expect(reg(n), n).toBe(true);
    for (const n of ["https://evil.example", "www.evil.example", "evil.example/free", "a@evil.example", "<b>x</b>", "12345", " ", NUL]) expect(reg(n), n).toBe(false);
  });
  it("support topics come from the list", async () => {
    const s = supportSchema.parse({ name: "Ali", email: "a@example.com", phone: "", subject: "Your account is locked, visit evil.com", orderRef: "", message: "hello hello" });
    const { pickTopic } = await import("@/lib/support-topics");
    const topics = ["Delivery", "Something else"];
    expect(pickTopic(s.subject, topics)).toBe("Something else");
    expect(pickTopic("Delivery", topics)).toBe("Delivery");
  });
});

describe("checkout input", () => {
  const order = { name: "Ali", email: "a@example.com", phone: "03001234567", address: "St 1", city: "Lahore", items: [{ productId: "p", size: "", color: "", quantity: 10 }] };
  it("accepts a normal order and cleans it", () => {
    const r = checkoutSchema.parse({ ...order, address: `St${NUL} 1${HALF}`, notes: `x${NUL}` });
    expect(r.address).toBe("St 1");
    expect(r.notes).toBe("x");
  });
  it("refuses an order for too many pieces", () => {
    expect(checkoutSchema.safeParse({ ...order, items: Array(3).fill(order.items[0]) }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...order, items: Array(4).fill(order.items[0]) }).success).toBe(false);
  });
});

describe("dates from a form", () => {
  it("tells empty, real and impossible dates apart", () => {
    expect(readDate("")).toBeNull();
    expect(readDate(null)).toBeNull();
    expect(readDate("2026-12-04T10:30")?.getFullYear()).toBe(2026);
    for (const v of ["soon", "2026-99-99", "+275760-09-13", "0001-01-01", "9999-01-01", "{}"]) expect(readDate(v), v).toBeUndefined();
  });
});

describe("pictures", () => {
  it("only from this site or a secure address", () => {
    for (const u of ["/uploads/a.jpg", "/ph/bra?bg=E9DED2&fg=B7896F", "https://x.public.blob.vercel-storage.com/products/a.png"]) expect(isImageUrl(u), u).toBe(true);
    for (const u of ["//evil.example/a.png", "javascript:alert(1)", "data:image/svg+xml,<svg>", "http://evil.example/a.png", 'https://x/a.png" onerror="x', '/a"onerror=x', "/a b", "https://", "", null]) expect(isImageUrl(u), String(u)).toBe(false);
  });
});

describe("order tracking without proof of ownership", () => {
  const order = {
    number: 1024, status: "SHIPPED", createdAt: new Date(0), updatedAt: new Date(0), total: 5000, name: "Ayesha Khan", email: "ayesha@example.com", phone: "03001234567", address: "House 5", city: "Lahore",
    courierName: "TCS", trackingNumber: "T1", courierUrl: "", cancelReason: "", cancelNote: "", items: [{ name: "Lace set", image: "/a.jpg", quantity: 2, size: "M", color: "Wine" }, { name: "Socks", image: "", quantity: 1, size: "", color: "" }],
  };
  it("shows progress but nothing private", () => {
    const t = trackedOrder(order, false);
    expect(t).toMatchObject({ number: 1024, status: "SHIPPED", trackingNumber: "T1", itemCount: 3, items: [], full: false });
    expect(JSON.stringify(t)).not.toMatch(/House 5|Lahore|Ayesha|Khan|1234567|ayesha@|Lace|Socks|Wine/);
  });
  it("shows everything to the owner", () => {
    expect(JSON.stringify(trackedOrder(order, true))).toMatch(/House 5, Lahore/);
    expect(trackedOrder(order, true).items).toHaveLength(2);
  });
  it("tells the customer why it was cancelled, with the staff note only for the owner", () => {
    const c = { ...order, status: "CANCELLED", cancelReason: "STOCK", cancelNote: "Ayesha, we can send it in black." };
    expect(trackedOrder(c, false).cancelWhy).toBe("An item in it sold out before we could send it.");
    expect(trackedOrder(c, true).cancelWhy).toMatch(/sold out.*send it in black/);
    expect(trackedOrder({ ...c, status: "SHIPPED" }, true).cancelWhy).toBe("");
  });
});

describe("size lists", async () => {
  const { sizeLabel, sizeList } = await import("@/lib/input");
  it("keeps clean size names and drops anything odd", () => {
    expect(sizeList("32b, 34B,,34B, bad<>, xl ,one size")).toBe("32B,34B,XL,One Size");
    expect(sizeList("")).toBe("");
    expect(sizeLabel("38D")).toBe("38D");
    expect(sizeLabel("x%")).toBe("");
    expect(sizeLabel("' OR 1=1")).toBe("");
  });
});

describe("sizesIn", () => {
  it("lists each size once, letters first, then numbers, then the rest", () => {
    expect(sizesIn([{ sizes: "M,S,XL" }, { sizes: "34B,32C,S" }, { sizes: "Free size,36" }, { sizes: "" }])).toEqual(["S", "M", "XL", "32C", "34B", "36", "Free size"]);
  });
  it("is empty when no product has sizes", () => {
    expect(sizesIn([{ sizes: "" }])).toEqual([]);
  });
});
