// scripts/e2e-top-models-category.mjs — "รุ่นขายดี" ต้องแยกชนิดสินค้าก่อนแยกรุ่น
//
// ที่มา (7 ธ.ค. 2569 · เจ้าของถามว่า "ทำไมไม่มีรายการ CPD ในการปิดการขายเลย"):
// ตารางรุ่นขายดีเอาทุกชนิดรถมาแข่งอันดับกันในตารางเดียว แล้วตัดที่ 12 อันดับแรก
// โฟล์คลิฟท์เครื่องยนต์ (CPCD) รวมเป็นก้อนใหญ่เพราะเก็บเสาไว้คนละช่อง
// ส่วนโฟล์คลิฟท์ไฟฟ้า (CPD) ฝังเสา/สเปกไว้ในชื่อรุ่น เลยแตกเป็น 17 รหัส ตกอันดับหมด
// → ขายไป 37 คันแต่ไม่โผล่สักแถว เจ้าของเลยเข้าใจว่าไม่มีการขายเลย
//
// เจ้าของสั่ง: ให้แยกประเภทสินค้าตามชิปในหน้าสต็อกก่อน แล้วค่อยจัดอันดับรุ่นในชนิดนั้น
//
// รัน: npm run build แล้ว SB_URL=<supabase url> node scripts/e2e-top-models-category.mjs
// ⚠️ ไม่แตะฐานข้อมูลจริง — ดัก request ไป Supabase แล้วตอบข้อมูลปลอมเอง
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const BASE = "/sales-os-app.github.io";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".ico": "image/x-icon", ".svg": "image/svg+xml" };
const srv = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.startsWith(BASE)) p = p.slice(BASE.length);
  let f = join("out", p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
  if (!existsSync(f) && existsSync(f + ".html")) f += ".html";
  if (!existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(f)] ?? "application/octet-stream" });
  res.end(readFileSync(f));
});
await new Promise(r => srv.listen(4337, r));

/**
 * ข้อมูลทดสอบ — จงใจเลียนของจริง:
 *   CPCD25-Q22K2  ×6  โฟล์คลิฟท์ · รุ่นเดียวก้อนใหญ่ (เสาอยู่ช่อง MAST)
 *   CPD25-*       ×5  โฟล์คลิฟท์ · แตกเป็น 5 รหัส รหัสละ 1 คัน ← ตัวที่เคยหาย
 *   CBD20J-LI-S   ×4  รถลากไฟฟ้า · ไม่มีเสาเลย ← ห้ามขึ้นป้าย "เสาไม่ระบุ" รกเปล่าๆ
 *   CDD15J-M*     ×3  สแตกเกอร์ · เสาฝังในชื่อรุ่น ← ต้องแยกแถวตามเสา
 *   BF25          ×3  แฮนด์ลิฟท์ (ช่องชนิดรถ "ว่าง" → ต้องเดาจากรหัสรุ่น ไม่ใช่เหมาเป็นโฟล์คลิฟท์)
 */
const PLAN = [
  ...Array.from({ length: 6 }, (_, i) => ({ sn: `FK${i}`, model: "CPCD25-Q22K2", cat: "Forklift", mast: i < 3 ? "M300" : "M400" })),
  { sn: "EL0", model: "CPD25-M400", cat: "Forklift", mast: "" },
  { sn: "EL1", model: "CPD25-M300", cat: "Forklift", mast: "" },
  { sn: "EL2", model: "CPD25-M600", cat: "Forklift", mast: "" },
  { sn: "EL3", model: "CPD25-GC6LI-S", cat: "Forklift", mast: "" },
  { sn: "EL4", model: "CPD25-XAJ4-I", cat: "Forklift", mast: "" },
  ...Array.from({ length: 4 }, (_, i) => ({ sn: `PT${i}`, model: "CBD20J-LI-S", cat: "Electric Pallet Truck", mast: "" })),
  // ⭐ CDD: เสาฝังในชื่อรุ่น ต้องแยกแถวตามเสา (M300 สองคัน · M200 หนึ่งคัน)
  { sn: "ST0", model: "CDD15J-M300", cat: "Stacker", mast: "" },
  { sn: "ST1", model: "CDD15J-M300", cat: "Stacker", mast: "" },
  { sn: "ST2", model: "CDD15J-M200", cat: "Stacker", mast: "" },
  // ⭐ ตัวคุม: ช่องชนิดรถว่าง — ต้องจัดจากรหัสรุ่น (BF = แฮนด์ลิฟท์) ไม่ใช่ตกเป็นโฟล์คลิฟท์
  ...Array.from({ length: 3 }, (_, i) => ({ sn: `HL${i}`, model: "BF25", cat: "", mast: "" })),
];
const forklifts = PLAN.map(p => ({
  id: p.sn, SN: p.sn, brand: "HELI", model: p.model, status: "ปิดการขายแล้ว",
  capacity: "2.5", height: "3", fuel: "ไฟฟ้า", cost_price: 100000, stock_price: 0,
  created_at: "2026-09-01", received_date: "2026-09-01", vehicle_category: p.cat,
  custom_fields: p.mast ? { MAST: p.mast } : {},
}));
const sales = PLAN.map((p, i) => ({
  id: "s" + i, forklift_id: p.sn, forklift_unit_no: p.sn, forklift_brand: "HELI",
  forklift_model: p.model, sales_staff: "เซลล์ทดสอบ", customer_name: "ลูกค้า " + i,
  actual_sale: 300000, deposit: 0, delivery_date: "2026-09-20",
  sale_status: "ปิดการขาย/จัดส่งแล้ว", created_at: "2026-09-20T00:00:00.000Z",
  payment_received_date: "2026-09-25", custom_fields: {},
}));

