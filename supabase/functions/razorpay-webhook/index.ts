// Razorpay calls this when a payment is captured. Repeated calls are harmless: see mark_order_paid.
import { markPaid, reply, serve, webhookSecret } from '../_shared/shop.ts'

const encode = (s: string) => new TextEncoder().encode(s)

serve(async req => {
  const raw = await req.text()
  const signature = req.headers.get('x-razorpay-signature') ?? ''
  if (!webhookSecret || !/^[0-9a-f]{64}$/i.test(signature)) return reply({ error: 'Bad signature' }, 401)
  const key = await crypto.subtle.importKey('raw', encode(webhookSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  const bytes = Uint8Array.from(signature.match(/../g)!, h => parseInt(h, 16))
  if (!await crypto.subtle.verify('HMAC', key, bytes, encode(raw))) return reply({ error: 'Bad signature' }, 401)

  const event = JSON.parse(raw), payment = event.payload?.payment?.entity
  if (['payment.captured', 'order.paid'].includes(event.event) && payment?.order_id && payment.status === 'captured') return reply({ result: await markPaid(payment) })
  return reply({ result: 'ignored' })
})
