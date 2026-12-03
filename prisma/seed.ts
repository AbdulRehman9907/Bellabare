import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { staffPasswordError } from "../src/lib/security";

const db = new PrismaClient();

const ph = (kind: string, bg: string, fg: string) => `/ph/${kind}?bg=${bg}&fg=${fg}`;

const categories = [
  { name: "Bras", slug: "bras", description: "Everyday comfort to occasion lace, in every fit.", kind: "bra", bg: "E9DED2", fg: "B7896F" },
  { name: "Briefs & Panties", slug: "briefs", description: "Soft cottons, seamless cuts and lace trims.", kind: "brief", bg: "E4E0D6", fg: "8C8571" },
  { name: "Lingerie Sets", slug: "sets", description: "Matching pieces made to be worn together.", kind: "set", bg: "EADBD8", fg: "8E4E4A" },
  { name: "Nightwear", slug: "nightwear", description: "Slips, robes and sleep sets for slow evenings.", kind: "slip", bg: "DDE1DE", fg: "6F7F78" },
  { name: "Loungewear", slug: "loungewear", description: "Relaxed layers for home and off-duty days.", kind: "lounge", bg: "E6E1DA", fg: "7A6E62" },
  { name: "Men's Innerwear", slug: "men", description: "Boxers, trunks and briefs in breathable fabrics.", kind: "boxer", bg: "DCDDDF", fg: "4A5361" },
  { name: "Basics & Tees", slug: "basics", description: "Vests, camis and tees you'll reach for daily.", kind: "tee", bg: "ECE7DF", fg: "A79B8A" },
  { name: "Socks", slug: "socks", description: "Ankle, crew and lounge socks in soft knits.", kind: "sock", bg: "E5E2DA", fg: "6B6457" },
];

const C = {
  ivory: { name: "Ivory", hex: "#EFE7DA" },
  nude: { name: "Nude", hex: "#D2B39A" },
  mocha: { name: "Mocha", hex: "#7B5B4A" },
  black: { name: "Black", hex: "#1E1D1B" },
  wine: { name: "Wine", hex: "#6E2A2E" },
  sage: { name: "Sage", hex: "#8E9D8F" },
  navy: { name: "Navy", hex: "#283246" },
  grey: { name: "Heather Grey", hex: "#A6A6A2" },
  blush: { name: "Blush", hex: "#E3C3BC" },
  white: { name: "White", hex: "#F7F6F2" },
};

type P = {
  name: string;
  cat: string;
  price: number;
  compareAt?: number;
  sizes: string;
  colors: { name: string; hex: string }[];
  imgs: [string, string, string][];
  description: string;
  details: string[];
  featured?: boolean;
  stock?: number;
};

