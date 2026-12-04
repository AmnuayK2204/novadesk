import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'
import { seedReference, seedTickets } from '../../db/seed'
import { nextTicketCode } from './ticket-code'
import { createTicket } from './ticket-service'

const validBody = {
  customerId: 'cus-vejthara',
  contractId: 'ma-2569-014',
  title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
  priority: 3,
  channel: 'phone',
  requiresOnsite: true
} as const

const napalaiBody = { ...validBody, customerId: 'cus-napalai-logis', contractId: 'ma-2569-003' }

const THAI = /[ก-๙]/

let db: Db
let now: Date
let app: ReturnType<typeof createApp>

beforeEach(async () => {
  db = createTestDb()
  await seedBasic(db)
  now = TEST_NOW
  app = createApp({ db, now: () => now })
})

const postRaw = (body: string) =>
  app.request('/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body
  })

const post = (body: unknown) => postRaw(JSON.stringify(body))

const countTickets = async () => (await db.select().from(tickets)).length

describe('AC-1 รับแจ้งเหตุ POST /api/tickets', () => {
  it('ตอบ 201 พร้อมเลขถัดไป สถานะ new เวลารับแจ้ง และช่องทาง', async () => {
    const res = await post(validBody)

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.code).toBe('ND-2045')
    expect(body.status).toBe('new')
    expect(body.reportedAt).toBe(TEST_NOW.toISOString())
    expect(body.channel).toBe('phone')
    expect(body.requiresOnsite).toBe(true)
    expect(body.contract.tier).toBe('premium')
  })

  it('บันทึกช่องทางและเหตุการณ์ของระบบ', async () => {
    await post(validBody)

    const detail = await (await app.request('/api/tickets/ND-2045')).json()
    expect(detail.channel).toBe('phone')
    expect(detail.events.map((e: { body: string }) => e.body)).toEqual(['รับแจ้งเหตุ ND-2045'])
  })

  it.each(['phone', 'email', 'line', 'portal'])('รับช่องทาง %s', async (channel) => {
    const res = await post({ ...validBody, channel })

    expect(res.status).toBe(201)
    expect((await res.json()).channel).toBe(channel)
  })

  it.each([1, 4])('รับระดับ P%i', async (priority) => {
    const res = await post({ ...validBody, priority })

    expect(res.status).toBe(201)
    expect((await res.json()).priority).toBe(priority)
  })

  it('รับเรื่องยาว 200 ตัวอักษร', async () => {
    const res = await post({ ...validBody, title: 'ก'.repeat(200) })

    expect(res.status).toBe(201)
  })
})

describe('AC-2 ตรวจสัญญา', () => {
  const expectRejected = async (body: unknown) => {
    const before = await countTickets()
    const res = await post(body)

    expect(res.status).toBe(422)
    const { error } = await res.json()
    expect(error.message).toMatch(THAI)
    expect(await countTickets()).toBe(before)
    return error as { code: string; message: string }
  }

  it('สัญญาหมดอายุ ตอบ 422 พร้อมข้อความตาม design.md', async () => {
    const error = await expectRejected({
      ...validBody,
      customerId: 'cus-pruksa-foods',
      contractId: 'ma-2568-031'
    })

    expect(error.message).toBe(
      'บันทึกไม่ได้ สัญญา MA-2568-031 สิ้นสุดแล้วเมื่อ 30 ก.ย. 2569 เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า'
    )
  })

  it('สัญญาของลูกค้ารายอื่น', async () => {
    await expectRejected({ ...validBody, contractId: 'ma-2569-003' })
  })

  it('ไม่มีสัญญาที่ระบุ', async () => {
    await expectRejected({ ...validBody, contractId: 'ma-0000-000' })
  })

  it('หน้างานของลูกค้ารายอื่น', async () => {
    await expectRejected({ ...validBody, siteId: 'site-napalai-bangna' })
  })

  it('ไม่มีหน้างานที่ระบุ', async () => {
    await expectRejected({ ...validBody, siteId: 'site-unknown' })
  })

  it('รับหน้างานของลูกค้าเอง', async () => {
    const res = await post({ ...validBody, siteId: 'site-vejthara-opd' })

    expect(res.status).toBe(201)
  })

  it('วันสิ้นสุดสัญญายังใช้ได้จนถึง 23:59 น. ตามเวลาไทย', async () => {
    now = new Date('2026-12-31T16:59:00.000Z')

    expect((await post(napalaiBody)).status).toBe(201)
  })

  it('หลังเที่ยงคืนตามเวลาไทยของวันสิ้นสุด ใช้ไม่ได้', async () => {
    now = new Date('2026-12-31T17:00:00.000Z')

    await expectRejected(napalaiBody)
  })

  it('ก่อนวันเริ่มสัญญาตามเวลาไทย ใช้ไม่ได้', async () => {
    now = new Date('2025-12-31T16:59:00.000Z')

    await expectRejected(napalaiBody)
  })

  it('วันเริ่มสัญญาใช้ได้ตั้งแต่ 00:00 น. ตามเวลาไทย', async () => {
    now = new Date('2025-12-31T17:00:00.000Z')

    expect((await post(napalaiBody)).status).toBe(201)
  })
})

