import { z } from 'zod'
import { CONTRACT_TIERS, TICKET_CHANNELS, TICKET_STATUSES } from '../../db/schema'

export const ticketCodeParam = z.object({
  code: z.string().regex(/^ND-\d+$/, 'เลข Ticket ต้องอยู่ในรูปแบบ ND-1234')
})

// ตัดช่องว่างหัวท้าย และถือว่าค่าว่างคือไม่ได้ส่งมา
const dropBlankValues = (query: unknown) =>
  Object.fromEntries(
    Object.entries(query as Record<string, string>)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value !== '')
  )

export const listTicketsQuery = z.preprocess(
  dropBlankValues,
  z.object({
    q: z.string().max(200, 'คำค้นยาวเกิน 200 ตัวอักษร ย่อให้สั้นลง').optional(),
    status: z
      .enum(TICKET_STATUSES, { error: `สถานะต้องเป็น ${TICKET_STATUSES.join(', ')}` })
      .optional(),
    tier: z
      .enum(CONTRACT_TIERS, { error: `ระดับสัญญาต้องเป็น ${CONTRACT_TIERS.join(', ')}` })
      .optional(),
    customerId: z.string().optional()
  })
)

export type ListTicketsQuery = z.infer<typeof listTicketsQuery>

// ข้อความใน { error } ใช้ทั้งกรณีไม่ส่งค่าและส่งผิดชนิด
const requiredId = (message: string) => z.string({ error: message }).min(1, message)

const PRIORITY_MESSAGE = 'ต้องเลือกระดับความสำคัญ P1-P4 (ส่งเป็นตัวเลข 1-4)'

export const createTicketInput = z.object(
  {
    customerId: requiredId('ต้องเลือกลูกค้า'),
    contractId: requiredId('ต้องเลือกสัญญา'),
    siteId: requiredId('ต้องเลือกหน้างาน หรือไม่ต้องส่งค่านี้').optional(),
    title: z
      .string({ error: 'ต้องระบุเรื่อง' })
      .trim()
      .min(1, 'ต้องระบุเรื่อง')
      .max(200, 'เรื่องยาวเกิน 200 ตัวอักษร ย่อให้สั้นลง'),
    description: z
      .string({ error: 'รายละเอียดต้องเป็นข้อความ' })
      .max(5000, 'รายละเอียดยาวเกิน 5000 ตัวอักษร ย่อให้สั้นลง')
      .optional(),
    priority: z
      .number({ error: PRIORITY_MESSAGE })
      .int(PRIORITY_MESSAGE)
      .min(1, PRIORITY_MESSAGE)
      .max(4, PRIORITY_MESSAGE),
    channel: z.enum(TICKET_CHANNELS, { error: 'ต้องเลือกช่องทางแจ้ง: phone, email, line หรือ portal' }),
    requiresOnsite: z.boolean({ error: 'ต้องไปหน้างานต้องเป็น true หรือ false' }).default(false)
  },
  { error: 'ต้องส่งข้อมูล Ticket เป็น JSON Object' }
)

export type CreateTicketInput = z.infer<typeof createTicketInput>
