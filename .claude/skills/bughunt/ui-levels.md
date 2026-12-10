# มาตรฐานตรวจ UI 3 ระดับ (โหมด UI ของ bughunt)

เปิดอ่านเมื่อเลือกโหมด UI หรือทั้งคู่ (ขั้น 0 ของ SKILL.md) · โหมด Code ไม่ต้องเปิด

ทุกข้อเขียนเป็นเคสในตารางขั้น 3 ได้ (รหัส `BH-<area>-L1-NN` / `L2` / `L3`)

ผลแต่ละข้อมี 4 แบบ: **ผ่าน · ไม่ผ่าน · Blocked (+เหตุผล) · ความเห็น** — "ความเห็น" = ข้อที่ต้องใช้วิจารณญาณ ไม่นับในคะแนน แต่ต้องลงรายงานพร้อมความมั่นใจ

## ระดับที่รัน

| ระดับ | รันเมื่อ |
|---|---|
| LV1 | ทุกรอบโหมด UI |
| LV2 | ทุกรอบโหมด UI |
| LV3 | ผู้ใช้สั่ง · หน้าใหม่ที่ยังไม่เคยตรวจ LV3 · ตรวจก่อนขึ้น prod |

ขนาดจอทุกระดับ: **390px** (มือถือ) · **768px** (แท็บเล็ต) · **1440px** (จอคอม) — ใช้ `browser_resize`

## LV1 — UI ทำงานถูก (ผ่าน/ไม่ผ่านชัดเจน)

| ข้อ | ผ่านเมื่อ | วิธีตรวจ |
|---|---|---|
| ปุ่ม/ลิงก์ | กดทุกปุ่มที่เห็นแล้วเกิดสิ่งที่ป้ายบอก · ไม่มีลิงก์ไป 404 · ไม่มี console error | กดจริงทีละตัว (ปุ่มลบ/ส่งออกจริง → ใช้ข้อมูล `verify-` เท่านั้น) |
| Form validation | ช่องบังคับว่าง/ผิดรูปแบบ/เกินขีด → ข้อความบอกที่ช่องนั้น · ส่งไม่ผ่าน · API ตอบ 400 ไม่ใช่ 500 | กรอกตามแบบเคส 2–4 ของขั้น 3 |
| Navigation | เมนูไปหน้าถูก · Back/Refresh ไม่พัง ไม่ส่งซ้ำ · ลิงก์ตรง (deep link) เปิดได้ | กด Back · F5 · เปิด URL ตรงในแท็บใหม่ |
| Responsive | 3 ขนาดจอ ไม่มีเลื่อนแนวนอน (`document.documentElement.scrollWidth <= innerWidth`) · ปุ่มกดได้ไม่โดนบัง | resize แล้วรันสคริปต์ด้านล่าง |
| **ชนกัน/ดันกัน** | ไม่มี element ที่กรอบ (border-box) ทับหรือดันเข้าไปในพื้นที่ของอีกตัว · ไม่มีข้อความล้นกล่อง — ยกเว้นทับแบบตั้งใจ (หัวข้อถัดไป) | สคริปต์ "ตรวจชนกัน" ด้านล่าง ทุกขนาดจอ แล้วแคปจุดที่เจอ |
| Loading | ระหว่างรอมีตัวบอก (skeleton/spinner/ปุ่มกดซ้ำไม่ได้) · ไม่โชว์ข้อมูลเก่าปนใหม่ | `page.route` หน่วง API 3 วิ |
| Error | API พัง → มีข้อความเข้าใจได้ + ทางไปต่อ (ลองใหม่) · หน้าไม่ขาว | `page.route` ตอบ 500 / ตัดเน็ต |
| Empty | ไม่มีข้อมูล → บอกว่าไม่มี + ทางไปต่อ (ปุ่มสร้าง) · ไม่ใช่ตารางเปล่าเงียบ | ตัวกรองที่ไม่มีผล หรือ route ตอบ `[]` |

### ตรวจชนกัน — กรอบทับ/ดันที่ของกันและกัน

รันทุกขนาดจอ ผ่าน `browser_run_code_unsafe`:

```js
async (page) => page.evaluate(() => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && +s.opacity > 0 && r.bottom > 0 && r.top < innerHeight * 3; };
  const els = [...document.querySelectorAll('a,button,input,select,textarea,label,img,svg,[role],h1,h2,h3,h4,h5,p,td,th,li,[class*=card],[class*=badge],[class*=chip]')]
    .filter(vis).slice(0, 1500);
  const pos = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const p = getComputedStyle(x).position; if (p === 'fixed' || p === 'sticky') return p; } return getComputedStyle(e).position; };
  const name = e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 30) + '"');
  // ตัดส่วนที่กล่องแม่ซ่อนไว้ (overflow hidden/auto/scroll) — ของที่เลื่อนพ้นขอบกล่องไม่นับว่าทับ
  const shown = e => { let r = e.getBoundingClientRect(), o = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    for (let x = e.parentElement; x && x !== document.documentElement; x = x.parentElement) {
      const s = getComputedStyle(x); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const c = x.getBoundingClientRect(); o = { l: Math.max(o.l, c.left), t: Math.max(o.t, c.top), r: Math.min(o.r, c.right), b: Math.min(o.b, c.bottom) }; }
    return o; };
  const hits = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
    const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue;
    const r = shown(a), q = shown(b); if (r.r <= r.l || r.b <= r.t || q.r <= q.l || q.b <= q.t) continue;
    const w = Math.min(r.r, q.r) - Math.max(r.l, q.l), h = Math.min(r.b, q.b) - Math.max(r.t, q.t);
    if (w > 1 && h > 1) hits.push({ a: name(a), b: name(b), overlap: `${Math.round(w)}x${Math.round(h)}px`, pos: [pos(a), pos(b)].join('/') });
  }
  const spill = [...document.querySelectorAll('body *')].filter(vis).filter(e => {
    const s = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && s.overflowX === 'visible' && e.children.length === 0; })
    .slice(0, 30).map(name);
  return { hScroll: document.documentElement.scrollWidth > innerWidth, overlaps: hits.slice(0, 60), overlapCount: hits.length, textSpill: spill };
})
```

อ่านผล:
- `hScroll: true` = ไม่ผ่าน Responsive
- `textSpill` = ข้อความล้นกล่อง → ไม่ผ่าน (ถ้าเป็น `text-overflow: ellipsis` ที่ตั้งใจตัด = ผ่าน)
- `overlaps` แต่ละคู่ → แคปจอ (`browser_take_screenshot` `target` ที่จุดนั้น) แล้วตัดสินตามตาราง:

| ทับแบบนี้ | ผล |
|---|---|
| **ตั้งใจ (safe space)** — คู่หนึ่งเป็น `fixed`/`sticky` (แถบหัว · แถบล่าง · modal · toast) และเนื้อหาใต้มันมี padding/margin เว้นที่ไว้ให้เลื่อนพ้นได้ | ผ่าน |
| ไม่ใช่การทับ — ของอยู่ในกล่องเลื่อน (เมนูข้าง · ตาราง) แล้วเลื่อนพ้นขอบกล่องไป (สคริปต์ตัดส่วนนี้ให้แล้ว ถ้ายังเจอ ให้เลื่อนกล่องดูว่าถึงตัวนั้นได้ไหม) | ผ่าน |
| **ตั้งใจ (safe space)** — กรอบติดกันซ้อน ≤1–2px (ขอบตาราง · ปุ่มกลุ่มติดกัน `margin:-1px` · border-collapse) | ผ่าน |
| **ตั้งใจ (safe space)** — ไอคอนในช่องกรอก (แว่นขยายค้นหา · ปุ่มล้าง · ลูกศร dropdown) ที่ช่องมี padding เว้นที่ให้ไอคอน ข้อความที่พิมพ์ไม่ไปทับไอคอน (พิมพ์ข้อความยาวลองดู) | ผ่าน |
| **ตั้งใจ (safe space)** — ป้าย/จุดแจ้งเตือน `absolute` เกาะมุม avatar/ไอคอน · พื้นที่กดล่องหน (hit area) ขยายรอบปุ่มเล็กโดยไม่บังตัวอื่น · การ์ดซ้อนตามดีไซน์ | ผ่าน |
| ทับแล้ว**บังข้อความ/ปุ่ม** ของอีกตัว · กดตัวล่างไม่ได้ (`document.elementFromPoint` ตรงกลางตัวล่างได้ตัวบน) | **ไม่ผ่าน** |
| กรอบของตัวหนึ่ง**ดันอีกตัวออกจากที่ควรอยู่** — หลุดแนว (ไม่ตรงคอลัมน์/แถวกับพี่น้อง) · ตกบรรทัดผิดที่ · ล้นออกนอกการ์ด/กล่องแม่ · ระยะห่างกับพี่น้องไม่เท่ากันเฉพาะจุดนั้น | **ไม่ผ่าน** |
| ไม่แน่ใจว่าตั้งใจไหม | **ความเห็น** ความมั่นใจกลาง + แนบภาพ → ถามผู้ใช้ในตารางร่าง |

เช็คว่ากดตัวล่างได้ไหม: `document.elementFromPoint(cx, cy)` ที่จุดกลางตัวล่าง ถ้าได้ตัวบน (หรือลูกของตัวบน) = บัง

## LV2 — ใช้ง่าย