const browser = await chromium.launch({ channel: "msedge" });
const ctx = await browser.newContext();
const SB = new URL(process.env.SB_URL || "https://x.supabase.co").host;
const json = (r, b) => r.fulfill({ status: 200, contentType: "application/json", headers: { "content-range": "0-0/*" }, body: JSON.stringify(b) });
await ctx.route("**://" + SB + "/**", async r => {
  const u = r.request().url();
  if (u.includes("/auth/v1/")) return json(r, { id: "t", email: "t@t.com", aud: "authenticated", role: "authenticated", user: { id: "t", email: "t@t.com" } });
  // แดชบอร์ดเปิดได้เฉพาะแอดมิน/ฝ่ายสต็อก — ตอบสิทธิ์ปลอมให้ผ่านด่าน (ไม่แตะสิทธิ์จริง)
  if (u.includes("/rpc/my_access")) return json(r, { user: { name: "ทดสอบ", role: "stock", status: "approved" }, is_admin: true });
  if (u.includes("/rest/v1/app_config")) return json(r, { data: { adminEmails: ["t@t.com"] } });
  if (u.includes("/rest/v1/forklifts")) return json(r, forklifts);
  if (u.includes("/rest/v1/sales")) return json(r, sales);
  return json(r, []);
});

const page = await ctx.newPage();
const errs = [];
page.on("pageerror", e => errs.push(String(e).slice(0, 160)));
await page.goto("http://localhost:4337" + BASE + "/stock/login/", { waitUntil: "domcontentloaded" });
await page.evaluate(sb => {
  localStorage.setItem("stock_user", JSON.stringify({ name: "ทดสอบ", email: "t@t.com" }));
  localStorage.setItem("sales_user", JSON.stringify({ name: "ทดสอบ", email: "t@t.com", target_monthly: 0 }));
  // หน้าแดชบอร์ดมีด่านล็อกอิน Google ของตัวเอง — จำสถานะ "เข้าแล้ว" ไว้
  localStorage.setItem("dash_auth", "1");
  localStorage.setItem("dash_user", JSON.stringify({ name: "ทดสอบ", email: "t@t.com" }));
  try {
    const ref = new URL(sb).hostname.split(".")[0];
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const b64 = o => btoa(JSON.stringify(o)).replace(/=+$/, "");
    localStorage.setItem("sb-" + ref + "-auth-token", JSON.stringify({
      access_token: b64({ alg: "HS256" }) + "." + b64({ sub: "t", email: "t@t.com", exp, role: "authenticated" }) + ".x",
      refresh_token: "r", expires_at: exp, expires_in: 86400, token_type: "bearer",
      user: { id: "t", email: "t@t.com", aud: "authenticated", role: "authenticated" },
    }));
  } catch { /* ข้าม */ }
}, process.env.SB_URL || "https://x.supabase.co");

await page.goto("http://localhost:4337" + BASE + "/dashboard/", { waitUntil: "load" });
await page.waitForTimeout(3000);

const fail = [];
const ok = (name, pass, why = "") => { console.log(`${name}: ${pass ? "✓" : "✗ " + why}`); if (!pass) fail.push(name); };
const chip = n => page.locator(`[data-cat-chip="${n}"]`).first();
const rows = () => page.locator("[data-top-model]");
const rowText = async () => (await rows().allInnerTexts()).join(" | ").replace(/\s+/g, " ");

// 1) มีแถวชิปแยกชนิดสินค้า
const nChips = await page.locator("[data-cat-chip]").count();
if (!nChips) {
  console.log("1) มีชิปแยกชนิดสินค้าเหนือตารางรุ่นขายดี: ✗ ไม่เจอชิปเลย — ตารางยังเอาทุกชนิดมาแข่งกันในตารางเดียว");
  console.log("\n✗ ไม่ผ่าน 1/11 ข้อ");
  await browser.close(); srv.close(); process.exit(1);
}
ok("1) มีชิปแยกชนิดสินค้าเหนือตารางรุ่นขายดี", nChips >= 3, `เจอ ${nChips} ชิป`);

