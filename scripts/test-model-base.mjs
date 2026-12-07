// scripts/test-model-base.mjs — แยก "ความสูงเสา" ออกจากชื่อรุ่น เพื่อรวมรุ่นตอนแสดงผล
//
// ที่มา (7 ธ.ค. 2569 · เจ้าของถามว่า "ทำไมไม่มีรายการ CPD ในการปิดการขายเลย"):
// HELI ตั้งชื่อรุ่นไม่เหมือนกันระหว่างตระกูล
//   CPCD25-Q22K2 + ช่อง MAST = M300   ← เสาอยู่คนละช่อง รุ่นรวมเป็นก้อนใหญ่
//   CPD25-M300 / CPD25-M400 / ...      ← เสาฝังในชื่อรุ่น รุ่นเดียวแตกเป็นหลายรหัส
// ผล: CPD ขายไป 37 คัน แต่กระจายอยู่ 17 รหัส จึงไม่ติด 12 อันดับแรกสักแถว
//
// เจ้าของเลือก "รวมรุ่นตอนแสดงผล" (7 ธ.ค. 2569) = ไม่แก้ข้อมูลในฐานข้อมูล
// ให้แอปตัดเสาออกจากชื่อรุ่นตอนจัดอันดับ แล้วโชว์เสาเป็นรายละเอียดในแถวแทน
//
// ⚠️ เส้นแบ่งที่สำคัญกว่าตัวการตัด: ท้ายชื่อรุ่นบางอันไม่ใช่เสา
//      M300 ZSM450 = ความสูงเสา        → ตัดได้ รวมรุ่นได้
//      GC6LI-S A6 XAJ4-I = สเปกแบต/ชุดขับ → คนละสินค้า คนละราคา ห้ามรวม
//    ตัดเกิน = รายงานรวมของที่ไม่ควรรวม เจ้าของอ่านยอดผิด
//
// รัน: node scripts/test-model-base.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const out = mkdtempSync(join(tmpdir(), "modelbase-"));
const cleanup = () => rmSync(out, { recursive: true, force: true });
const req = createRequire(import.meta.url);
try {
  execFileSync(process.execPath, [req.resolve("typescript/bin/tsc"),
    "lib/constants.ts",
    "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck"],
    { stdio: "pipe" });
} catch (e) {
  console.error("คอมไพล์ lib/constants.ts ไม่ผ่าน:\n" + String(e.stdout || e.message).slice(0, 1000));
  cleanup();
  process.exit(1);
}
const mod = req(join(out, "constants.js"));
const splitMast = mod.splitMast;
if (typeof splitMast !== "function") {
  console.error('✗ lib/constants.ts ยังไม่มีฟังก์ชัน splitMast — รายงานยังรวมรุ่นให้ไม่ได้');
  cleanup();
  process.exit(1);
}

const cases = [];
const check = (name, ok, why = "") => cases.push([name, !!ok, why]);

// ── ส่วนที่เป็นเสาจริง: ต้องตัดออกจากชื่อรุ่น แล้วบอกได้ว่าเสาอะไร ──────────
for (const [model, base, mast] of [
  ["CPD25-M300", "CPD25", "M300"],
  ["CPD25-M400", "CPD25", "M400"],
  ["CPD35-M600", "CPD35", "M600"],
  ["CPD15-ZSM450", "CPD15", "ZSM450"],
  ["CDD15J-M300", "CDD15J", "M300"],
  ["CBD20-M200", "CBD20", "M200"],
]) {
  const r = splitMast(model);
  check(`1.${model}) ตัดเสาออก → "${base}" + เสา ${mast}`,
    r.base === base && r.mast === mast, `ได้ base "${r.base}" mast "${r.mast}"`);
}

// ── ตัวคุม: ท้ายชื่อรุ่นที่ "ไม่ใช่เสา" ห้ามแตะ ────────────────────────────
//    พวกนี้เป็นสเปกแบต/ชุดขับ รวมเข้าด้วยกันแล้วยอดผิด
for (const spec of [
  "CPD25-GC6LI-S", "CPD35-A7LIH4-S", "CPD35-A6", "CPD25-XAJ4-I",
  "CPD35-GB6LI-S", "CPD20-A7XLIH4-S", "CPCD25-Q22K2", "CPD35-A6liK2-M",
]) {
  const r = splitMast(spec);
  check(`2.${spec}) สเปกแบต/ชุดขับ → ห้ามตัด (ตัวคุม)`,
    r.base === spec && r.mast === "",
    `ตัดเป็น base "${r.base}" mast "${r.mast}" — รวมของคนละราคาเข้าด้วยกัน`);
}

// ── ตัวคุม: ของแปลก ห้ามพังและห้ามกินชื่อรุ่นทั้งก้อน ────────────────────
check("3.1) ชื่อว่าง → ไม่พัง (ตัวคุม)",
  splitMast("").base === "" && splitMast("").mast === "", "ชื่อว่างแล้วพัง");
check("3.2) ค่า null/undefined → ไม่พัง (ตัวคุม)",
  splitMast(null).base === "" && splitMast(undefined).mast === "", "ค่าว่างแล้วพัง");
