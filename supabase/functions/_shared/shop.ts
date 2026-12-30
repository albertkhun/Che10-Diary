import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const env = (name: string) => Deno.env.get(name)?.trim() || ''
const url = env('SUPABASE_URL')
const live = new URL(url).hostname.endsWith('.supabase.co')

// Full database access. This key stays on the server.
export const db = createClient(url, JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default ?? env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })

const keyId = env('RAZORPAY_KEY_ID'), keySecret = env('RAZORPAY_KEY_SECRET')
export const webhookSecret = env('RAZORPAY_WEBHOOK_SECRET')
// Test keys accept fake money, so the live shop ignores them. Local testing ignores live keys.
export const razorpayKey = keySecret && webhookSecret && keyId.startsWith(live ? 'rzp_live_' : 'rzp_test_') ? keyId : ''
const api = (!live && env('RAZORPAY_API_URL')) || 'https://api.razorpay.com/v1'

export async function razorpay(path: string, body?: unknown) {
  const res = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`Razorpay ${path.split('/')[1]} failed: ${res.status} ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })

// A message written for customers. Anything else is logged and shown as a general error.
export class ShopError extends Error {}
export const serve = (handler: (req: Request) => Promise<Response>) => Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  try { return await handler(req) } catch (e) {
    if (e instanceof ShopError) return reply({ error: e.message }, 400)
    console.error(e)
    return reply({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

export async function orderByToken(token: unknown) {
  if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/i.test(token)) throw new ShopError('We couldn’t find that order.')
  const { data, error } = await db.from('orders').select('id, number, token, total, status, payment, method, expires_at, razorpay_order_id').eq('token', token).maybeSingle()
  if (error) throw error
  if (!data) throw new ShopError('We couldn’t find that order.')
  return data
}

export async function markPaid(payment: { id: string; order_id: string; amount: number; currency: string }) {
  if (payment.currency !== 'INR') { console.error('Unexpected currency', payment.id); return 'wrong currency' }
  const { data, error } = await db.rpc('mark_order_paid', { p_razorpay_order_id: payment.order_id, p_razorpay_payment_id: payment.id, p_amount_paise: payment.amount })
  if (error) throw error
  if (data !== 'paid' && data !== 'already done') console.error('Payment needs attention:', data, payment.id, payment.order_id)
  return data as string
}
