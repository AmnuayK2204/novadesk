import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { Db } from '../../db/client'
import { parseOrThrow } from '../../lib/validate'
import { createTicketInput, listTicketsQuery, ticketCodeParam } from './ticket-schema'
import { createTicket, getTicketByCode, listTickets } from './ticket-service'

export const ticketRoutes = (db: Db, now: () => Date) =>
  new Hono()
    .get('/', async (c) => {
      const query = parseOrThrow(listTicketsQuery, c.req.query())
      const items = await listTickets(db, query, now())
      return c.json({ items, total: items.length })
    })
    .post('/', async (c) => {
      // app.onError แปลง HTTPException 400 เป็น INVALID_JSON
      const body: unknown = await c.req.json().catch(() => {
        throw new HTTPException(400)
      })
      const input = parseOrThrow(createTicketInput, body)
      return c.json(await createTicket(db, input, now()), 201)
    })
    .get('/:code', async (c) => {
      const { code } = parseOrThrow(ticketCodeParam, c.req.param())
      return c.json(await getTicketByCode(db, code, now()))
    })
