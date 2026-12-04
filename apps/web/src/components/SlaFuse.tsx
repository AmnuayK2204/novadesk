import type { CSSProperties } from 'react'
import type { TicketListItem } from '../lib/api'

// SLA Fuse: สัดส่วนเวลาที่ใช้ไปของ SLA ขั้นถัดไป ต้องมีข้อความกำกับเสมอ (design.md หัวข้อ 4)
export const SlaFuse = ({ state, usedPercent, label, target }: TicketListItem['sla']) => (
  <div className="fuse" data-state={state} style={{ '--used': usedPercent } as CSSProperties}>
    <div className="fuse-track" aria-hidden="true">
      <div className="fuse-fill" />
    </div>
    <div className="fuse-label">
      <strong>{label}</strong>
      <span>{target}</span>
    </div>
  </div>
)