check('3.3) ชื่อรุ่นที่เป็นเสาล้วน "M300" → ห้ามกินทั้งชื่อ (ตัวคุม)',
  splitMast("M300").base === "M300" && splitMast("M300").mast === "",
  `ได้ base "${splitMast("M300").base}" — เหลือชื่อรุ่นว่าง จัดอันดับไม่ได้`);
check("3.4) เสาไม่ได้อยู่ท้ายชื่อ → ไม่ตัด (ตัวคุม)",
  splitMast("CPD25-M300-X").base === "CPD25-M300-X", `ได้ "${splitMast("CPD25-M300-X").base}"`);
check("3.5) ช่องว่างหัวท้าย → ตัดทิ้ง ไม่ให้แตกเป็นสองรุ่น",
  splitMast("  CPD25-M300  ").base === "CPD25" && splitMast(" CPCD25-Q22K2 ").base === "CPCD25-Q22K2",
  `ได้ "${splitMast("  CPD25-M300  ").base}"`);
check("3.6) เสาตัวพิมพ์เล็ก → อ่านออกและคืนเป็นตัวพิมพ์ใหญ่",
  splitMast("CPD25-m300").base === "CPD25" && splitMast("CPD25-m300").mast === "M300",
  `ได้ base "${splitMast("CPD25-m300").base}" mast "${splitMast("CPD25-m300").mast}"`);

// ── ชื่อรุ่นฐานต้องรวมกันได้ (ใช้ตอนหาพิกัดยกประจำรุ่น) ─────────────────────
const cpd = ["CPD25-M300", "CPD25-M300", "CPD25-M400", "CPD25-ZSM450", "CPD25-M600"];
const grouped = new Set(cpd.map((m) => splitMast(m).base));
check("4) CPD25 ห้าคันต่างเสา → ชื่อรุ่นฐานต้องเป็นอันเดียวกัน",
  grouped.size === 1 && grouped.has("CPD25"), `ได้ ${grouped.size} รุ่น: ${[...grouped].join(", ")}`);
const mixed = ["CPD25-M300", "CPD25-GC6LI-S"];
check("5) เสาต่างกันฐานเดียวกัน แต่สเปกต่างกันต้องยังแยก (ตัวคุม)",
  new Set(mixed.map((m) => splitMast(m).base)).size === 2,
  "ยุบรวมสเปกแบตเข้ากับรุ่นธรรมดา");

// ── ตระกูลไหนแยกแถวตามเสา ตระกูลไหนรวม (7 ธ.ค. 2569 · เจ้าของสั่ง) ──────────
//    "ให้ CPD แยกตามเสา" + "ให้ CDD กับ CBD แยกเสาด้วย" — เสาสูงคนละราคา ต้องเห็นแยก
//    CPCD เจ้าของให้รวมเป็นรุ่นเดียว แล้วแจกแจงเสาใต้ชื่อรุ่น
//    ⚠️ CPD กับ CPCD ต่างกันตัวเดียว เทียบผิดทีเดียวพลิกทั้งรายงาน
const splitsMastRow = mod.splitsMastRow;
if (typeof splitsMastRow !== "function") {
  console.error('✗ lib/constants.ts ยังไม่มีฟังก์ชัน splitsMastRow — แยกตามเสาเฉพาะตระกูลยังทำไม่ได้');
  cleanup();
  process.exit(1);
}
for (const m of [
  "CPD25-M300", "CPD35-M600", "CPD15-ZSM450", "cpd25-m300", "  CPD25-M400  ", "CPD25",
  "CDD15J-M300", "CDD20-M200", "cdd15j-m300",      // รถยกลากกึ่งไฟฟ้า
  "CBD20-M200", "CBD15J-ZSM450", "CBD20J-LI-S",    // รถลาก/ยกไฟฟ้า
]) {
  check(`6.${m.trim()}) ${m.trim().toUpperCase().match(/^[A-Z]+/)[0]} → แยกแถวตามเสา`,
    splitsMastRow(m) === true, "ยังรวมเป็นรุ่นเดียว");
}
for (const m of ["CPCD25-Q22K2", "CPCD25-M300", "CPCD30-M400", "BF25", "EFL251", "CQD15", "CQDM15", "CBS15"]) {
  check(`7.${m}) ${m.match(/^[A-Z]+/i)[0]} → รวมเป็นรุ่นเดียว (ตัวคุม)`, splitsMastRow(m) === false,
    "ถูกแยกตามเสาทั้งที่เจ้าของสั่งให้รวม");
}
check("8) ชื่อว่าง/ค่าว่าง → ไม่แยก ไม่พัง (ตัวคุม)",
  splitsMastRow("") === false && splitsMastRow(null) === false && splitsMastRow(undefined) === false,
  "ค่าว่างแล้วพังหรือแยกมั่ว");

let fail = 0;
for (const [name, ok, why] of cases) { console.log(`${name}: ${ok ? "✓" : "✗ " + why}`); if (!ok) fail++; }
console.log(fail === 0 ? `\nผ่านทั้งหมด ${cases.length}/${cases.length} ข้อ` : `\n✗ ไม่ผ่าน ${fail}/${cases.length} ข้อ`);
cleanup();
process.exitCode = fail === 0 ? 0 : 1;