// 2) ตัวเลขบนชิปตรงกับจำนวนที่ขายจริงของชนิดนั้น
const txt = async l => (await l.innerText()).replace(/\s+/g, " ");
const all = await txt(chip("all"));
const fk = await txt(chip("Forklift"));
const pt = await txt(chip("Electric Pallet Truck"));
const hl = await txt(chip("Handlift"));
const st = await txt(chip("Stacker"));
ok("2) ตัวเลขบนชิปตรงกับยอดขายจริง",
  /21/.test(all) && /11/.test(fk) && /\b4\b/.test(pt) && /\b3\b/.test(hl) && /\b3\b/.test(st),
  `ควรเป็น ทุกชนิด 21 · โฟล์คลิฟท์ 11 · รถลากไฟฟ้า 4 · แฮนด์ลิฟท์ 3 · สแตกเกอร์ 3 · ได้ "${all}" "${fk}" "${pt}" "${hl}" "${st}"`);

// ⭐ 3) รูที่ทำให้ CPD หาย — เลือกโฟล์คลิฟท์แล้ว CPD ต้องโผล่
await chip("Forklift").click();
await page.waitForTimeout(600);
const fkRows = await rowText();
ok("3) เลือกโฟล์คลิฟท์ → รุ่น CPD ต้องขึ้นในตาราง",
  /CPD25/.test(fkRows),
  `ไม่เจอ CPD เลย — เห็น "${fkRows.slice(0, 160)}"`);

// 4) ตัวคุม: เลือกชนิดหนึ่งแล้วต้องไม่มีรุ่นของชนิดอื่นปน
ok("4) เลือกโฟล์คลิฟท์ → ห้ามมีรุ่นชนิดอื่นปน (ตัวคุม)",
  !/CBD20J|BF25/.test(fkRows),
  `มีรุ่นชนิดอื่นปนอยู่ — "${fkRows.slice(0, 160)}"`);

// 5) ตัวคุม: ช่องชนิดรถว่าง ต้องจัดจากรหัสรุ่น ไม่ใช่เหมาเป็นโฟล์คลิฟท์
await chip("Handlift").click();
await page.waitForTimeout(600);
const hlRows = await rowText();
ok("5) ชนิดรถว่าง → จัดจากรหัสรุ่น (BF25 = แฮนด์ลิฟท์) (ตัวคุม)",
  /BF25/.test(hlRows) && !/CPCD|CPD25/.test(hlRows),
  `BF25 ควรอยู่ในแฮนด์ลิฟท์ ไม่ใช่โฟล์คลิฟท์ — เห็น "${hlRows.slice(0, 160)}"`);

/**
 * ── แยก/รวมรุ่นตามเสา แยกกติกาตามตระกูล (7 ธ.ค. 2569 · เจ้าของสั่ง) ──
 * "ให้ CPD แยกตามเสา" — CPD (โฟล์คลิฟท์ไฟฟ้า) เสาสูงคนละราคา ต้องเห็นเป็นแถวแยก
 * CPCD (เครื่องยนต์) เจ้าของให้รวมเป็นรุ่นเดียว แล้วแจกแจงเสาใต้ชื่อรุ่น
 * ⚠️ CPD กับ CPCD ต่างกันตัวอักษรเดียว สลับกันทีเดียวพลิกทั้งรายงาน
 * ทั้งหมดนี้ทำที่การแสดงผล ไม่แก้ข้อมูล — ใบขายย้อนหลังไม่ถูกแตะ
 */
await chip("Forklift").click();
await page.waitForTimeout(600);
const rowOf = sel => page.locator(`[data-top-model^="${sel}"]`);
const oneRow = async sel => {
  const l = rowOf(sel);
  const n = await l.count();
  return { n, text: n ? (await l.first().innerText()).replace(/\s+/g, " ") : "(ไม่มีแถวนี้)" };
};

// ⭐ 6) CPD สามคันต่างเสา (M300/M400/M600) ต้องเป็น 3 แถว และป้ายบอกเสากำกับ
const cpdRows = rowOf("HELI CPD25 ·");
const nCpd = await cpdRows.count();
const cpdText = nCpd ? (await cpdRows.allInnerTexts()).join(" | ").replace(/\s+/g, " ") : "(ไม่มีแถวนี้)";
ok("6) CPD ต่างเสา → แยกเป็นแถวตามเสา และป้ายบอกเสา",
  nCpd === 3 && /เสา M300/.test(cpdText) && /เสา M400/.test(cpdText) && /เสา M600/.test(cpdText),
  `ควรได้ 3 แถว (เสา M300/M400/M600) ได้ ${nCpd} แถว — "${cpdText.slice(0, 180)}"`);

