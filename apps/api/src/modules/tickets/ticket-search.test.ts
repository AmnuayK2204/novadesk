import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import type { Db } from '../../db/client'
import { seedReference, seedTickets } from '../../db/seed'
import { createTestDb, seedBasic, TEST_NOW } from '../../db/test-utils'

type Item = { code: string }

let db: Db
let app: ReturnType<typeof createApp>

const search = async (params: Record<string, string>) => {
  const res = await app.request(`/api/tickets?${new URLSearchParams(params)}`)
  expect(res.status).toBe(200)
  const body = (await res.json()) as { items: Item[]; total: number }
  expect(body.total).toBe(body.items.length)
  return body.items.map((t) => t.code)
}

describe('AC-4 ค้นหาและกรอง', () => {
  beforeEach(async () => {
    db = createTestDb()
    await seedBasic(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  it.each([
    ['เลข Ticket', 'ND-2042', ['ND-2042']],
    ['เรื่อง', 'RAID', ['ND-2038']],
    ['ชื่อลูกค้า', 'เวชธารา', ['ND-2038', 'ND-2042']],
    ['เลขสัญญา', 'MA-2569-021', ['ND-2040']]
  ])('ค้นด้วย%s', async (_, q, expected) => {
    expect(await search({ q })).toEqual(expected)
  })

  it('ไม่สนตัวพิมพ์เล็กใหญ่', async () => {
    expect(await search({ q: 'raid' })).toEqual(['ND-2038'])
    expect(await search({ q: 'nd-2042' })).toEqual(['ND-2042'])
  })

  it('ตัดช่องว่างหัวท้าย', async () => {
    expect(await search({ q: '  RAID  ' })).toEqual(['ND-2038'])
  })

  it.each(['%', '_'])('%s เป็นตัวอักษรธรรมดา', async (q) => {
    expect(await search({ q })).toEqual([])
  })

  it('ค่าว่างถือว่าไม่ส่ง', async () => {
    expect(await search({ q: '  ', status: '', tier: '', customerId: '' })).toHaveLength(5)
  })

  it('ไม่พบคืนรายการว่าง', async () => {
    expect(await search({ q: 'ไม่มีเรื่องนี้' })).toEqual([])
    expect(await search({ customerId: 'cus-unknown' })).toEqual([])
  })

  it('กรองตามสถานะ', async () => {
    expect(await search({ status: 'new' })).toEqual(['ND-2040'])
  })

  it('กรองตามระดับสัญญา', async () => {
    expect(await search({ tier: 'standard' })).toEqual(['ND-2040', 'ND-2027'])
  })

  it('กรองตามลูกค้า', async () => {
    expect(await search({ customerId: 'cus-vejthara' })).toEqual(['ND-2038', 'ND-2042'])
  })

  it('ใช้คำค้นและตัวกรองพร้อมกัน', async () => {
    expect(
      await search({
        q: 'wi-fi',
        status: 'acknowledged',
        tier: 'premium',
        customerId: 'cus-vejthara'
      })
    ).toEqual(['ND-2042'])
    expect(await search({ q: 'wi-fi', tier: 'basic' })).toEqual([])
  })

  it('ค้นเฉพาะที่ยังไม่ปิด ถ้าไม่ส่ง status', async () => {
    expect(await search({ q: 'ND-2001' })).toEqual([])
    expect(await search({ q: 'ND-2001', status: 'resolved' })).toEqual(['ND-2001'])
  })

  it.each(['status', 'tier'])('%s ที่ไม่รู้จัก ตอบ 400 ข้อความไทย', async (field) => {
    const res = await app.request(`/api/tickets?${field}=unknown`)

    expect(res.status).toBe(400)
    const { error } = await res.json()
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.message).toContain(`${field}: `)
    expect(error.message).not.toMatch(/Invalid|expected/)
  })
})

describe('AC-4 ลำดับในคิวงาน', () => {
  const premium = {
    customerId: 'cus-vejthara',
    contractId: 'ma-2569-014',
    title: 'ทดสอบลำดับ',
    priority: 2
  }

  beforeEach(async () => {
    db = createTestDb()
    await seedReference(db)
    app = createApp({ db, now: () => TEST_NOW })
  })

  it('เหลือน้อยไปมาก เกินเวลาอยู่บนสุด หยุดนับอยู่ท้าย เวลาเท่ากันเรียงตามเลข', async () => {
    await seedTickets(
      db,
      [
        // หยุดนับ แม้เกินเวลาแล้วก็อยู่ท้าย
        { ...premium, code: 'ND-1', status: 'waiting_customer', reportedAgo: 9000 },
        // ตอบรับ เหลือ 10 นาที (เลขมากกว่าแต่เวลาเท่ากัน และเทียบแบบตัวเลข)
        { ...premium, code: 'ND-10', status: 'new', reportedAgo: 5 },
        { ...premium, code: 'ND-9', status: 'new', reportedAgo: 5 },
        // ตอบรับ เกิน 25 นาที
        { ...premium, code: 'ND-20', status: 'new', reportedAgo: 40 },
        // ตอบรับ เหลือ 14 นาที
        { ...premium, code: 'ND-2', status: 'new', reportedAgo: 1 }
      ],
      TEST_NOW
    )

    expect(await search({})).toEqual(['ND-20', 'ND-9', 'ND-10', 'ND-2', 'ND-1'])
  })

  it('ใบที่ปิดแล้วเรียงเลขใหม่ไปเก่า', async () => {
    await seedTickets(
      db,
      [9, 1000, 10].map((n) => ({
        ...premium,
        code: `ND-${n}`,
        status: 'resolved' as const,
        reportedAgo: 100,
        resolvedAfter: 10
      })),
      TEST_NOW
    )

    expect(await search({ status: 'resolved' })).toEqual(['ND-1000', 'ND-10', 'ND-9'])
  })
})

// ยืนยันพฤติกรรมของ legacy/sla ที่หน้าคิวงานใช้แสดง (นับตามนาฬิกาปกติจนกว่าจะมี SLA Engine)
describe('AC-6 SLA ที่แสดงในคิวงาน', () => {
  const contractsByTier = {
    premium: { customerId: 'cus-vejthara', contractId: 'ma-2569-014' },
    standard: { customerId: 'cus-sriaksorn', contractId: 'ma-2569-021' },
    basic: { customerId: 'cus-weerawat-law', contractId: 'ma-2569-027' }
  }

  const stages = {
    ตอบรับ: { status: 'new' },
    ถึงหน้างาน: { status: 'acknowledged', ackAfter: 1, requiresOnsite: true },
    แก้ไขเสร็จ: { status: 'in_progress', ackAfter: 1 }
  } as const

  type Case = [keyof typeof contractsByTier, keyof typeof stages, number, number, string]

  // [ระดับสัญญา, ขั้น, ความสำคัญ, เป้าหมายเป็นนาที, ข้อความเป้าหมาย]
  const cases: Case[] = [
    ['premium', 'ตอบรับ', 2, 15, 'SLA 15 นาที'],
    ['premium', 'ถึงหน้างาน', 2, 120, 'SLA 2 ชม.'],
    ['premium', 'แก้ไขเสร็จ', 2, 360, 'SLA 6 ชม.'],
    ['standard', 'ตอบรับ', 2, 30, 'SLA 30 นาที'],
    ['standard', 'ถึงหน้างาน', 2, 240, 'SLA 4 ชม.'],
    ['standard', 'แก้ไขเสร็จ', 2, 1440, 'SLA 1 วัน'],
    ['basic', 'ตอบรับ', 2, 120, 'SLA 2 ชม.'],
    ['basic', 'ถึงหน้างาน', 2, 1440, 'SLA 1 วัน'],
    ['basic', 'แก้ไขเสร็จ', 2, 4320, 'SLA 3 วัน'],
    ['premium', 'แก้ไขเสร็จ', 4, 4320, 'SLA 3 วัน'],
    ['standard', 'แก้ไขเสร็จ', 4, 4320, 'SLA 3 วัน'],
    ['basic', 'แก้ไขเสร็จ', 4, 4320, 'SLA 3 วัน']
  ]

  const slaOf = async (ticket: Parameters<typeof seedTickets>[1][number]) => {
    db = createTestDb()
    await seedReference(db)
    await seedTickets(db, [ticket], TEST_NOW)
    app = createApp({ db, now: () => TEST_NOW })
    const body = await (await app.request('/api/tickets')).json()
    return body.items[0].sla
  }

  it.each(cases)('%s ขั้น%s P%i', async (tier, stage, priority, target, targetText) => {
    const at = (remaining: number) =>
      slaOf({
        ...contractsByTier[tier],
        ...stages[stage],
        code: 'ND-1',
        title: 'ทดสอบ SLA',
        priority,
        reportedAgo: target - remaining
      })
    const quarter = Math.floor(target * 0.25)

    expect(await at(quarter + 1)).toMatchObject({ state: 'ok', target: targetText })
    expect((await at(quarter)).state).toBe('risk')
    expect((await at(1)).label).toBe(`${stage} เหลือ 1 นาที`)
    expect((await at(0)).state).toBe('breach')
    expect(await at(-5)).toMatchObject({ state: 'breach', label: `${stage} เกิน 5 นาที` })
  })

  it.each(['premium', 'standard', 'basic'] as const)('%s รอลูกค้าหยุดนับ', async (tier) => {
    const sla = await slaOf({
      ...contractsByTier[tier],
      code: 'ND-1',
      title: 'ทดสอบ SLA',
      priority: 3,
      status: 'waiting_customer',
      pausedReason: 'รออนุมัติ Downtime',
      ackAfter: 1,
      reportedAgo: 60
    })

    expect(sla).toMatchObject({ state: 'paused', label: 'หยุดนับ', target: 'รออนุมัติ Downtime' })
  })
})
