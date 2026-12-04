import { ChevronDown } from 'lucide-react'
import { TIER_LABELS, type Customer } from '../lib/api'

export type Filters = { customerId: string; tier: string }

type FilterSelectProps = {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
}

const FilterSelect = ({ label, value, options, onChange }: FilterSelectProps) => (
  <span className="relative inline-flex items-center">
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="field-sizing-content appearance-none rounded-sm border border-line-strong bg-surface py-1 pr-7 pl-2.5 text-sm hover:bg-paper"
    >
      <option value="">{label}: ทั้งหมด</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {label}: {option.label}
        </option>
      ))}
    </select>
    <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 size-3.5" />
  </span>
)

type Props = {
  filters: Filters
  customers: Customer[]
  onChange: (filters: Filters) => void
}

export const TicketFilters = ({ filters, customers, onChange }: Props) => (
  <div className="flex flex-wrap items-center gap-2">
    <FilterSelect
      label="ลูกค้า"
      value={filters.customerId}
      options={customers.map((c) => ({ value: c.id, label: c.name }))}
      onChange={(customerId) => onChange({ ...filters, customerId })}
    />
    <FilterSelect
      label="สัญญา"
      value={filters.tier}
      options={Object.entries(TIER_LABELS).map(([value, label]) => ({ value, label }))}
      onChange={(tier) => onChange({ ...filters, tier })}
    />
    <span className="ml-auto text-sm text-ink-2">เรียงตาม: เวลาที่เหลือของ SLA (น้อยไปมาก)</span>
  </div>
)