const products: P[] = [
  { name: "Everyday T-Shirt Bra", cat: "bras", price: 2490, sizes: "32B,34B,34C,36B,36C,38C", colors: [C.nude, C.black, C.ivory], imgs: [["bra", "E9DED2", "C9A78E"], ["bra", "E6E2DC", "2B2927"], ["bra", "EFE8DD", "DCCDB8"]], description: "A smooth, lightly lined bra that disappears under fitted tops. Soft wireless support designed for all-day wear.", details: ["Lightly padded moulded cups", "Wire-free", "Adjustable straps, 3-hook back closure", "82% nylon, 18% elastane"], featured: true },
  { name: "Lace Plunge Bra", cat: "bras", price: 3290, compareAt: 3990, sizes: "32B,34B,34C,36C,36D", colors: [C.wine, C.black], imgs: [["bra", "EADBD8", "7A3236"], ["bra", "E6E2DC", "1E1D1B"]], description: "Delicate floral lace over a supportive underwire frame with a low, flattering plunge.", details: ["Underwired with removable pads", "Scalloped lace edges", "Hand wash cold"], featured: true },
  { name: "Cotton Bralette", cat: "bras", price: 1690, sizes: "XS,S,M,L,XL", colors: [C.grey, C.ivory, C.sage], imgs: [["bra", "E7E6E2", "A6A6A2"], ["bra", "EFE8DD", "DCCDB8"], ["bra", "DDE1DE", "8E9D8F"]], description: "Unpadded, unwired and impossibly soft. Brushed organic cotton with a wide elastic band.", details: ["95% organic cotton, 5% elastane", "Pull-on style", "Ribbed underband"] },
  { name: "Sports Support Bra", cat: "bras", price: 2890, sizes: "S,M,L,XL", colors: [C.black, C.navy], imgs: [["bra", "E6E2DC", "2B2927"], ["bra", "DCDDDF", "283246"]], description: "Medium-impact support with moisture-wicking fabric for training days and long walks.", details: ["Racerback design", "Removable cups", "Quick-dry performance knit"] },
  { name: "Minimizer Full-Cup Bra", cat: "bras", price: 3490, sizes: "34C,34D,36C,36D,38D,40D", colors: [C.nude, C.black], imgs: [["bra", "E9DED2", "C9A78E"], ["bra", "E6E2DC", "1E1D1B"]], description: "Full coverage with a smoothing silhouette, made for fuller busts that want shape and support.", details: ["Full-cup underwire", "Cushioned straps", "4-hook back closure"] },

  { name: "Seamless Hipster (3-Pack)", cat: "briefs", price: 1890, compareAt: 2290, sizes: "XS,S,M,L,XL", colors: [C.nude, C.black, C.mocha], imgs: [["brief", "E9DED2", "C9A78E"], ["brief", "E6E2DC", "2B2927"], ["brief", "E6DDD6", "7B5B4A"]], description: "Laser-cut edges that leave no lines. A three-pack of your new everyday favourite.", details: ["No-show bonded edges", "Cotton gusset", "Pack of 3"], featured: true },
  { name: "Cotton Bikini Brief", cat: "briefs", price: 690, sizes: "S,M,L,XL", colors: [C.white, C.blush, C.grey], imgs: [["brief", "EEECE6", "F7F6F2"], ["brief", "EFE1DD", "E3C3BC"], ["brief", "E7E6E2", "A6A6A2"]], description: "Breathable combed cotton in a classic mid-rise bikini cut.", details: ["100% combed cotton body", "Soft-touch waistband", "Machine washable"] },
  { name: "Lace Trim Thong", cat: "briefs", price: 890, sizes: "XS,S,M,L", colors: [C.black, C.wine, C.ivory], imgs: [["brief", "E6E2DC", "2B2927"], ["brief", "EADBD8", "7A3236"], ["brief", "EFE8DD", "DCCDB8"]], description: "Micro-modal front with a soft lace waistband. Light, smooth and comfortable.", details: ["Modal blend", "Lace waistband", "Cotton gusset"] },
  { name: "High-Waist Shaping Brief", cat: "briefs", price: 1990, sizes: "S,M,L,XL,XXL", colors: [C.nude, C.black], imgs: [["brief", "E9DED2", "C9A78E"], ["brief", "E6E2DC", "1E1D1B"]], description: "Gentle tummy control with a high, comfortable rise that stays put.", details: ["Firm-control front panel", "Silicone grip waist", "Breathable gusset"] },

  { name: "Isla Lace Set", cat: "sets", price: 4990, compareAt: 5990, sizes: "32B,34B,34C,36C", colors: [C.wine, C.black], imgs: [["set", "EADBD8", "7A3236"], ["set", "E6E2DC", "1E1D1B"]], description: "A balconette bra and matching brief in fine eyelash lace. Made to feel special.", details: ["Balconette underwire bra", "Matching mid-rise brief", "Gift-ready box"], featured: true },
  { name: "Mesh Bralette Set", cat: "sets", price: 3790, sizes: "XS,S,M,L", colors: [C.black, C.blush], imgs: [["set", "E6E2DC", "2B2927"], ["set", "EFE1DD", "D9AFA6"]], description: "Sheer stretch mesh with clean, minimal lines. Wire-free and weightless.", details: ["Unlined triangle bralette", "High-leg brief", "Hand wash"] },
  { name: "Satin Bridal Set", cat: "sets", price: 6490, sizes: "32B,34B,34C,36C,36D", colors: [C.ivory], imgs: [["set", "F1EBE2", "E2D4BF"]], description: "Liquid satin and soft lace in ivory. Our signature piece for the big day.", details: ["Padded plunge bra", "Satin brief with lace back", "Comes in a keepsake box"] },

  { name: "Satin Slip Dress", cat: "nightwear", price: 4290, sizes: "XS,S,M,L,XL", colors: [C.sage, C.black, C.wine], imgs: [["slip", "DDE1DE", "8E9D8F"], ["slip", "E6E2DC", "2B2927"], ["slip", "EADBD8", "7A3236"]], description: "A bias-cut slip in fluid satin that skims the body. Sleep in it, or don't.", details: ["Bias cut", "Adjustable straps", "Midi length"], featured: true },
  { name: "Cotton Pyjama Set", cat: "nightwear", price: 3990, sizes: "XS,S,M,L,XL", colors: [C.navy, C.ivory], imgs: [["lounge", "DCDDDF", "283246"], ["lounge", "EFE8DD", "DCCDB8"]], description: "Crisp cotton poplin shirt and wide-leg trousers with contrast piping.", details: ["100% cotton poplin", "Button-front shirt", "Drawstring trousers"] },
  { name: "Waffle Knit Robe", cat: "nightwear", price: 4590, sizes: "S/M,L/XL", colors: [C.ivory, C.grey], imgs: [["robe", "EFE8DD", "DCCDB8"], ["robe", "E7E6E2", "A6A6A2"]], description: "Light, absorbent waffle cotton with a tie belt and deep pockets.", details: ["Waffle-weave cotton", "Two front pockets", "Knee length"] },
  { name: "Modal Cami & Shorts", cat: "nightwear", price: 2990, sizes: "XS,S,M,L,XL", colors: [C.blush, C.black], imgs: [["slip", "EFE1DD", "D9AFA6"], ["slip", "E6E2DC", "2B2927"]], description: "Silky modal jersey cami with lace edging and matching shorts.", details: ["Modal jersey", "Lace trims", "Elastic waist shorts"] },

  { name: "Ribbed Lounge Pants", cat: "loungewear", price: 2790, sizes: "XS,S,M,L,XL", colors: [C.mocha, C.grey, C.black], imgs: [["lounge", "E6DDD6", "7B5B4A"], ["lounge", "E7E6E2", "A6A6A2"], ["lounge", "E6E2DC", "2B2927"]], description: "Wide-leg ribbed pants with a soft fold-over waist. Home's best uniform.", details: ["Ribbed modal blend", "Fold-over waistband", "Relaxed wide leg"], featured: true },
  { name: "Relaxed Joggers", cat: "loungewear", price: 3190, sizes: "S,M,L,XL,XXL", colors: [C.grey, C.navy], imgs: [["lounge", "E7E6E2", "A6A6A2"], ["lounge", "DCDDDF", "283246"]], description: "Brushed-back fleece joggers with cuffed ankles and side pockets.", details: ["Cotton fleece", "Drawcord waist", "Unisex fit"] },
  { name: "Oversized Lounge Tee", cat: "loungewear", price: 1890, sizes: "S,M,L,XL", colors: [C.ivory, C.sage], imgs: [["tee", "EFE8DD", "DCCDB8"], ["tee", "DDE1DE", "8E9D8F"]], description: "A dropped-shoulder tee in heavyweight cotton jersey.", details: ["240gsm cotton", "Dropped shoulder", "Boxy fit"] },

  { name: "Cotton Stretch Boxer Briefs (3-Pack)", cat: "men", price: 2490, sizes: "S,M,L,XL,XXL", colors: [C.black, C.navy, C.grey], imgs: [["boxer", "E6E2DC", "2B2927"], ["boxer", "DCDDDF", "283246"], ["boxer", "E7E6E2", "A6A6A2"]], description: "Supportive stretch cotton with a soft, flat waistband that won't roll.", details: ["95% cotton, 5% elastane", "Contour pouch", "Pack of 3"], featured: true },
  { name: "Micro Modal Trunks", cat: "men", price: 1290, sizes: "S,M,L,XL", colors: [C.navy, C.black], imgs: [["boxer", "DCDDDF", "283246"], ["boxer", "E6E2DC", "1E1D1B"]], description: "Cool, smooth micro modal in a short trunk length.", details: ["Micro modal blend", "Short leg", "Breathable"] },
  { name: "Classic Briefs (2-Pack)", cat: "men", price: 990, sizes: "S,M,L,XL,XXL", colors: [C.white, C.grey], imgs: [["brief", "EEECE6", "F7F6F2"], ["brief", "E7E6E2", "A6A6A2"]], description: "The essential brief in combed cotton rib.", details: ["Cotton rib", "Pack of 2"] },
  { name: "Woven Cotton Boxers", cat: "men", price: 1490, sizes: "S,M,L,XL", colors: [C.navy, C.sage], imgs: [["boxer", "DCDDDF", "4A5A78"], ["boxer", "DDE1DE", "8E9D8F"]], description: "Loose, breathable woven boxers with a button fly.", details: ["100% cotton poplin", "Button fly", "Relaxed fit"] },

  { name: "Ribbed Tank Vest", cat: "basics", price: 1190, sizes: "XS,S,M,L,XL", colors: [C.white, C.black, C.grey], imgs: [["tee", "EEECE6", "F7F6F2"], ["tee", "E6E2DC", "2B2927"], ["tee", "E7E6E2", "A6A6A2"]], description: "A fitted rib tank for layering or wearing alone.", details: ["Cotton rib", "Slim fit", "Scoop neck"] },
  { name: "Essential Crew Tee", cat: "basics", price: 1490, compareAt: 1790, sizes: "S,M,L,XL,XXL", colors: [C.white, C.navy, C.black], imgs: [["tee", "EEECE6", "F7F6F2"], ["tee", "DCDDDF", "283246"], ["tee", "E6E2DC", "2B2927"]], description: "Midweight cotton jersey crew neck. Simple and well made.", details: ["180gsm cotton", "Regular fit"], featured: true },
  { name: "Seamless Camisole", cat: "basics", price: 1390, sizes: "XS,S,M,L", colors: [C.nude, C.black, C.ivory], imgs: [["slip", "E9DED2", "C9A78E"], ["slip", "E6E2DC", "2B2927"], ["slip", "EFE8DD", "DCCDB8"]], description: "A second-skin cami that works under everything.", details: ["Seamless knit", "Adjustable straps"] },

  { name: "Cotton Ankle Socks (5-Pack)", cat: "socks", price: 990, sizes: "One Size", colors: [C.white, C.grey], imgs: [["sock", "EEECE6", "F7F6F2"], ["sock", "E7E6E2", "A6A6A2"]], description: "Cushioned-sole ankle socks for everyday wear.", details: ["Combed cotton", "Cushioned footbed", "Pack of 5"] },
  { name: "Ribbed Crew Socks (3-Pack)", cat: "socks", price: 890, sizes: "One Size", colors: [C.mocha, C.sage, C.ivory], imgs: [["sock", "E6DDD6", "7B5B4A"], ["sock", "DDE1DE", "8E9D8F"], ["sock", "EFE8DD", "DCCDB8"]], description: "Classic ribbed crew socks in soft earthy tones.", details: ["Cotton blend", "Reinforced heel and toe", "Pack of 3"] },
  { name: "Fluffy Lounge Socks", cat: "socks", price: 790, sizes: "One Size", colors: [C.blush, C.grey], imgs: [["sock", "EFE1DD", "D9AFA6"], ["sock", "E7E6E2", "A6A6A2"]], description: "Cosy, fuzzy socks with grippers on the sole.", details: ["Plush chenille", "Anti-slip sole"], stock: 3 },
];

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");
}

