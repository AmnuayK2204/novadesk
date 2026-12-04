import { Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  getJson,
  postJson,
  TIER_LABELS,
  type Contract,
  type Customer,
  type TicketChannel
} from '../lib/api'

const PRIORITIES = [
  { value: '1', label: 'P1 วิกฤต' },
  { value: '2', label: 'P2 สูง' },
  { value: '3', label: 'P3 ปานกลาง' },
  { value: '4', label: 'P4 คำขอบริการ' }
]

const CHANNELS: { value: TicketChannel; label: string }[] = [
  { value: 'phone', label: 'โทรศัพท์' },
  { value: 'email', label: 'อีเมล' },
  { value: 'line', label: 'LINE' },
  { value: 'portal', label: 'Portal' }
]

const EMPTY_FORM = {
  customerId: '',
  contractId: '',
  title: '',
  priority: '',
  channel: '',
  requiresOnsite: false
}

const CONTROL =
  'w-full rounded-sm border border-line-strong bg-surface px-2.5 py-1.5 disabled:bg-paper disabled:text-ink-2'

const dateFormat = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
})

const formatDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`))

// ผูก label ด้วย id ไม่ครอบ Control เพื่อไม่ให้ข้อความตัวเลือกปนในชื่อช่อง
const Field = ({ label, children }: { label: string; children: (id: string) => ReactNode }) => {
  const id = useId()
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm text-ink-2">
        {label}
      </label>
      {children(id)}
    </div>
  )
}

type Props = {
  customers: Customer[]
  onClose: () => void
  onCreated: (code: string) => void
}

export const NewTicketDialog = ({ customers, onClose, onCreated }: Props) => {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const savingRef = useRef(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [loaded, setLoaded] = useState<{ customerId: string; items: Contract[] }>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // ไม่ปิด Dialog ใน cleanup เพราะ StrictMode จะเรียกซ้ำ แล้ว Event close จะปิดฟอร์มทันที
  useEffect(() => {
    if (!dialogRef.current?.open) dialogRef.current?.showModal()
  }, [])

  const { customerId } = form
  useEffect(() => {
    if (!customerId) return
    const controller = new AbortController()
    const query = new URLSearchParams({ customerId })
    getJson<{ items: Contract[] }>(`/api/contracts?${query}`, controller.signal)
      .then((data) => setLoaded({ customerId, items: data.items }))
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return
        setError(cause instanceof Error ? cause.message : 'โหลดสัญญาไม่สำเร็จ ลองเลือกลูกค้าใหม่')
      })
    return () => controller.abort()
  }, [customerId])

  const contracts = loaded?.customerId === customerId ? loaded.items : []

  const set = (changes: Partial<typeof EMPTY_FORM>) =>
    setForm((current) => ({ ...current, ...changes }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setError('')
    try {
      const ticket = await postJson<{ code: string }>('/api/tickets', {
        ...form,
        // ค่าที่ยังไม่เลือกไม่ต้องส่ง ให้ API ตอบข้อความว่าต้องเลือกอะไร
        priority: form.priority ? Number(form.priority) : undefined,
        channel: form.channel || undefined
      })
      onCreated(ticket.code)
      dialogRef.current?.close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'บันทึกไม่ได้ ลองอีกครั้ง')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="new-ticket-title"
      className="m-auto w-full max-w-[520px] rounded-md border border-line bg-surface p-0 text-ink backdrop:bg-ink/40"
    >
      <form onSubmit={submit} className="grid gap-4 p-6">
        <h2 id="new-ticket-title" className="text-lg font-semibold">
          รับแจ้งเหตุ
        </h2>

        <Field label="ลูกค้า">
          {(id) => (
            <select
              id={id}
              className={CONTROL}
              value={form.customerId}
              onChange={(e) => {
                setError('')
                set({ customerId: e.target.value, contractId: '' })
              }}
            >
              <option value="">เลือกลูกค้า</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="สัญญา">
          {(id) => (
            <select
              id={id}
              className={CONTROL}
              value={form.contractId}
              disabled={!form.customerId}
              onChange={(e) => set({ contractId: e.target.value })}
            >
              <option value="">{form.customerId ? 'เลือกสัญญา' : 'เลือกลูกค้าก่อน'}</option>
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.number} · {TIER_LABELS[c.tier]} · สิ้นสุด {formatDate(c.endDate)}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="เรื่อง">
          {(id) => (
            <input
              id={id}
              className={CONTROL}
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="ระดับ">
            {(id) => (
              <select
                id={id}
                className={CONTROL}
                value={form.priority}
                onChange={(e) => set({ priority: e.target.value })}
              >
                <option value="">เลือกระดับ</option>
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="ช่องทางแจ้ง">
            {(id) => (
              <select
                id={id}
                className={CONTROL}
                value={form.channel}
                onChange={(e) => set({ channel: e.target.value })}
              >
                <option value="">เลือกช่องทาง</option>
                {CHANNELS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="size-4 accent-brand"
            checked={form.requiresOnsite}
            onChange={(e) => set({ requiresOnsite: e.target.checked })}
          />
          ต้องไปหน้างาน
        </label>

        {error && (
          <p role="alert" className="rounded-sm border border-line-strong bg-paper px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="rounded-sm border border-line-strong bg-surface px-3.5 py-1.5 hover:bg-paper"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-sm border border-brand bg-brand px-3.5 py-1.5 font-medium text-surface hover:bg-brand-hover disabled:opacity-60"
          >
            <Plus aria-hidden="true" className="size-4" />
            {saving ? 'กำลังบันทึก...' : 'รับแจ้งเหตุ'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