describe('AC-3 ตรวจข้อมูลขาเข้า', () => {
  const expectInvalid = async (res: Response, field: string) => {
    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toContain(`${field}: `)
    // ข้อความหลังชื่อ field ต้องเป็นภาษาไทย ไม่ใช่ข้อความอังกฤษของ Zod
    expect(error.message).not.toMatch(/Invalid|expected|Too (big|small)/)
  }

  it.each(['customerId', 'contractId', 'title', 'priority', 'channel'])(
    'ไม่ส่ง %s',
    async (field) => {
      const body: Record<string, unknown> = { ...validBody }
      delete body[field]

      await expectInvalid(await post(body), field)
    }
  )

  it.each([
    ['customerId', 5],
    ['customerId', ''],
    ['contractId', null],
    ['contractId', ''],
    ['siteId', 5],
    ['siteId', ''],
    ['title', 123],
    ['title', '   '],
    ['title', 'ก'.repeat(201)],
    ['description', 5],
    ['description', 'ก'.repeat(5001)],
    ['priority', '3'],
    ['priority', 0],
    ['priority', 5],
    ['priority', 1.5],
    ['channel', 'fax'],
    ['requiresOnsite', 'yes']
  ])('ค่า %s ไม่ถูกต้อง (กรณีที่ %#)', async (field, value) => {
    const before = await countTickets()

    await expectInvalid(await post({ ...validBody, [field]: value }), field)
    expect(await countTickets()).toBe(before)
  })

  it.each(['null', '[]', '"ข้อความ"'])('Body ที่ไม่ใช่ Object: %s', async (raw) => {
    const res = await postRaw(raw)

    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).not.toMatch(/Invalid|expected/)
  })

  it('JSON เสีย ตอบ 400 INVALID_JSON', async () => {
    const res = await postRaw('{ "title": ')

    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('INVALID_JSON')
    expect(error.message).toMatch(THAI)
  })
})

describe('ออกเลข Ticket (docs/issues/001)', () => {
  const dbWithCodes = async (numbers: number[]) => {
    const empty = createTestDb()
    await seedReference(empty)
    await seedTickets(
      empty,
      numbers.map((n) => ({
        code: `ND-${n}`,
        customerId: 'cus-vejthara',
        contractId: 'ma-2569-014',
        title: `Ticket ${n}`,
        priority: 3,
        reportedAgo: 10
      })),
      TEST_NOW
    )
    return empty
  }

  it('มี ND-1 ถึง ND-1000 แล้วรับแจ้งเหตุใหม่ได้ ND-1001', async () => {
    const imported = await dbWithCodes(Array.from({ length: 1000 }, (_, i) => i + 1))

    const ticket = await createTicket(imported, { ...validBody }, TEST_NOW)

    expect(ticket.code).toBe('ND-1001')
  })

  it.each([
    [[9, 10], 'ND-11'],
    [[9999, 10000], 'ND-10001']
  ])('เทียบเลขเป็นตัวเลข %j → %s', async (numbers, expected) => {
    expect(await nextTicketCode(await dbWithCodes(numbers))).toBe(expected)
  })

  it('สร้างพร้อมกัน 2 คำขอได้คนละเลข', async () => {
    const created = await Promise.all([
      createTicket(db, { ...validBody }, TEST_NOW),
      createTicket(db, { ...validBody }, TEST_NOW)
    ])

    expect(created.map((t) => t.code).sort()).toEqual(['ND-2045', 'ND-2046'])
  })
})
