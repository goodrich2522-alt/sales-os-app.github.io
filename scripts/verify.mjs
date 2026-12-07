// scripts/verify.mjs — ด่านตรวจก่อนขึ้นระบบ รันทีเดียวจบ
//
// ที่มา (3 ต.ค. 2569 · ผู้ใช้สั่ง "ห้ามทำผิดบ่อย ตรวจสอบให้เสถียร"):
// สัปดาห์นี้มีของหลุดขึ้นเว็บหลายครั้ง ทั้งที่ตรวจทีละอย่างก็ผ่าน
//   · เรียกตัวแปรก่อนประกาศ → หน้าสต็อกล้มทั้งหน้าตอนกดนำเข้าเอกสาร
//   · ชื่อคอลัมน์ไม่มีจริง   → ใบขายไม่โหลดเลยทั้งระบบ
//   · ลืมใส่ dependency     → ปุ่มกรองกดแล้วรายการไม่เปลี่ยน
//   · อ่านจากสำเนาเก่า      → กรอกประกันแล้วยังกดปิดการขายไม่ได้
// ทุกตัวจับได้ด้วยการ "เปิดหน้าจริงแล้วกดจริง" ซึ่งเมื่อก่อนไม่ได้ทำทุกครั้ง
//
// รัน: npm run verify      (ต้องผ่านทุกข้อก่อน push)

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LINT_BASELINE = ".lint-baseline.json";
const line = "─".repeat(64);
const steps = [];
let failed = 0;

/** รัน 1 ขั้น · คืน true เมื่อผ่าน */
function step(name, fn, { optional = false } = {}) {
  process.stdout.write(`▶ ${name} … `);
  const t0 = Date.now();
  try {
    const note = fn() ?? "";
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`ผ่าน (${sec}s)${note ? " · " + note : ""}`);
    steps.push({ name, ok: true, note });
    return true;
  } catch (e) {
    const sec = ((Date.now() - t0) / 1000).toFixed(1);
    const msg = String(e.stdout || e.message || e).split("\n").filter(Boolean).slice(-6).join("\n     ");
    console.log(`${optional ? "ข้าม" : "ไม่ผ่าน"} (${sec}s)`);
    console.log("     " + msg);
    steps.push({ name, ok: false, optional, msg });
    if (!optional) failed++;
    return false;
  }
}

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { shell: true, encoding: "utf8", stdio: "pipe", maxBuffer: 32 * 1024 * 1024, ...opts });

console.log(line);
console.log("ตรวจก่อนขึ้นระบบ — ต้องผ่านทุกข้อ");
console.log(line);

// 1) ชนิดข้อมูล
step("ชนิดข้อมูล (tsc)", () => { run("npx", ["tsc", "--noEmit"]); });

// 2) ลำดับโค้ด — เรียกตัวแปรก่อนประกาศ
step("ลำดับโค้ด (ตัวแปรก่อนประกาศ)", () => { run("node", ["scripts/check-render-order.mjs"]); });

// 3) ชื่อคอลัมน์ตรงกับฐานข้อมูลจริง
step("ชื่อคอลัมน์ในฐานข้อมูล", () => { run("node", ["scripts/check-columns.mjs"]); });

