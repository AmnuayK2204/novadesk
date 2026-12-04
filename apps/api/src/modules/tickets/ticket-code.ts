import { desc, sql } from 'drizzle-orm'
import type { Db } from '../../db/client'
import { tickets } from '../../db/schema'

const PREFIX = 'ND-'

/** หาเลข Ticket ถัดไปจากเลขล่าสุดในระบบ เช่น ND-2044 → ND-2045 */
export const nextTicketCode = async (db: Db) => {
  // เรียงตามเลขหลัง "ND-" แบบตัวเลข เพราะเทียบเป็นข้อความแล้ว ND-999 จะมากกว่า ND-1000
  const [last] = await db
    .select()
    .from(tickets)
    .orderBy(desc(sql`cast(substr(${tickets.code}, 4) as integer)`))
    .limit(1)
  if (!last) return `${PREFIX}1`
  const lastNumber = Number(last.code.slice(PREFIX.length))
  return `${PREFIX}${lastNumber + 1}`
}
