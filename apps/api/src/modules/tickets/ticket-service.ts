import { and, asc, eq, ne, or, sql, type AnyColumn } from 'drizzle-orm'
import type { Db } from '../../db/client'
import {
  contracts,
  customers,
  engineers,
  sites,
  ticketEvents,
  tickets,
  type NewTicket
} from '../../db/schema'
import { notFound, unprocessable } from '../../lib/errors'
import { calcSla } from '../../legacy/sla'
import { formatThaiDate, toTicketRow } from '../../legacy/ticket-utils'
import { isContractActive, toThaiDateString } from '../contracts/contract-service'
import { nextTicketCode } from './ticket-code'
import type { CreateTicketInput, ListTicketsQuery } from './ticket-schema'
import { sortTickets } from './ticket-sort'

const MAX_CODE_ATTEMPTS = 3

// Drizzle ห่อ Error ของ SQLite ไว้ใน cause
const isDuplicateCode = (error: unknown) =>
  error instanceof Error &&
  error.cause instanceof Error &&
  error.cause.message.includes('UNIQUE constraint failed: tickets.code')

/** บันทึก Ticket ด้วยเลขถัดไป ถ้าคำขออื่นใช้เลขนั้นไปก่อน ให้ออกเลขใหม่ */
const insertWithNextCode = async (db: Db, values: Omit<NewTicket, 'code'>) => {
  for (let attempt = 1; ; attempt++) {
    const code = await nextTicketCode(db)
    try {
      const [ticket] = await db
        .insert(tickets)
        .values({ ...values, code })
        .returning()
      if (!ticket) throw new Error('บันทึก Ticket ไม่สำเร็จ')
      return ticket
    } catch (error) {
      if (attempt >= MAX_CODE_ATTEMPTS || !isDuplicateCode(error)) throw error
    }
  }
}

const ticketRows = (db: Db) =>
  db
    .select({ ticket: tickets, customer: customers, contract: contracts, engineer: engineers })
    .from(tickets)
    .innerJoin(customers, eq(tickets.customerId, customers.id))
    .innerJoin(contracts, eq(tickets.contractId, contracts.id))
    .leftJoin(engineers, eq(tickets.engineerId, engineers.id))

// ใช้ instr แทน LIKE เพื่อให้ % และ _ ในคำค้นเป็นตัวอักษรธรรมดา
const containsText = (column: AnyColumn, text: string) =>
  sql`instr(lower(${column}), lower(${text})) > 0`

const matchesQuery = ({ q, status, tier, customerId }: ListTicketsQuery) =>
  and(
    status ? eq(tickets.status, status) : ne(tickets.status, 'resolved'),
    tier ? eq(contracts.tier, tier) : undefined,
    customerId ? eq(tickets.customerId, customerId) : undefined,
    q
      ? or(
          containsText(tickets.code, q),
          containsText(tickets.title, q),
          containsText(customers.name, q),
          containsText(contracts.number, q)
        )
      : undefined
  )

/**
 * ค้นหาและกรอง Ticket ถ้าไม่ระบุสถานะจะแสดงเฉพาะที่ยังไม่ปิด
 * (ยังใช้ legacy/ticket-utils ประกอบแถว)
 */
export const listTickets = async (db: Db, query: ListTicketsQuery, now: Date) => {
  const rows = await ticketRows(db).where(matchesQuery(query))
  return sortTickets(rows.map((row) => toTicketRow(row, now)))
}