// (27 พ.ย. 2569) repo เป็น public แต่ .gitignore ไม่ได้กัน .sql — ราคาทุน/ชื่อลูกค้าหลุดขึ้นไป 3 ไฟล์
step("ไม่มีข้อมูลธุรกิจจริงใน repo สาธารณะ", () => {
  const out = run("node", ["scripts/check-no-data-leak.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) ไฟล์/.exec(out);
  if (!m) throw new Error(out.split("\n").slice(0, 10).join("\n"));
  return `${m[1]} ไฟล์`;
});

// 4) eslint — ห้ามมี error เพิ่มจากเดิม (ของเดิมค้างอยู่ ยังไม่ไล่แก้)
step("eslint (ห้าม error เพิ่ม)", () => {
  // เขียนผลลง ไฟล์ ไม่รับทาง stdout — ผลเป็น JSON เกือบ 1 MB ซึ่งเกินบัฟเฟอร์ของ child process
  const tmp = join(tmpdir(), "eslint-verify.json");
  try { run("npx", ["eslint", "app/", "components/", "lib/", "-f", "json", "-o", tmp]); } catch { /* มี error = exit 1 ปกติ */ }
  const files = JSON.parse(existsSync(tmp) ? readFileSync(tmp, "utf8") || "[]" : "[]");
  const errors = files.reduce((n, f) => n + f.messages.filter(m => m.severity === 2).length, 0);
  const base = existsSync(LINT_BASELINE) ? JSON.parse(readFileSync(LINT_BASELINE, "utf8")).errors : null;
  if (base === null) {
    writeFileSync(LINT_BASELINE, JSON.stringify({ errors, at: new Date().toISOString().slice(0, 10) }, null, 2) + "\n");
    return `บันทึกค่าตั้งต้น ${errors} error`;
  }
  if (errors > base) throw new Error(`error เพิ่มจาก ${base} เป็น ${errors} — แก้ของใหม่ก่อน`);
  if (errors < base) {
    writeFileSync(LINT_BASELINE, JSON.stringify({ errors, at: new Date().toISOString().slice(0, 10) }, null, 2) + "\n");
    return `ลดลงเหลือ ${errors} (เดิม ${base}) · อัปเดตค่าตั้งต้นให้แล้ว`;
  }
  return `${errors} error (เท่าเดิม)`;
});

// 5) ชุดทดสอบตัวอ่านเอกสาร
step("ตัวอ่านใบ PI/ใบกำกับภาษี", () => {
  const out = run("node", ["scripts/test-quote-parsers.mjs"]);
  const m = /ผ่าน (\d+)\/(\d+) ใบ/.exec(out);
  if (!m || m[1] !== m[2]) throw new Error(out.split("\n").slice(-3).join("\n"));
  return `${m[1]}/${m[2]} ใบ`;
});
step("ตัวอ่านใบขายย้อนหลัง", () => {
  const out = run("node", ["scripts/test-sales-import.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) ข้อ/.exec(out);
  if (!m) throw new Error(out.split("\n").slice(-3).join("\n"));
  return `${m[1]}/${m[2]} ข้อ`;
});
// (27 พ.ย. 2569) ปิดดีลแล้วระบบเติมข้อมูลรับประกันให้เอง — แต่ต้องเติมเฉพาะส่วนที่ "แน่"
step("เติมข้อมูลรับประกันอัตโนมัติ (เส้นแบ่งของที่เดาได้/ไม่ได้)", () => {
  const out = run("node", ["scripts/test-warranty-autofill.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) ข้อ/.exec(out);
  if (!m) throw new Error(out.split("\n").filter(l => l.includes("✗")).slice(0, 4).join("\n"));
  return `${m[1]}/${m[2]} ข้อ`;
});
// (27 พ.ย. 2569) รอบเช็ค: ลงรอบเดียว รอบถัดไปต้องคำนวณต่อเอง + วันต้องไม่เพี้ยนเพราะโซนเวลา
step("รอบเข้าเช็ค (คำนวณรอบถัดไปอัตโนมัติ · วันครบกำหนดไม่เพี้ยน)", () => {
  const out = run("node", ["scripts/test-warranty-rounds.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) ข้อ/.exec(out);
  if (!m) throw new Error(out.split("\n").filter(l => l.includes("✗")).slice(0, 4).join("\n"));
  return `${m[1]}/${m[2]} ข้อ`;
});
// (27 พ.ย. 2569) บัญชีพิมพ์หมายเหตุต่อท้ายช่องวันที่ → อ่านไม่ออก เงินเข้าแล้วแต่แอปไม่รู้
step("อ่านวันที่รับเงินจากไฟล์บัญชี (เส้นแบ่งรับแล้ว/ยังไม่รับ)", () => {
  const out = run("node", ["scripts/test-payment-date.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) ข้อ/.exec(out);
  if (!m) throw new Error(out.split("\n").filter(l => l.includes("✗")).slice(0, 4).join("\n"));
  return `${m[1]}/${m[2]} ข้อ`;
});
// (7 ธ.ค. 2569) เสาในชื่อรุ่น — CPD/CDD/CBD แยกแถวตามเสา ตระกูลอื่นรวม · ห้ามกินสเปกแบต/ชุดขับ
step("เสาในชื่อรุ่น (CPD/CDD/CBD แยกตามเสา · ตระกูลอื่นรวม)", () => {
  const out = run("node", ["scripts/test-model-base.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) ข้อ/.exec(out);
  if (!m) throw new Error(out.split("\n").filter(l => l.includes("✗")).slice(0, 4).join("\n"));
  return `${m[1]}/${m[2]} ข้อ`;
});
step("จำแนกกลุ่มค่าคอมจากรุ่นรถ", () => {
  const out = run("node", ["scripts/test-commission-group.mjs"]);
  const m = /ผ่านทั้งหมด (\d+)\/(\d+) รุ่น/.exec(out);
  if (!m) throw new Error(out.split("\n").slice(-6).join("\n"));
  return `${m[1]}/${m[2]} รุ่น`;
});

// 6) build — ต้องผ่านก่อนถึงจะทดสอบหน้าจริงได้
const built = step("build", () => {
  const out = run("npm", ["run", "build"]);
  if (!/Compiled successfully/.test(out)) throw new Error(out.split("\n").slice(-8).join("\n"));
});

// 7) เปิดหน้าจริงในเบราว์เซอร์แล้วกดจริง — ด่านที่จับบั๊กได้จริงที่สุด
if (built) {
  const env = { ...process.env };
  if (!env.SB_URL && existsSync(".env.local")) {
    const m = /NEXT_PUBLIC_SUPABASE_URL\s*=\s*(.+)/.exec(readFileSync(".env.local", "utf8"));
    if (m) env.SB_URL = m[1].trim().replace(/^["']|["']$/g, "");
  }
  step("หน้าสต็อก: เปิดได้ · ไม่แครช · ปุ่มกรองใช้ได้", () => {
    const out = run("node", ["scripts/perf-check.mjs"], { env: { ...env, CLICK: "1", IMG_KB: "10", N_INS: "5", N_SL: "200" } });
    if (/แครช: true/.test(out)) throw new Error("หน้าแครช");
    const mem = /หน่วยความจำ JS: (\d+) MB/.exec(out);
    if (mem && Number(mem[1]) > 150) throw new Error(`หน่วยความจำสูงผิดปกติ ${mem[1]} MB`);
    const grow = [...out.matchAll(/ที่ \d+ วิ: (\d+) MB/g)].map(x => Number(x[1]));
    if (grow.length >= 2 && grow[grow.length - 1] > grow[0] * 3) throw new Error("หน่วยความจำไต่ขึ้นเรื่อย ๆ (น่าจะวนไม่รู้จบ)");
    const filt = [...out.matchAll(/แสดง (\d+) จาก/g)].map(x => Number(x[1]));
    if (filt.length >= 2 && new Set(filt).size === 1) throw new Error("กดปุ่มกรองแล้วรายการไม่เปลี่ยน");
    return mem ? `${mem[1]} MB` : "";
  });
  step("ฝ่ายสต็อกปิดการขายแทนฝ่ายขายได้", () => {
    const out = run("node", ["scripts/e2e-close-for-staff.mjs"], { env });
    if (!/✓ ขึ้นแล้ว/.test(out)) throw new Error(out.split("\n").slice(-4).join("\n"));
  });
  step("กรอกประกันแล้วปิดการขายได้ทันที", () => {
    const out = run("node", ["scripts/e2e-warranty-gate.mjs"], { env });
    if (!/✓ หายแล้ว/.test(out) || !/✓ ไม่ติด/.test(out)) throw new Error(out.split("\n").slice(-4).join("\n"));
  });
  // (27 พ.ย. 2569) แก้ตรรกะรอบเช็คใน lib แล้ว ต้องพิสูจน์ว่าหน้าจอต่อสายถึงจริง ไม่ใช่แก้แล้วคนใช้ไม่เห็น
  step("ลงรอบเช็ค 1 รอบ → รอบถัดไปขยับให้เองบนหน้าจอ", () => {
    const out = run("node", ["scripts/e2e-warranty-rounds.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("ติ๊กเช็คแล้วไม่ลงวันให้ — รอบถัดไปจะนับจากกำหนดเดิม ตารางเพี้ยนสะสม\n" + out.split("\n").slice(-6).join("\n"));
    if (!/2\).*✓/.test(out)) throw new Error("รอบถัดไปไม่ขยับตามวันเข้าจริง\n" + out.split("\n").slice(-6).join("\n"));
    if (!/3\).*✓/.test(out)) throw new Error("ไม่มีบรรทัดสรุปรอบถัดไป ต้องไล่อ่านทีละรอบเอง");
    if (!/4\).*✓/.test(out)) throw new Error("ติ๊กออกแล้วลบวันที่ที่คนกรอกทิ้ง");
    if (!/5\).*✓/.test(out)) throw new Error("ลงวันเข้าจริงแล้วไม่นับว่าเช็ค — ระบบจะเตือนรอบที่เช็คไปแล้ว");
  });
  // (7 ธ.ค. 2569) CPD ขายไป 37 คันแต่ไม่โผล่ในรุ่นขายดีเลย — ทุกชนิดแข่งอันดับในตารางเดียว
  //               + ชื่อรุ่น CPD ฝังความสูงเสาไว้ จึงแตกเป็นรหัสละไม่กี่คัน
  step("รุ่นขายดี: แยกชนิดสินค้า + กติกาเสาตามตระกูล", () => {
    const out = run("node", ["scripts/e2e-top-models-category.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("ไม่มีชิปแยกชนิดสินค้า — ชนิดที่ตั้งชื่อรุ่นละเอียดจะถูกกองใหญ่กลบตลอด\n" + out.split("\n").slice(-6).join("\n"));
    if (!/2\).*✓/.test(out)) throw new Error("ตัวเลขบนชิปไม่ตรงกับยอดขายจริง");
    if (!/3\).*✓/.test(out)) throw new Error("เลือกชนิดแล้วรุ่นที่ควรอยู่ในชนิดนั้นยังไม่ขึ้น");
    if (!/4\).*✓/.test(out)) throw new Error("เลือกชนิดหนึ่งแล้วมีรุ่นชนิดอื่นปน");
    if (!/5\).*✓/.test(out)) throw new Error("ชนิดรถว่างถูกเหมาเป็นโฟล์คลิฟท์ แทนที่จะเดาจากรหัสรุ่น");
    if (!/6\).*✓/.test(out)) throw new Error("CPD ไม่ได้แยกแถวตามเสา หรือป้ายไม่บอกเสา — เสา CPD คนละราคา เจ้าของต้องเห็นแยก");
    if (!/10\).*✓/.test(out)) throw new Error("CDD ไม่ได้แยกแถวตามเสา (เจ้าของสั่งให้แยกเหมือน CPD)");
    if (!/11\).*✓/.test(out)) throw new Error('รุ่นที่ไม่มีเสาเลย (รถลากพาเลท) ขึ้นป้าย "เสาไม่ระบุ" รกเปล่าๆ หรือถูกแยกแถวทั้งที่ไม่มีเสา');
    if (!/7\).*✓/.test(out)) throw new Error("CPCD ต้องรวมแถวเดียวแล้วแจกแจงเสาใต้ชื่อรุ่น — เผลอเอากติกา CPD ไปใช้");
    if (!/8\).*✓/.test(out)) throw new Error("ยุบรวมสเปกแบต/ชุดขับเข้าด้วยกัน — คนละสินค้า คนละราคา ยอดจะผิด");
    if (!/9\).*✓/.test(out)) throw new Error("แยกตามเสาแล้ว CPD หายจากตารางอีก — อาการเดิมที่เจ้าของเจอ");
  });
  // (29 ต.ค. 2569) ติ๊กของแถมแล้วขึ้น "Could not find the 'freebie' column of 'sales'" — ดีลไม่ลงเลย
  step("ใบขายต้องส่งเฉพาะคอลัมน์จริง", () => {
    const out = run("node", ["scripts/e2e-sale-extra-fields.mjs"], { env });
    if (!/1\) คีย์ที่ไม่ใช่คอลัมน์จริง: ✓/.test(out)) throw new Error("ส่งคีย์ที่ไม่มีคอลัมน์จริงขึ้นไป ฐานข้อมูลจะตีกลับทั้งใบ\n" + out.split("\n").slice(-6).join("\n"));
    if (!/2\) ค่าที่กรอกถูกเก็บไว้: ✓/.test(out)) throw new Error("ของแถม/ค่าขนส่งหายไประหว่างบันทึก — กำไรจะคำนวณผิด\n" + out.split("\n").slice(-6).join("\n"));
    if (!/3\).*✓ ไม่ขึ้น/.test(out)) throw new Error("ขึ้นแถบแดงบันทึกไม่สำเร็จ");
  });
  // (3 ต.ค. 2569) รถ 010253T1376 ขึ้น "ปิดการขายแล้ว" แต่ไม่มีดีล — ใบขายลงไม่สำเร็จแต่สถานะรถลงสำเร็จ
  step("ใบขายลงไม่ได้ → ห้ามตั้งรถเป็นขายแล้ว", () => {
    const out = run("node", ["scripts/e2e-sale-write-fail.mjs"], { env });
    if (!/✓ ไม่หลุด/.test(out)) throw new Error("ตั้งสถานะรถเป็นขายแล้วทั้งที่ใบขายไม่ลง — จะได้รถขายแล้วไม่มีใบขาย\n" + out.split("\n").slice(-5).join("\n"));
    if (!/2\) แถบแดงเตือนผู้ใช้: ✓/.test(out)) throw new Error("ไม่ขึ้นแถบแดง ผู้ใช้เข้าใจว่าบันทึกสำเร็จ");
    if (!/3\).*✓/.test(out)) throw new Error("ตัวนับ “ขายไปแล้ว” บนจอขึ้นทั้งที่บันทึกไม่สำเร็จ");
  });
  // (21 ต.ค. 2569) deploy แล้วแต่เบราว์เซอร์ยังใช้ไฟล์เก่า ไล่บั๊กที่แก้ไปแล้วเสียเวลาหลายรอบ
  step("มีเวอร์ชันใหม่ → ต้องบอกผู้ใช้", () => {
    const out = run("node", ["scripts/e2e-update-prompt.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("ไม่ขึ้นแถบบอกเวอร์ชันใหม่ ผู้ใช้จะใช้ของเก่าต่อโดยไม่รู้ตัว");
    if (!/3\).*✓/.test(out)) throw new Error("กดอัปเดตแล้วไม่ได้โหลดใหม่พร้อมกันแคช");
  });
  // (28 ต.ค. 2569) โหลดข้อมูลจริงไม่ได้ แล้วแอปโชว์ข้อมูลสาธิตแทน ผู้ใช้เข้าใจว่าข้อมูลไม่อัปเดต
  step("ห้ามโชว์ข้อมูลสาธิตเมื่อต่อฐานข้อมูลจริง", () => {
    const out = run("node", ["scripts/e2e-no-demo-data.mjs"], { env });
    if (/เจอข้อมูลสาธิต/.test(out)) throw new Error("ข้อมูลสาธิตโผล่ในหน้าจริง — ของปลอมที่ดูเหมือนจริงอันตรายกว่าจอว่าง\n" + out.split("\n").slice(-5).join("\n"));
  });
  // (3 พ.ย. 2569) รถเช่ามีหลายคัน — ป้าย "รถเช่า" เฉย ๆ แยกไม่ออกว่าคันไหนสัญญาไหน
  step("รถเช่าโชว์รหัสคัน (GR-xx)", () => {
    const out = run("node", ["scripts/e2e-rent-code.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("รายการสต็อกไม่โชว์รหัสรถเช่า\n" + out.split("\n").slice(-6).join("\n"));
    if (!/2\).*✓/.test(out)) throw new Error("ป้ายสถานะในการ์ดไม่โชว์รหัสรถเช่า");
    if (!/3\).*✓/.test(out)) throw new Error("คันที่ไม่มีรหัสโชว์จุดคั่นค้างไว้");
    if (!/4\).*✓/.test(out)) throw new Error("ไม่มีช่องกรอกรหัสรถเช่า");
  });
  // (3 พ.ย. 2569) รถที่ลูกค้าคืน ต้องไม่โชว์เป็นรถที่ขายแล้ว — ไม่งั้นไม่มีใครกล้าขายซ้ำ
  //               และป้ายค่าคอมบนการ์ดจะโกหกว่าเข้างวดแล้ว ทั้งที่ดีลถูกตัดออกจากค่าคอม
  step("รถที่ลูกค้าคืน = ประวัติ ไม่ใช่รถที่ขายแล้ว", () => {
    const out = run("node", ["scripts/e2e-returned-sale-card.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("การ์ดยังโชว์บล็อก \"ข้อมูลการขาย\" ของดีลที่ถูกคืน\n" + out.split("\n").slice(-7).join("\n"));
    if (!/2\).*✓/.test(out)) throw new Error("ยังขึ้นป้าย \"เข้างวดค่าคอม\" ให้ดีลที่ถูกคืน");
    if (!/3\).*✓/.test(out)) throw new Error("ไม่มีบล็อกประวัติการคืนสินค้า");
    if (!/5\).*✓/.test(out)) throw new Error("รถกลับมาขายได้แล้วแต่ปิดการขายใหม่ไม่ได้");
  });
  // (27 ต.ค. 2569) รายงานรถที่ต้องไปรับ — รถสั่งผลิตต้องไม่ปนกับของที่ไปรับได้แล้ว
  step("รายงานรถที่ต้องไปรับ", () => {
    const out = run("node", ["scripts/e2e-pickup-report.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("แยกกลุ่ม ไปรับได้/รอผลิต ผิด\n" + out.split("\n").slice(-5).join("\n"));
    if (!/3\).*✓/.test(out)) throw new Error("ไม่บอกอายุค้างเป็นวัน");
    if (!/4\).*✓/.test(out)) throw new Error("ตั้งวันนัดรับแล้วไม่ได้บันทึกครบทุกคันในล็อต");
  });
  // (23 ต.ค. 2569) เติมราคาทุนจากไฟล์ ต้องแก้ของเดิม ไม่ใช่สร้างรถใหม่ (SN ซ้ำ → SN#2)
  step("เติมทุนจากไฟล์ → แก้ของเดิม ไม่สร้างรถซ้ำ", () => {
    const out = run("node", ["scripts/e2e-cost-import.mjs"], { env });
    if (!/4\).*✓/.test(out)) throw new Error("สร้างรถใหม่แทนที่จะแก้ของเดิม — จะได้รถซ้ำทั้งชุด\n" + out.split("\n").slice(-4).join("\n"));
    if (!/5\).*✓/.test(out)) throw new Error("ทับราคาทุนคันที่มีอยู่แล้ว");
    if (!/2\).*✓/.test(out)) throw new Error("นับจำนวนคันที่จะเติมผิด");
  });
  // (10 ต.ค. 2569) บันทึกไม่สำเร็จแต่ข้อมูลบนจอยังเป็นค่าใหม่ → ผู้ใช้เข้าใจว่าบันทึกแล้ว ปิดแอปแล้วข้อมูลหาย
  step("บันทึกไม่สำเร็จ → ถอยข้อมูลบนจอกลับ", () => {
    const out = run("node", ["scripts/e2e-save-rollback.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("ไม่ขึ้นแถบแดง ผู้ใช้เข้าใจว่าบันทึกสำเร็จ");
    if (!/✓ ถอยกลับของเดิมแล้ว/.test(out)) throw new Error("ข้อมูลบนจอยังค้างค่าใหม่ทั้งที่บันทึกไม่สำเร็จ\n" + out.split("\n").slice(-4).join("\n"));
  });
  // (25 พ.ย. 2569) ผู้ใช้แจ้ง "กดเข้าหน้าแรกแล้วโหลด 1-2 นาที" — เดิมรอให้ครบทุกตารางถึงจะโชว์
  //                ตารางที่ช้าที่สุดคือ inspections (รูป base64 อยู่ในแถว) ซึ่งหน้าสต็อกไม่ต้องรอ
  step("กดเข้าหน้าสต็อกแล้วเห็นรถทันที (ไม่รอรูป)", () => {
    const out = run("node", ["scripts/e2e-first-paint.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("ยังรอตารางที่ช้าที่สุดก่อนโชว์รายการรถ\n" + out.split("\n").slice(-5).join("\n"));
    if (!/2\).*✓/.test(out)) throw new Error("โชว์เร็วแต่ข้อมูลไม่ครบ — รถหายไปจากจอ");
    if (!/3\).*✓/.test(out)) throw new Error("ไม่โหลดบันทึกรับรถเลย — รูปหน้ารถกับชื่อผู้รับรถจะหาย");
    const m = /เห็นรายการรถใน: ([\d.]+) วิ/.exec(out);
    return m ? m[1] + " วิ" : "";
  });

  // (24 พ.ย. 2569) ค้น "PI172" ได้ 0 คัน ทั้งที่รถมีอยู่ — เลข PI เก็บปนกันหลายรูปแบบ
  // + ตัวกรองสถานะค้างอยู่แต่จอไม่บอก → เจ้าของเข้าใจว่ารถหายจากระบบ
  step("ค้นเลข PI ทุกรูปแบบ · ศูนย์ผลลัพธ์บอกตัวกรอง", () => {
    const out = run("node", ["scripts/e2e-pi-search.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("ขีดคั่นในเลข PI ทำให้ค้นไม่เจอ");
    if (!/4\).*✓/.test(out)) throw new Error("ค้นเลข PI จับกว้างเกินไป คืนรถที่ไม่เกี่ยวมาด้วย");
    if (!/5\).*✓/.test(out)) throw new Error("ศูนย์ผลลัพธ์ไม่บอกว่าติดตัวกรองไหน + ไม่มีปุ่มล้าง\n" + out.split("\n").slice(-4).join("\n"));
    // (26 พ.ย. 2569) "รถที่ขายไปแล้ว อยากให้ค้นด้วยชื่อบริษัทลูกค้าก็เจอ"
    if (!/6\).*✓/.test(out)) throw new Error("ค้นชื่อบริษัทลูกค้าไม่เจอรถที่ขายให้เจ้านั้น\n" + out.split("\n").slice(-6).join("\n"));
    if (!/7\).*✓/.test(out)) throw new Error("พิมพ์ชื่อเว้นวรรคไม่ตรงแล้วค้นไม่เจอ");
    if (!/8\).*✓/.test(out)) throw new Error("ค้นชื่อลูกค้าจับกว้างเกินไป คืนรถที่ไม่เกี่ยวมาด้วย");
  });

  // (26 พ.ย. 2569) แถบ "มี 32 ดีลยังไม่ลงข้อมูลรับประกัน" บอกแค่ยอดรวม — ไม่รู้ว่าต้องไปตามเซลล์คนไหน
  step("แถบเตือนรับประกันบอกว่าค้างที่เซลล์คนไหน", () => {
    const out = run("node", ["scripts/e2e-warranty-by-staff.mjs"], { env });
    if (!/1\).*✓/.test(out)) throw new Error("แถบแดงไม่แยกยอดตามชื่อเซลล์ / ตัวเลขรายคนไม่ตรง\n" + out.split("\n").slice(-6).join("\n"));
    if (!/2\).*✓/.test(out)) throw new Error("กดชื่อเซลล์แล้วไม่ได้กรองเฉพาะดีลของคนนั้น");
    if (!/3\).*✓/.test(out)) throw new Error("กด \"ทุกเซลล์\" แล้วไม่กลับมาครบทุกดีล");
    if (!/4\).*✓/.test(out)) throw new Error("มีเซลล์คนเดียวแต่ยังขึ้นแถวแยกชื่อ");
    // (27 พ.ย. 2569) ของที่คำนวณได้ต้องไม่บังคับให้คนพิมพ์ — แต่ใบที่เดาไม่ได้ต้องค้างไว้ให้คนกรอก
    if (!/5\).*✓/.test(out)) throw new Error("ปุ่มเติมอัตโนมัติไม่ทำงาน หรือเดาข้อมูลที่ไม่ควรเดา\n" + out.split("\n").slice(-5).join("\n"));
  });
}

console.log(line);
if (failed === 0) {
  console.log(`✓ ผ่านครบ ${steps.filter(s => s.ok).length} ข้อ — ขึ้นระบบได้`);
} else {
  console.log(`✗ ไม่ผ่าน ${failed} ข้อ — ยังไม่ควร push`);
  steps.filter(s => !s.ok && !s.optional).forEach(s => console.log("   · " + s.name));
}
console.log(line);
process.exitCode = failed === 0 ? 0 : 1;
