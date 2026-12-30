// Checks online payment against a stand-in for Razorpay. Needs, in another terminal:
//   npx supabase functions serve --env-file tests/functions.env
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { API_URL, PUBLISHABLE_KEY, admin, cleanUp, customer, line, must, orderByToken, place, product, root, signUp, stock, stranger, visitor } from './helpers.mjs'

// Stand-in Razorpay: remembers orders, and the payments each test adds to them.
const orders = new Map(), payments = new Map()
let down = false
const razorpay = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c
  const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)) }
  if (down) return send(503, { error: 'down' })
  if (req.headers.authorization !== 'Basic ' + btoa('rzp_test_standin:standin-secret')) return send(401, {})
  if (req.method === 'POST' && req.url === '/v1/orders') { const o = { ...JSON.parse(body), id: 'order_' + randomUUID().slice(0, 14) }; orders.set(o.id, o); return send(200, o) }
  const id = req.url.match(/^\/v1\/orders\/(\w+[\w-]*)\/payments$/)?.[1]
  return id ? send(200, { items: payments.get(id) || [] }) : send(404, {})
})
const call = async (name, body) => {
  const res = await fetch(`${API_URL}/functions/v1/${name}`, { method: body ? 'POST' : 'GET', headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  return { status: res.status, ...await res.json() }
}
const request = (items, total, who = customer(), id = randomUUID()) => ({ p_request_id: id, p_customer: who, p_items: items, p_expected_total: total })
const start = async (items, total) => { const r = await call('checkout', request(items, total)); assert.equal(r.status, 200, r.error); return { ...r, order: await orderByToken(r.token) } }
const payment = (order, extra) => ({ id: 'pay_' + randomUUID().slice(0, 14), order_id: order.razorpay_order_id, amount: order.total * 100, currency: 'INR', status: 'captured', ...extra })
const webhook = async (p, { event = 'payment.captured', secret = 'standin-webhook-secret', tamper = s => s } = {}) => {
  const body = JSON.stringify({ event, payload: { payment: { entity: p } } })
  const res = await fetch(`${API_URL}/functions/v1/razorpay-webhook`, { method: 'POST', headers: { 'X-Razorpay-Signature': createHmac('sha256', secret).update(body).digest('hex') }, body: tamper(body) })
  return { status: res.status, ...await res.json() }
}
const state = async t => { const o = await orderByToken(t); return [o.status, o.payment] }
const expire = async order => { must(await root.from('orders').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('id', order.id)); must(await root.rpc('expire_unpaid_orders')) }

before(async () => {
  await new Promise(r => razorpay.listen(9797, '127.0.0.1', r))
  assert.equal((await call('checkout')).online, true, 'Start the functions first: npx supabase functions serve --env-file tests/functions.env')
  await Promise.all([signUp(admin, true), signUp(stranger, false)])
})
after(async () => { await cleanUp(); razorpay.closeAllConnections(); razorpay.close() })

test('starting payment holds stock, and the server sets the amount', async () => {
  const p = await product({ price: 700 })
  const { pay, order } = await start([{ ...line(p, 2), price: 1 }], 1499)
  assert.deepEqual([order.status, order.payment, order.method, order.total], ['Awaiting payment', 'Pending', 'Online', 1499])
  assert.deepEqual([pay.amount, pay.key, pay.order_id], [149900, 'rzp_test_standin', order.razorpay_order_id])
  const sent = orders.get(pay.order_id)
  assert.deepEqual([sent.amount, sent.currency, sent.receipt, sent.payment.capture], [149900, 'INR', order.number, 'automatic'])
  assert.ok(pay.timeout > 1700 && pay.timeout <= 1800)
  assert.equal(await stock(p), 3)
  assert.match((await call('checkout', request([line(p, 9)], 6300))).error, /only 3 left/)
})

test('nobody can mark an order paid from the browser', async () => {
  const p = await product(), { token, order } = await start([line(p)], 599)
  for (const c of [visitor, stranger, admin]) {
    for (const [fn, args] of [['mark_order_paid', { p_razorpay_order_id: order.razorpay_order_id, p_razorpay_payment_id: 'x', p_amount_paise: 59900 }], ['place_online_order', request([line(p)], 599)], ['expire_order', { p_id: order.id }], ['expire_unpaid_orders', {}], ['move_stock', { p_order_id: order.id, p_sign: 1 }]]) assert.ok((await c.rpc(fn, args)).error, fn)
  }
  assert.ok((await admin.rpc('set_order_payment', { p_id: order.id, p_payment: 'Paid' })).error)
  assert.ok((await admin.rpc('set_order_status', { p_id: order.id, p_status: 'Confirmed' })).error)
  await call('confirm-payment', { token, razorpay_payment_id: 'pay_fake', status: 'captured' })
  assert.deepEqual(await state(token), ['Awaiting payment', 'Pending'])
  assert.equal(await stock(p), 4)
})

test('a genuine webhook marks the order paid, however often it repeats', async () => {
  const p = await product(), { token, order } = await start([line(p)], 599), pay = payment(order)
  const results = await Promise.all([webhook(pay), webhook(pay, { event: 'order.paid' }), webhook(pay)])
  assert.deepEqual(results.map(r => r.status), [200, 200, 200])
  assert.equal(results.filter(r => r.result === 'paid').length, 1)
  assert.deepEqual(await state(token), ['New', 'Paid'])
  assert.equal(await stock(p), 4)
})

test('forged, altered, wrong-amount and failed payments are refused', async () => {
  const p = await product(), { token, order } = await start([line(p)], 599), pay = payment(order)
  assert.equal((await webhook(pay, { secret: 'guess' })).status, 401)
  assert.equal((await webhook(pay, { tamper: s => s.replace('59900', '59901') })).status, 401)
  assert.equal((await fetch(`${API_URL}/functions/v1/razorpay-webhook`, { method: 'POST', body: '{}' })).status, 401)
  assert.equal((await webhook(payment(order, { amount: 100 }))).result, 'wrong amount')
  assert.equal((await webhook(payment(order, { currency: 'USD' }))).result, 'wrong currency')
  assert.equal((await webhook(payment(order, { status: 'failed' }))).result, 'ignored')
  assert.equal((await webhook(pay, { event: 'payment.failed' })).result, 'ignored')
  assert.equal((await webhook(payment({ total: 599, razorpay_order_id: 'order_other' }))).result, 'unknown order')
  assert.deepEqual(await state(token), ['Awaiting payment', 'Pending'])
})

test('checking with Razorpay works when the webhook never comes', async () => {
  const p = await product(), { token, order } = await start([line(p)], 599)
  payments.set(order.razorpay_order_id, [payment(order, { status: 'failed' }), payment(order, { status: 'authorized' })])
  await call('confirm-payment', { token }); assert.deepEqual(await state(token), ['Awaiting payment', 'Pending'])
  payments.get(order.razorpay_order_id).push(payment(order))
  await call('confirm-payment', { token }); assert.deepEqual(await state(token), ['New', 'Paid'])
})

test('unpaid orders expire and return their stock once', async () => {
  const p = await product(), { token, order } = await start([line(p, 2)], 1099)
  must(await root.rpc('expire_unpaid_orders')); assert.equal(await stock(p), 3)
  await expire(order); must(await root.rpc('expire_unpaid_orders'))
  assert.deepEqual(await state(token), ['Cancelled', 'Expired']); assert.equal(await stock(p), 5)
  assert.equal((await call('checkout', { token })).pay, undefined)
})

test('a late payment is honoured if stock remains, otherwise needs a refund', async () => {
  const p = await product({ stock: 2 }), a = await start([line(p)], 599), b = await start([line(p)], 599)
  await expire(a.order); await expire(b.order)
  assert.equal((await webhook(payment(a.order))).result, 'paid'); assert.equal(await stock(p), 1)
  must(await place([line(p)], 599))
  assert.equal((await webhook(payment(b.order))).result, 'needs refund')
  assert.deepEqual(await state(b.token), ['Cancelled', 'Needs refund']); assert.equal(await stock(p), 0)
})

test('payment and expiry at the same moment never lose or double-count stock', async () => {
  const p = await product({ stock: 10 }), all = []
  for (let i = 0; i < 8; i++) all.push(await start([line(p)], 599))
  must(await root.from('orders').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).in('id', all.map(x => x.order.id)))
  await Promise.all([...all.map(x => webhook(payment(x.order))), root.rpc('expire_unpaid_orders'), root.rpc('expire_unpaid_orders')])
  for (const x of all) assert.deepEqual(await state(x.token), ['New', 'Paid'])
  assert.equal(await stock(p), 2)
})

test('if Razorpay is down, the customer is told and the stock is returned', async () => {
  const p = await product(); down = true
  try { const r = await call('checkout', request([line(p)], 599)); assert.equal(r.status, 400); assert.match(r.error, /choose Cash on Delivery/) } finally { down = false }
  assert.equal(await stock(p), 5)
})

test('repeating a request, or paying later from the order page, reuses the same order', async () => {
  const p = await product(), body = request([line(p)], 599)
  const results = await Promise.all([call('checkout', body), call('checkout', body), call('checkout', body)])
  assert.equal(new Set(results.map(r => r.token)).size, 1); assert.equal(new Set(results.map(r => r.pay.order_id)).size, 1)
  assert.equal((await call('checkout', { token: results[0].token })).pay.order_id, results[0].pay.order_id)
  assert.equal(await stock(p), 4)
})

test('admins cancel and refund paid online orders safely', async () => {
  const p = await product(), { token, order } = await start([line(p)], 599)
  await webhook(payment(order))
  const status = s => admin.rpc('set_order_status', { p_id: order.id, p_status: s }), pay = s => admin.rpc('set_order_payment', { p_id: order.id, p_payment: s })
  must(await status('Confirmed')); assert.ok((await pay('Unpaid')).error); assert.ok((await status('Awaiting payment')).error)
  must(await status('Cancelled')); assert.deepEqual(await state(token), ['Cancelled', 'Needs refund']); assert.equal(await stock(p), 5)
  must(await pay('Refunded')); assert.match((await status('New')).error.message, /refunded/)
  assert.deepEqual(await state(token), ['Cancelled', 'Refunded'])
})

test('a payment for an order the admin cancelled needs a refund', async () => {
  const p = await product(), { token, order } = await start([line(p)], 599)
  must(await admin.rpc('set_order_status', { p_id: order.id, p_status: 'Cancelled' })); assert.equal(await stock(p), 5)
  assert.equal((await webhook(payment(order))).result, 'needs refund')
  assert.deepEqual(await state(token), ['Cancelled', 'Needs refund']); assert.equal(await stock(p), 5)
})