/** คืนสัญญาที่ใช้รับแจ้งเหตุได้ ถ้าใช้ไม่ได้จะโยน AppError 422 */
const getUsableContract = async (db: Db, input: CreateTicketInput, now: Date) => {
  const [contract] = await db.select().from(contracts).where(eq(contracts.id, input.contractId))
  if (!contract) {
    throw unprocessable(
      'CONTRACT_NOT_FOUND',
      `บันทึกไม่ได้ ไม่พบสัญญารหัส ${input.contractId} เลือกสัญญาของลูกค้าอีกครั้ง`
    )
  }
  if (contract.customerId !== input.customerId) {
    throw unprocessable(
      'CONTRACT_CUSTOMER_MISMATCH',
      `บันทึกไม่ได้ สัญญา ${contract.number} ไม่ใช่ของลูกค้ารายนี้ เลือกสัญญาของลูกค้าที่แจ้ง`
    )
  }

  const today = toThaiDateString(now)
  if (!isContractActive(contract, today)) {
    const period =
      today < contract.startDate
        ? `จะเริ่มวันที่ ${formatThaiDate(contract.startDate)}`
        : `สิ้นสุดแล้วเมื่อ ${formatThaiDate(contract.endDate)}`
    throw unprocessable(
      'CONTRACT_INACTIVE',
      `บันทึกไม่ได้ สัญญา ${contract.number} ${period} เลือกสัญญาที่ยังใช้งานอยู่ หรือแจ้งผู้ดูแลลูกค้า`
    )
  }
  return contract
}

const assertSiteOfCustomer = async (db: Db, siteId: string, customerId: string) => {
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId))
  if (site?.customerId !== customerId) {
    throw unprocessable(
      'SITE_CUSTOMER_MISMATCH',
      'บันทึกไม่ได้ ไม่พบหน้างานนี้ของลูกค้าที่แจ้ง เลือกหน้างานของลูกค้ารายนี้'
    )
  }
}

/**
 * สร้าง Ticket ใหม่พร้อมบันทึกเหตุการณ์ "รับแจ้งเหตุ"
 *
 * ขั้นตอน
 * 1. ตรวจว่าสัญญาเป็นของลูกค้าและยังใช้งานอยู่ และหน้างาน (ถ้าระบุ) เป็นของลูกค้า
 * 2. ออกเลข Ticket ถัดไปด้วย nextTicketCode
 * 3. บันทึก Ticket สถานะ new พร้อมเวลารับแจ้ง
 * 4. บันทึกเหตุการณ์ของระบบใน ticket_events
 */
export const createTicket = async (db: Db, input: CreateTicketInput, now: Date) => {
  const reportedAt = now.toISOString()
  const contract = await getUsableContract(db, input, now)
  if (input.siteId) await assertSiteOfCustomer(db, input.siteId, input.customerId)

  const ticket = await insertWithNextCode(db, {
    customerId: input.customerId,
    contractId: input.contractId,
    siteId: input.siteId ?? null,
    title: input.title,
    description: input.description ?? '',
    priority: input.priority,
    channel: input.channel,
    requiresOnsite: input.requiresOnsite,
    status: 'new',
    reportedAt
  })

  await db.insert(ticketEvents).values({
    ticketId: ticket.id,
    kind: 'system',
    author: 'ระบบ',
    body: `รับแจ้งเหตุ ${ticket.code}`,
    createdAt: reportedAt
  })

  return { ...ticket, contract }
}

/** รายละเอียด Ticket พร้อมลูกค้า สัญญา หน้างาน ช่าง SLA และประวัติ */
export const getTicketByCode = async (db: Db, code: string, now: Date) => {
  const [row] = await ticketRows(db).where(eq(tickets.code, code))
  if (!row) throw notFound(`ไม่พบ Ticket ${code} ตรวจเลข Ticket อีกครั้ง`)

  const [site] = row.ticket.siteId
    ? await db.select().from(sites).where(eq(sites.id, row.ticket.siteId))
    : []
  const events = await db
    .select()
    .from(ticketEvents)
    .where(eq(ticketEvents.ticketId, row.ticket.id))
    .orderBy(asc(ticketEvents.createdAt), asc(ticketEvents.id))

  return {
    ...row.ticket,
    customer: row.customer,
    contract: row.contract,
    site: site ?? null,
    engineer: row.engineer,
    sla: calcSla(row.ticket, row.contract.tier, now),
    events
  }
}
