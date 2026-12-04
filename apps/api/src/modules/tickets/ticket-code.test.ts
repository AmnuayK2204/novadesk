import { describe, expect, it } from 'vitest'
import { tickets } from '../../db/schema'
import { seedReference, seedTickets } from '../../db/seed'
import { createTestDb, TEST_NOW } from '../../db/test-utils'
import { nextTicketCode } from './ticket-code'
import { createTicket } from './ticket-service'

const input = {
  customerId: 'cus-vejthara',
  contractId: 'ma-2569-014',
  title: 'เครื่องพิมพ์ห้องจ่ายยาไม่พิมพ์',
  priority: 3,
  channel: 'phone',
  requiresOnsite: false
} as const

/** ฐานข้อมูลที่มี Ticket ND-1 ถึง ND-1000 เหมือนหลังนำเข้าข้อมูลจากระบบเดิม */
const createImportedDb = async () => {
  const db = createTestDb()
  await seedReference(db)
  await seedTickets(
    db,
    Array.from({ length: 1000 }, (_, i) => ({
      code: `ND-${i + 1}`,
      customerId: input.customerId,
      contractId: input.contractId,
      title: `Ticket ${i + 1}`,
      priority: 3 as const,
      reportedAgo: 10
    })),
    TEST_NOW
  )
  return db
}

describe('เลข Ticket หลังมี ND-1 ถึง ND-1000', () => {
  it('เลขถัดไปคือ ND-1001', async () => {
    const db = await createImportedDb()

    expect(await nextTicketCode(db)).toBe('ND-1001')
  })

  it('สร้าง Ticket ใหม่สำเร็จและได้ ND-1001', async () => {
    const db = await createImportedDb()

    const ticket = await createTicket(db, { ...input }, TEST_NOW)

    expect(ticket.code).toBe('ND-1001')
    expect(await db.select().from(tickets)).toHaveLength(1001)
  })
})