async function main() {
  // .env may point at the live store, so this only ever fills an empty database and never deletes anything
  const [users, products_, orders] = await Promise.all([db.user.count(), db.product.count(), db.order.count()]);
  if (users || products_ || orders) throw new Error("This database already has data, so nothing was changed. Sample data only goes into an empty database.");

  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  const problem = staffPasswordError(password);
  if (!email.includes("@") || problem) throw new Error(`Set ADMIN_EMAIL and ADMIN_PASSWORD first. ${problem ?? ""}`);

  console.log("Seeding Bellabare…");
  await db.user.create({ data: { email, name: "Store Owner", role: "SUPERADMIN", isVerified: true, password: await bcrypt.hash(password, 12) } });

  const catIds: Record<string, string> = {};
  for (const [i, c] of categories.entries()) {
    const row = await db.category.create({
      data: { name: c.name, slug: c.slug, description: c.description, image: ph(c.kind, c.bg, c.fg), sortOrder: i },
    });
    catIds[c.slug] = row.id;
  }

  const created = [];
  for (const [i, p] of products.entries()) {
    const row = await db.product.create({
      data: {
        name: p.name,
        slug: slug(p.name),
        description: p.description,
        details: p.details.join("\n"),
        price: p.price,
        compareAt: p.compareAt ?? null,
        costPrice: Math.round((p.price * 0.42) / 10) * 10,
        sku: `BB-${String(1001 + i)}`,
        stock: p.stock ?? 12 + ((i * 7) % 40),
        sizes: p.sizes,
        colors: JSON.stringify(p.colors),
        images: JSON.stringify(p.imgs.map(([k, bg, fg]) => ph(k, bg, fg))),
        featured: !!p.featured,
        categoryId: catIds[p.cat],
        createdAt: new Date(Date.now() - (products.length - i) * 86400000),
      },
    });
    created.push(row);
  }

  // Sample orders so the dashboard has something to show
  const people = [
    ["Ayesha Khan", "Lahore"], ["Sara Ahmed", "Karachi"], ["Hira Malik", "Islamabad"], ["Bilal Raza", "Lahore"],
    ["Mahnoor Ali", "Faisalabad"], ["Usman Tariq", "Rawalpindi"], ["Zainab Hussain", "Karachi"], ["Fatima Noor", "Multan"],
  ];
  const statuses = ["DELIVERED", "DELIVERED", "SHIPPED", "CONFIRMED", "PENDING", "PENDING", "CANCELLED", "DELIVERED"];
  let number = 1001;
  for (let d = 0; d < 22; d++) {
    const [name, city] = people[d % people.length];
    const email = `${name.split(" ")[0].toLowerCase()}@example.com`;
    const customer = await db.customer.upsert({
      where: { email },
      update: {},
      create: { name, email, phone: "+92 300 1234567", city },
    });
    const picks = [created[(d * 5) % created.length], created[(d * 3 + 2) % created.length]].slice(0, 1 + (d % 2));
    const items = picks.map((p) => ({
      productId: p.id,
      name: p.name,
      image: JSON.parse(p.images)[0] ?? "",
      size: p.sizes.split(",")[0],
      color: JSON.parse(p.colors)[0]?.name ?? "",
      price: p.price,
      costPrice: p.costPrice,
      quantity: 1 + (d % 3 === 0 ? 1 : 0),
    }));
    const costTotal = items.reduce((s, it) => s + it.costPrice * it.quantity, 0);
    const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0);
    const shipping = subtotal >= 5000 ? 0 : 250;
    await db.order.create({
      data: {
        number: number++,
        customerId: customer.id,
        name,
        email,
        phone: customer.phone,
        address: `House ${10 + d}, Street ${d + 2}`,
        city,
        subtotal,
        shipping,
        total: subtotal + shipping,
        costTotal,
        status: statuses[d % statuses.length],
        isPaid: statuses[d % statuses.length] === "DELIVERED",
        courierName: ["SHIPPED", "DELIVERED"].includes(statuses[d % statuses.length]) ? "TCS" : "",
        trackingNumber: ["SHIPPED", "DELIVERED"].includes(statuses[d % statuses.length]) ? `TCS${77310000 + d}` : "",
        createdAt: new Date(Date.now() - Math.floor(d * 0.65) * 86400000 - d * 3600000),
        items: { create: items },
      },
    });
  }

  // Coupons
  await db.coupon.createMany({
    data: [
      { code: "WELCOME10", description: "10% off first order", type: "PERCENTAGE", value: 10, maxDiscount: 1000, isPublic: true, perCustomerLimit: 1 },
      { code: "FREESHIP", description: "Free delivery, no minimum", type: "FREE_SHIPPING", value: 0, perCustomerLimit: 1 },
      { code: "BRIDAL500", description: "Rs. 500 off bridal orders over 5,000", type: "FIXED", value: 500, minOrder: 5000, usageLimit: 50, perCustomerLimit: 1 },
    ],
  });

  // Reviews
  const reviewers = ["Ayesha K.", "Sara A.", "Hira M.", "Mahnoor A.", "Zainab H."];
  const comments = [
    ["Finally a bra that fits", "Comfortable all day and doesn't show under fitted shirts. Ordered a second colour."],
    ["Soft and well made", "The fabric is really soft and has held up well after many washes."],
    ["True to size", "Fits exactly as the size guide said. Packaging was very discreet too."],
    ["Lovely quality", "Looks more expensive than it is. Delivery took three days to Karachi."],
  ];
  for (const [i, p] of created.entries()) {
    if (i % 3 === 2) continue;
    const n = 1 + (i % 3);
    let sum = 0;
    for (let r = 0; r < n; r++) {
      const rating = r === 2 ? 4 : 5;
      sum += rating;
      const [title, comment] = comments[(i + r) % comments.length];
      await db.review.create({ data: { productId: p.id, name: reviewers[(i + r) % reviewers.length], rating, title, comment, verified: r === 0, createdAt: new Date(Date.now() - (i + r) * 86400000) } });
    }
    await db.product.update({ where: { id: p.id }, data: { numReviews: n, rating: Math.round((sum / n) * 10) / 10 } });
  }

  // Ledger: accounts + expenses
  const bank = await db.account.create({ data: { name: "Meezan Business", type: "BANK", bankName: "Meezan Bank", accountNumber: "****4821", balance: 185000, isDefault: true } });
  const cash = await db.account.create({ data: { name: "Cash drawer", type: "CASH", balance: 22000 } });
  const wallet = await db.account.create({ data: { name: "JazzCash", type: "WALLET", accountNumber: "0300****567", balance: 9500 } });
  await db.expense.createMany({
    data: [
      { title: "Fabric restock — cotton & modal", amount: 42000, category: "Inventory", recipient: "Faisalabad Mills", accountId: bank.id, loggedBy: "Store Owner", date: new Date(Date.now() - 9 * 86400000) },
      { title: "Instagram ads", amount: 12000, category: "Marketing", recipient: "Meta", accountId: bank.id, loggedBy: "Store Owner", date: new Date(Date.now() - 6 * 86400000) },
      { title: "TCS courier invoice", amount: 6800, category: "Shipping", recipient: "TCS", accountId: wallet.id, loggedBy: "Store Owner", date: new Date(Date.now() - 4 * 86400000) },
      { title: "Packaging boxes", amount: 3500, category: "Inventory", recipient: "Pack Co.", accountId: cash.id, loggedBy: "Store Owner", date: new Date(Date.now() - 2 * 86400000) },
    ],
  });

  // Partners
  const a = await db.partner.create({ data: { name: "Partner A", splitPct: 60 } });
  const b = await db.partner.create({ data: { name: "Partner B", splitPct: 40 } });
  await db.investment.createMany({
    data: [
      { partnerId: a.id, amount: 300000, source: "Bank Transfer", notes: "Initial capital" },
      { partnerId: b.id, amount: 200000, source: "Bank Transfer", notes: "Initial capital" },
    ],
  });

  // Support inbox
  await db.supportMessage.create({ data: { name: "Hira Malik", email: "hira@example.com", subject: "Size exchange", orderRef: "BB-1003", message: "Hi, the 34B is a little tight. Can I exchange it for 34C?" } });
  await db.supportMessage.create({ data: { name: "Bilal Raza", email: "bilal@example.com", subject: "Delivery time to Quetta", message: "How long does delivery usually take to Quetta?", status: "RESOLVED" } });

  // Storefront: a live deal of the day
  const dealProduct = created.find((p) => p.slug === "satin-slip-dress");
  if (dealProduct) {
    await db.setting.upsert({
      where: { key: "storefront" },
      update: {},
      create: { key: "storefront", value: JSON.stringify({ deal: { active: true, productId: dealProduct.id, price: 3290, endsAt: new Date(Date.now() + 2 * 86400000).toISOString(), title: "Deal of the day" } }) },
    });
  }

  console.log(`Done: ${categories.length} categories, ${products.length} products, 22 orders, coupons, reviews, ledger.`);
  console.log(`Admin login → ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