// 7) ตัวคุม: CPCD เก็บเสาไว้ช่อง MAST → ต้องรวมแถวเดียว แล้วแจกแจงเสาใต้ชื่อรุ่น
const cpcd = await oneRow("HELI CPCD25-Q22K2");
ok("7) CPCD → รวมแถวเดียว 6 คัน แจกแจง M300 ×3 · M400 ×3 (ตัวคุม)",
  cpcd.n === 1 && /6 คัน/.test(cpcd.text) && /M300 ×3/.test(cpcd.text) && /M400 ×3/.test(cpcd.text),
  `เจอ ${cpcd.n} แถว — "${cpcd.text.slice(0, 140)}" (เผลอเอากติกา CPD ไปใช้กับ CPCD)`);

// 8) ตัวคุม: สเปกแบต/ชุดขับต่างกัน = คนละสินค้า คนละราคา ห้ามยุบรวมเข้า CPD25
const spec1 = await oneRow("HELI CPD25-GC6LI-S");
const spec2 = await oneRow("HELI CPD25-XAJ4-I");
ok("8) สเปกแบต/ชุดขับต่างกัน → ต้องยังแยกแถว (ตัวคุม)",
  spec1.n === 1 && spec2.n === 1 && /1 คัน/.test(spec1.text) && /1 คัน/.test(spec2.text),
  `GC6LI-S ${spec1.n} แถว / XAJ4-I ${spec2.n} แถว — ยุบรวมของคนละราคาเข้าด้วยกัน`);

// ⭐ 9) ตัวคุม (สำคัญ): แยกตามเสาแล้ว CPD ต้องยังไม่หายจากตาราง
//      นี่คืออาการที่เจ้าของเจอตอนแรก — ชิปแยกชนิดต้องกันไว้ให้ได้
const fkAfter = await rowText();
ok("9) แยกตามเสาแล้ว CPD ต้องยังโผล่ในตารางโฟล์คลิฟท์ (ตัวคุม)",
  /CPD25/.test(fkAfter) && (await rows().count()) >= 5,
  `CPD หายจากตารางอีกแล้ว — เห็น "${fkAfter.slice(0, 180)}"`);

// ── 10-11) CDD/CBD (7 ธ.ค. 2569 · เจ้าของสั่ง "ให้ CDD กับ CBD แยกเสาด้วย") ──
// 10) CDD เสาฝังในชื่อรุ่น → แยกแถวตามเสา M300 ×2 คนละแถวกับ M200 ×1
await chip("Stacker").click();
await page.waitForTimeout(600);
const cddRows = rowOf("HELI CDD15J ·");
const nCdd = await cddRows.count();
const cddText = nCdd ? (await cddRows.allInnerTexts()).join(" | ").replace(/\s+/g, " ") : "(ไม่มีแถวนี้)";
ok("10) CDD แยกแถวตามเสา → เสา M300 2 คัน · เสา M200 1 คัน",
  nCdd === 2 && /เสา M300/.test(cddText) && /เสา M200/.test(cddText)
    && /2 คัน/.test(cddText) && /1 คัน/.test(cddText),
  `ควรได้ 2 แถว ได้ ${nCdd} แถว — "${cddText.slice(0, 180)}"`);

// ⭐ 11) ตัวคุม: CBD อยู่ในตระกูลที่แยกตามเสา แต่รถลากพาเลทไม่มีเสาตั้งแต่ต้น
//        → ต้องรวมแถวเดียว 4 คัน และ **ห้าม** มีคำว่า "เสาไม่ระบุ" โผล่มารกจอ
await chip("Electric Pallet Truck").click();
await page.waitForTimeout(600);
const cbd = await oneRow("HELI CBD20J-LI-S");
ok("11) CBD ที่ไม่มีเสาเลย → รวมแถวเดียว 4 คัน ห้ามขึ้น \"เสาไม่ระบุ\" (ตัวคุม)",
  cbd.n === 1 && /4 คัน/.test(cbd.text) && !/ไม่ระบุ/.test(cbd.text),
  `เจอ ${cbd.n} แถว — "${cbd.text.slice(0, 160)}"`);

if (errs.length) console.log("error:", [...new Set(errs)].slice(0, 2).join(" | "));
console.log(fail.length === 0 ? "\nผ่านทั้งหมด 11/11 ข้อ" : `\n✗ ไม่ผ่าน ${fail.length}/11 ข้อ`);
await browser.close(); srv.close();
process.exitCode = fail.length === 0 ? 0 : 1;
