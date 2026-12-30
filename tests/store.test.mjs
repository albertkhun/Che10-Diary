// Checks order privacy, pricing and stock through the same API the website uses.
// Needs the local database: npx supabase start
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const env = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
const { API_URL, PUBLISHABLE_KEY, SECRET_KEY } = env
assert.match(API_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, 'These tests only run against the local database')

const connect = key => createClient(API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
const root = connect(SECRET_KEY), visitor = connect(PUBLISHABLE_KEY), admin = connect(PUBLISHABLE_KEY), stranger = connect(PUBLISHABLE_KEY)
const users = [], products = [], phones = []
const customer = extra => { const phone = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'); phones.push(phone); return { name: 'Test Buyer', phone, email: '', address: '12 Lake View Road', city: 'Pune', state: 'Maharashtra', pin: '411001', ...extra } }

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data }
async function signUp(client, isAdmin) {
  const email = `${randomUUID()}@test.local`, password = randomUUID()
  const { user } = must(await root.auth.admin.createUser({ email, password, email_confirm: true }))
  users.push(user.id)
  if (isAdmin) must(await root.from('admins').insert({ user_id: user.id }))
  must(await client.auth.signInWithPassword({ email, password }))
}
async function product(extra) {
  const p = must(await root.from('products').insert({ name: 'Test item', category: 'Desk', price: 500, stock: 5, image: 'x', status: 'Published', ...extra }).select().single())
  products.push(p.id)
  return p
}
const stock = async p => must(await root.from('products').select('stock').eq('id', p.id).single()).stock
const line = (p, qty = 1, extra) => ({ id: p.id, qty, size: '', color: '', ...extra })
const place = (items, total, { who = customer(), id = randomUUID(), client = visitor } = {}) => client.rpc('place_order', { p_request_id: id, p_customer: who, p_items: items, p_expected_total: total })
const orderByToken = async token => must(await root.from('orders').select('*, items:order_items(*)').eq('token', token).single())

before(() => Promise.all([signUp(admin, true), signUp(stranger, false)]))
after(async () => {
  must(await root.from('orders').delete().in('phone', phones))
  must(await root.from('products').delete().in('id', products))
  await Promise.all(users.map(id => root.auth.admin.deleteUser(id)))
})

test('visitors and non-admins cannot read orders, drafts or admins', async () => {
  const p = await product(), draft = await product({ status: 'Draft' })
  must(await place([line(p)], 599))
  for (const c of [visitor, stranger]) {
    for (const t of ['orders', 'order_items', 'admins']) assert.equal((await c.from(t).select('*')).data?.length || 0, 0, `${t} must be private`)
    assert.deepEqual(must(await c.from('products').select('id').in('id', [p.id, draft.id])), [{ id: p.id }])
  }
  assert.ok(must(await admin.from('orders').select('id')).length > 0)
  assert.equal(must(await admin.from('products').select('id').eq('id', draft.id)).length, 1)
})

test('visitors and non-admins cannot change anything', async () => {
  const p = await product(), order = await orderByToken(must(await place([line(p)], 599)))
  for (const c of [visitor, stranger]) {
    await c.from('products').update({ price: 1 }).eq('id', p.id)
    await c.from('products').delete().eq('id', p.id)
    assert.ok((await c.from('products').insert({ name: 'x', category: 'Desk', price: 1, image: 'x' })).error)
    assert.ok((await c.from('orders').insert({ request_id: randomUUID() })).error)
    assert.ok((await c.from('admins').insert({ user_id: users[1] })).error)
    assert.ok((await c.rpc('set_stock', { p_id: p.id, p_stock: 99, p_expected: 4 })).error)
    assert.ok((await c.rpc('set_order_status', { p_id: order.id, p_status: 'Cancelled' })).error)
    assert.ok((await c.rpc('set_order_payment', { p_id: order.id, p_payment: 'Paid' })).error)
    assert.ok((await c.storage.from('product-images').upload(`${randomUUID()}.jpg`, new Blob(['x']), { contentType: 'image/jpeg' })).error)
  }
  const now = must(await root.from('products').select('price, stock').eq('id', p.id).single())
  assert.deepEqual(now, { price: 500, stock: 4 })
  const same = await orderByToken(order.token)
  assert.deepEqual([same.status, same.payment], ['New', 'Unpaid'])
})

test('public sign-up is closed', async () => {
  assert.ok((await connect(PUBLISHABLE_KEY).auth.signUp({ email: `${randomUUID()}@test.local`, password: randomUUID() })).error)
})

test('the database sets prices, shipping and stock', async () => {
  const p = await product({ price: 700 })
  assert.match((await place([{ ...line(p), price: 1 }], 1)).error.message, /price has changed/)
  assert.equal(await stock(p), 5)
  const small = await orderByToken(must(await place([{ ...line(p), price: 1 }], 799)))
  assert.deepEqual([small.subtotal, small.shipping, small.total, small.items[0].price], [700, 99, 799, 700])
  const big = await orderByToken(must(await place([line(p, 3)], 2100)))
  assert.deepEqual([big.shipping, big.total], [0, 2100])
  assert.equal(await stock(p), 1)
  const edge = await product({ price: 1999 })
  must(await place([line(edge)], 1999))
})

test('only one of many simultaneous buyers gets the last item', async () => {
  const p = await product({ stock: 1 })
  const results = await Promise.all(Array.from({ length: 10 }, () => place([line(p)], 599)))
  assert.equal(results.filter(r => !r.error).length, 1)
  assert.ok(results.filter(r => r.error).every(r => /sold out/.test(r.error.message)))
  assert.equal(await stock(p), 0)
})

test('carts sharing products in opposite order do not block each other', async () => {
  const a = await product({ stock: 50 }), b = await product({ stock: 50 })
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => place(i % 2 ? [line(a), line(b)] : [line(b), line(a)], 1099)))
  assert.deepEqual(results.map(r => r.error).filter(Boolean), [])
  assert.deepEqual([await stock(a), await stock(b)], [38, 38])
})