| ข้อ | วัดได้ (ผ่าน/ไม่ผ่าน) | ความเห็น (ไม่นับคะแนน) |
|---|---|---|
| เข้าใจง่าย | ป้ายปุ่มบอกการกระทำ (ไม่ใช่ "ตกลง"/"OK" ลอยๆ ในจุดสำคัญ) · ไอคอนเดี่ยวมี tooltip หรือ `aria-label` | คำในหน้าใช้คำเดียวกับที่ทีมใช้จริงไหม |
| หาข้อมูลได้ง่าย | ข้อมูลหลักของหน้าเห็นโดยไม่ต้องเลื่อนที่ 1440px · ตารางยาวมีค้นหา/กรอง | ลำดับความสำคัญบนหน้าถูกไหม |
| จำนวนขั้นตอน | นับคลิกตั้งแต่เข้าหน้าจนงานหลักเสร็จ — จดตัวเลขทุกรอบ · เพิ่มจากรอบก่อน = ไม่ผ่าน (regression) | งานหลักควรสั้นกว่านี้ไหม |
| Feedback | ทุกการกระทำมีผลให้เห็น ≤1 วิ (toast · ปุ่มเปลี่ยนสถานะ · แถวขยับ) · บันทึกสำเร็จ/ไม่สำเร็จบอกชัด | — |
| กันผิดพลาด | ลบ/ส่งออกจริง/ย้อนไม่ได้ → มีปุ่มยืนยันในหน้า (ไม่ใช่ `confirm()` ของเบราว์เซอร์) · ข้อความ error บอกวิธีแก้ · ปิดฟอร์มที่กรอกค้างมีเตือน | — |

ข้อความเห็นใช้หลัก 10 ข้อของ Nielsen เป็นกรอบคิด เขียนสั้นๆ ว่าเห็นอะไร ควรเป็นยังไง ความมั่นใจเท่าไหร่

## LV3 — ประสบการณ์และการเข้าถึง

| ข้อ | วิธีตรวจ | ผ่านเมื่อ |
|---|---|---|
| Accessibility + Color contrast | ใส่ axe-core เข้าหน้าแล้วรัน (สคริปต์ด้านล่าง) | ไม่มี `critical` / `serious` |
| คีย์บอร์ด | กด Tab ไล่ทั้งหน้า | ไปได้ทุกปุ่ม/ช่อง ตามลำดับที่อ่าน · เห็นกรอบโฟกัส · Esc ปิด modal |
| Visual consistency | เทียบกับกฎ `CLAUDE.md` ของ repo (เช่น ห้าม hex ตรงๆ / ต้องใช้ตัวแปรสี · ขนาดตัวอักษรจาก token) + component กลางที่ repo กำหนด | ไม่มีของที่ผิดกฎในหน้าที่ตรวจ |
| Typography | ตัวอักษรเนื้อหา ≥14px บนมือถือ · ขนาดหัวข้อเป็นลำดับชั้นชัด · ไทยไม่โดนตัดสระบน/ล่าง (line-height พอ) | ตามนั้น |
| Interaction consistency | ปุ่มชนิดเดียวกันหน้าตา/ตำแหน่งเดียวกันทุกที่ · hover/active/disabled ครบ | ตามนั้น |
| Cognitive load | — | ความเห็น (ส่งต่อ `/impeccable critique`) |

axe-core (ต้องมีเน็ต · ถ้าหน้าบล็อกสคริปต์ภายนอก = เคสนั้น Blocked ไม่ใช่ผ่าน):

```js
async (page) => {
  await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4/axe.min.js' });
  return page.evaluate(async () => {
    const r = await axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, count: v.nodes.length, first: v.nodes[0]?.target?.join(' ') }));
  });
}
```

### LV3 ไม่ผ่าน → `/impeccable`

1. เช็คว่ามีสกิล `impeccable` ในรายการสกิลที่ใช้ได้ไหม
2. **มี** → เรียก `impeccable` ด้วย `audit <หน้า/ไฟล์ component>` (ปัญหาวัดได้: contrast · a11y · ความสม่ำเสมอ) หรือ `critique <หน้า>` (ปัญหาความรู้สึก: cognitive load · ลำดับความสำคัญ) · ผลของ impeccable แนบลงรายงานรอบ ไม่แก้โค้ดเอง (bughunt ไม่แก้บั๊ก)
3. **ไม่มี** → **ถามผู้ใช้ก่อน** ว่าจะติดตั้งไหม (ปุ่ม: ติดตั้ง / ข้ามครั้งนี้) · ที่มา: `https://github.com/pbakaus/impeccable` (วิธีลงอยู่ที่ `https://impeccable.style/docs/` — เปิดอ่านด้วยสกิลเปิดเว็บ แล้วทำตามนั้น ห้ามเดาคำสั่ง) · ไม่ติดตั้ง → รายงาน LV3 ตามที่ตรวจได้ แล้วจดว่า "ยังไม่ได้ตรวจลึกด้วย impeccable"

## สรุปในรายงานรอบ

```
UI: <หน้า> · จอ 390/768/1440
LV1 ผ่าน N/N (ชนกัน: ทับตั้งใจ X คู่ · ไม่ผ่าน Y คู่)
LV2 ผ่าน N/N · ความเห็น K ข้อ · คลิกจนงานหลักเสร็จ = C ครั้ง
LV3 axe: critical A · serious B · moderate C · คีย์บอร์ด ผ่าน/ไม่ผ่าน · impeccable: รันแล้ว/ข้าม (เหตุผล)
```
