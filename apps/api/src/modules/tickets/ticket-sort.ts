type SortableTicket = {
  code: string
  status: string
  sla: { state: string; remainingMinutes: number }
}

const codeNumber = (code: string) => Number(code.slice('ND-'.length))

/**
 * ลำดับในคิวงาน
 * - ยังไม่ปิด: เวลาที่เหลือของ SLA ขั้นถัดไปน้อยไปมาก หยุดนับอยู่ท้าย เท่ากันเรียงตามเลข
 * - ปิดแล้ว: เลขใหม่ไปเก่า
 */
const compareTickets = (a: SortableTicket, b: SortableTicket) => {
  if (a.status === 'resolved' && b.status === 'resolved') {
    return codeNumber(b.code) - codeNumber(a.code)
  }
  return (
    Number(a.sla.state === 'paused') - Number(b.sla.state === 'paused') ||
    a.sla.remainingMinutes - b.sla.remainingMinutes ||
    codeNumber(a.code) - codeNumber(b.code)
  )
}

export const sortTickets = <T extends SortableTicket>(items: T[]) => items.toSorted(compareTickets)
