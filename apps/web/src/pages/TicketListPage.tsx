import { Plus, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NewTicketDialog } from '../components/NewTicketDialog'
import { TicketFilters, type Filters } from '../components/TicketFilters'
import { TicketTable } from '../components/TicketTable'
import { getJson, type Customer, type TicketListItem } from '../lib/api'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; items: TicketListItem[]; filtered: boolean }

const SEARCH_DELAY_MS = 300
const TOAST_MS = 5000

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches('input, textarea, select'))

// หน้าคิวงาน: ค้นหา กรอง และรับแจ้งเหตุ
export const TicketListPage = () => {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [searchText, setSearchText] = useState('')
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters>({ customerId: '', tier: '' })
  const [customers, setCustomers] = useState<Customer[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [reloadCount, setReloadCount] = useState(0)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const timer = setTimeout(() => setQ(searchText.trim()), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [searchText])

  // คำขอเก่าถูกยกเลิกเมื่อเงื่อนไขเปลี่ยน ผลที่มาช้าจึงไม่ทับผลใหม่
  const { customerId, tier } = filters
  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ q, customerId, tier })
    getJson<{ items: TicketListItem[] }>(`/api/tickets?${query}`, controller.signal)
      .then((data) =>
        setState({ kind: 'ready', items: data.items, filtered: Boolean(q || customerId || tier) })
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'โหลดรายการ Ticket ไม่สำเร็จ'
        setState({ kind: 'error', message })
      })
    return () => controller.abort()
  }, [q, customerId, tier, reloadCount])

  useEffect(() => {
    const controller = new AbortController()
    getJson<{ items: Customer[] }>('/api/customers', controller.signal)
      .then((data) => setCustomers(data.items))
      // ถ้า API ใช้ไม่ได้ รายการ Ticket จะแสดงข้อความ Error อยู่แล้ว
      .catch(() => {})
    return () => controller.abort()
  }, [reloadCount])

  // กด / เพื่อเริ่มค้นหา (ตรวจ code ด้วย เพราะแป้นพิมพ์ภาษาไทยได้ตัว ฝ)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isSlash = event.key === '/' || (event.code === 'Slash' && !event.shiftKey)
      if (!isSlash || event.ctrlKey || event.altKey || event.metaKey) return
      if (dialogOpen || isTypingTarget(event.target)) return
      event.preventDefault()
      searchRef.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialogOpen])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <>
      <header className="flex items-center gap-4 border-b border-line bg-surface px-8 py-3">
        <div
          role="search"
          className="flex max-w-[480px] flex-1 items-center gap-2 rounded-sm border border-line-strong bg-paper px-3 py-1.5 focus-within:ring-3 focus-within:ring-brand/35"
        >
          <Search aria-hidden="true" className="size-4 text-ink-2" />
          <input
            ref={searchRef}
            type="search"
            aria-label="ค้นหา Ticket"
            aria-keyshortcuts="/"
            placeholder="ค้นหาเลข Ticket, เรื่อง, ลูกค้า หรือเลขสัญญา"
            maxLength={200}
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3 focus-visible:ring-0"
          />
          <kbd
            aria-hidden="true"
            className="rounded-sm border border-line-strong bg-surface px-1.5 font-sans text-xs text-ink-2"
          >
            /
          </kbd>
        </div>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover"
        >
          <Plus aria-hidden="true" className="size-4" />
          รับแจ้งเหตุ
        </button>
      </header>

      <section className="grid gap-3 px-8 pt-6 pb-8">
        <div className="mb-1">
          <h1 className="text-xl font-semibold">คิวงาน</h1>
          <p className="mt-0.5 text-sm text-ink-2">
            {state.kind === 'ready'
              ? `Ticket ที่ยังไม่ปิด ${state.items.length} รายการ จากลูกค้า ${new Set(state.items.map((t) => t.contract.id)).size} สัญญา เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป`
              : 'Ticket ที่ยังไม่ปิด เรียงตามเวลาที่เหลือของ SLA ขั้นถัดไป'}
          </p>
        </div>

        <TicketFilters filters={filters} customers={customers} onChange={setFilters} />

        {state.kind === 'loading' && <p className="text-ink-2">กำลังโหลดรายการ Ticket...</p>}

        {state.kind === 'error' && (
          <div
            role="alert"
            className="flex items-center justify-between gap-4 rounded-md border border-line bg-surface px-4 py-3"
          >
            <p>{state.message}</p>
            <button
              type="button"
              onClick={() => {
                setState({ kind: 'loading' })
                setReloadCount((count) => count + 1)
              }}
              className="shrink-0 rounded-sm border border-line-strong bg-surface px-2.5 py-1 text-sm hover:bg-paper"
            >
              โหลดอีกครั้ง
            </button>
          </div>
        )}

        {state.kind === 'ready' &&
          (state.items.length > 0 ? (
            <TicketTable items={state.items} />
          ) : (
            <p className="rounded-md border border-line bg-surface px-4 py-8 text-center">
              {state.filtered
                ? 'ไม่พบ Ticket ที่ตรงกับการค้นหา ลองคำค้นอื่นหรือล้างตัวกรอง'
                : 'ไม่มี Ticket ที่ยังไม่ปิด กด "รับแจ้งเหตุ" เมื่อมีลูกค้าแจ้งเข้ามา'}
            </p>
          ))}
      </section>

      {dialogOpen && (
        <NewTicketDialog
          customers={customers}
          onClose={() => setDialogOpen(false)}
          onCreated={(code) => {
            setToast(`รับแจ้งเหตุแล้ว ${code}`)
            setReloadCount((count) => count + 1)
          }}
        />
      )}

      <div role="status" className="fixed right-6 bottom-6">
        {toast && <p className="rounded-md bg-ink px-4 py-3 text-surface">{toast}</p>}
      </div>
    </>
  )
}