test('sending the same request again does not create a second order', async () => {
  const p = await product(), who = customer(), id = randomUUID()
  const results = await Promise.all([1, 2, 3].map(() => place([line(p)], 599, { who, id })))
  assert.equal(new Set(results.map(must)).size, 1)
  assert.equal(await stock(p), 4)
})

test('bad details, items and quantities are refused', async () => {
  const p = await product({ stock: 50 }), tee = await product({ sizes: ['S', 'M'], colors: ['Black'] }), draft = await product({ status: 'Draft' })
  for (const bad of [{ name: ' ' }, { phone: '12345' }, { email: 'nope' }, { address: '' }, { city: ' ' }, { state: '' }, { pin: '012345' }]) {
    const { error } = await place([line(p)], 599, { who: customer(bad) })
    assert.equal(error?.code, 'P0001', JSON.stringify(bad))
  }
  for (const items of [[], [line(p, 0)], [line(p, -1)], [line(p, 11)], [line(p, 6), line(p, 6)], [line(draft)], [line({ id: randomUUID() })], [line(tee)], [line(tee, 1, { size: 'XL', color: 'Black' })], [line(p, 1, { size: 'S' })]]) {
    assert.equal((await place(items, 599)).error?.code, 'P0001', JSON.stringify(items))
  }
  must(await place([line(tee, 1, { size: 'M', color: 'Black' })], 599))
  assert.equal(await stock(p), 50)
})

test('a phone number is limited to 3 orders a day', async () => {
  const p = await product({ stock: 10 }), who = customer()
  const results = await Promise.all(Array.from({ length: 5 }, () => place([line(p)], 599, { who })))
  assert.equal(results.filter(r => !r.error).length, 3)
  assert.equal(await stock(p), 7)
})

test('cancelling returns stock once and reopening needs stock', async () => {
  const p = await product({ stock: 2 }), order = await orderByToken(must(await place([line(p, 2)], 1099)))
  const set = p_status => admin.rpc('set_order_status', { p_id: order.id, p_status })
  must(await set('Cancelled')); must(await set('Cancelled'))
  assert.equal(await stock(p), 2)
  must(await place([line(p)], 599))
  assert.match((await set('New')).error.message, /Not enough stock/)
  assert.equal(await stock(p), 1)
  must(await admin.rpc('set_stock', { p_id: p.id, p_stock: 2, p_expected: 1 }))
  must(await set('Confirmed'))
  assert.equal(await stock(p), 0)
})

test('editing never overwrites stock that orders have changed', async () => {
  const p = await product()
  must(await place([line(p)], 599))
  assert.match((await admin.rpc('set_stock', { p_id: p.id, p_stock: 20, p_expected: 5 })).error.message, /Stock changed/)
  assert.ok((await admin.from('products').update({ stock: 20 }).eq('id', p.id)).error)
  must(await admin.from('products').update({ price: 600 }).eq('id', p.id))
  assert.equal(await stock(p), 4)
})

test('an order link shows that order only, without phone or email', async () => {
  const p = await product(), who = customer({ email: 'buyer@example.com' }), token = must(await place([line(p)], 599, { who }))
  const seen = must(await visitor.rpc('get_order', { p_token: token }))
  assert.equal(seen.total, 599)
  assert.ok(!JSON.stringify(seen).includes(who.phone) && !JSON.stringify(seen).includes(who.email))
  assert.equal(must(await visitor.rpc('get_order', { p_token: randomUUID() })), null)
})

test('deleting a product keeps past orders', async () => {
  const p = await product(), token = must(await place([line(p)], 599))
  must(await admin.from('products').delete().eq('id', p.id))
  const order = await orderByToken(token)
  assert.deepEqual([order.items[0].name, order.items[0].product_id], ['Test item', null])
  must(await admin.rpc('set_order_status', { p_id: order.id, p_status: 'Cancelled' }))
})

test('only admins change settings, and orders wait until they are complete', async () => {
  const p = await product(), { name, court_city } = must(await visitor.from('settings').select('*').single())
  for (const c of [visitor, stranger]) await c.from('settings').update({ name: 'Hacked' }).eq('id', true)
  assert.equal(must(await visitor.from('settings').select('name').single()).name, name)
  try {
    assert.equal(must(await admin.from('settings').update({ court_city: ' ' }).eq('id', true).select('ready').single()).ready, false)
    assert.match((await place([line(p)], 599)).error.message, /not taking orders yet/)
    assert.equal(await stock(p), 5)
  } finally {
    must(await root.from('settings').update({ court_city }).eq('id', true))
  }
  must(await place([line(p)], 599))
})
