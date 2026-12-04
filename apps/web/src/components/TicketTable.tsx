import type { SlaState, TicketListItem } from '../lib/api'
import { EngineerCell } from './EngineerCell'
import { SlaFuse } from './SlaFuse'
import { PriorityBars, StatusLabel, TierBadge } from './TicketBadges'

// เส้นสีด้านซ้าย 3px เฉพาะใกล้เกินและเกิน SLA
const ROW_EDGE: Partial<Record<SlaState, string>> = {
  risk: 'shadow-[inset_3px_0_0_var(--color-sla-risk)]',
  breach: 'shadow-[inset_3px_0_0_var(--color-sla-breach)]'
}

const COLUMNS = [
  { label: 'Ticket', width: 'w-[84px]' },
  { label: 'เรื่องและลูกค้า', width: '' },
  { label: 'สัญญา', width: 'w-[86px]' },
  { label: 'ระดับ', width: 'w-[76px]' },
  { label: 'สถานะ', width: 'w-[150px]' },
  { label: 'ช่าง', width: 'w-[150px]' },
  { label: 'SLA ขั้นถัดไป', width: 'w-[226px]' }
]

export const TicketTable = ({ items }: { items: TicketListItem[] }) => (
  <div className="overflow-x-auto rounded-md border border-line bg-surface">
    <table className="w-full border-collapse text-left">
      <thead>
        <tr>
          {COLUMNS.map(({ label, width }) => (
            <th
              key={label}
              scope="col"
              className={`border-b border-line px-3 py-2 text-sm font-medium text-ink-2 ${width}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((ticket) => (
          <tr
            key={ticket.id}
            className={`border-b border-line last:border-b-0 hover:bg-row-hover ${ROW_EDGE[ticket.sla.state] ?? ''}`}
          >
            <td className="px-3 py-3 text-sm whitespace-nowrap text-ink-2">{ticket.code}</td>
            <td className="px-3 py-3">
              <div className="font-medium">{ticket.title}</div>
              <div className="text-sm text-ink-2">{ticket.customer.name}</div>
            </td>
            <td className="px-3 py-3">
              <TierBadge tier={ticket.contract.tier} label={ticket.contract.tierLabel} />
            </td>
            <td className="px-3 py-3">
              <PriorityBars level={ticket.priority} />
            </td>
            <td className="px-3 py-3 whitespace-nowrap">
              <StatusLabel status={ticket.status} label={ticket.statusLabel} />
            </td>
            <td className="px-3 py-3">
              <EngineerCell engineer={ticket.engineer} />
            </td>
            <td className="px-3 py-3">
              <SlaFuse {...ticket.sla} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)
