# Handoff: 4 ธ.ค. 2569 (branch `feature/ticket-intake`)

## ทำเสร็จวันนี้ (AC-1 ถึง AC-6 ตาม `docs/plans/day1-ticket-intake.md`)

- API: `POST /api/tickets`, ตรวจสัญญาตามวันที่ไทย (422), ค้นหาและกรอง, เรียงคิวตาม SLA ที่เหลือ
- แก้เลข Ticket ซ้ำ (`docs/issues/001-duplicate-ticket-code.md`) และเพิ่มคอลัมน์ `channel`
- UI: ค้นหา, ตัวกรองลูกค้าและระดับสัญญา, ปุ่ม `/`, ตารางพร้อม SLA Fuse, Dialog รับแจ้งเหตุ
- ผลตรวจ: `npm test` 104/104, `typecheck` และ `lint` ผ่าน, ตรวจ UI ด้วย Playwright บนฐานชั่วคราว (`format:check` ยังเตือน `AGENTS.md`, `CLAUDE.md`, ไฟล์แผน)

## ไฟล์สำคัญ

- `apps/api/src/modules/tickets/`: `ticket-{routes,schema,service,code,sort}.ts`, `ticket-{intake,search}.test.ts`
- `apps/api/drizzle/0002_goofy_the_enforcers.sql` (Migration ใหม่)
- `apps/web/src/pages/TicketListPage.tsx`, `apps/web/src/lib/api.ts`
- `apps/web/src/components/`: `TicketTable`, `TicketFilters`, `NewTicketDialog`, `SlaFuse`, `EngineerCell`

## ยังค้าง

- ยังไม่ commit, push หรือเปิด PR (ทำเมื่อสั่ง, ต้องให้ทีมรีวิว, แนบภาพจาก `.screenshots/` ซึ่งไม่เข้า git)
- รอตัดสินใจ: Error ตอนกรอกไม่ครบมีชื่อ field และค่าอังกฤษปน (แนะนำแก้ที่ API: `errors.ts` และเทสต์ AC-3)
- นอกขอบเขตรอบนี้: แท็บ, ตัวกรองทีมและช่าง, เมนูซ้าย, แบ่งหน้า, ส่งช่าง, หน้ารายละเอียด, SLA Engine
- กรณี API ล่มและแป้นพิมพ์ไทยทดสอบแบบจำลองเท่านั้น, เว็บยังไม่มีชุดเทสต์ใน repo

## ข้อควรระวังพรุ่งนี้

- เครื่องอื่นที่มีฐานเดิมจะเจอ `no such column: tickets.channel` ต้อง `npm run db:reset` (ลบข้อมูล ให้สำรองก่อน)
- SLA มาจาก `legacy/sla`: Standard/Basic ยังไม่คิดเวลาทำการและวันหยุด และยังไม่หักช่วงรอลูกค้า
- ก่อนแก้ `apps/api/src/modules/sla/` ใช้ Plan Mode และมีเทสต์ครบทุกระดับสัญญา
- ห้ามเพิ่มโค้ดใน `legacy/`, ห้ามแก้ Migration เดิม, ห้ามติดตั้ง Package โดยไม่ถาม
- สำรองไฟล์ก่อนแก้และฐานเดิมอยู่ที่ `C:\dev\novadesk-backup\`
