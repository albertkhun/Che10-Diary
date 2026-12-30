// Shared by the test files. Talks to the local database only.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const env = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
export const { API_URL, PUBLISHABLE_KEY, SECRET_KEY } = env
assert.match(API_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, 'These tests only run against the local database')

export const connect = key => createClient(API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
export const root = connect(SECRET_KEY), visitor = connect(PUBLISHABLE_KEY), admin = connect(PUBLISHABLE_KEY), stranger = connect(PUBLISHABLE_KEY)
export const users = [], products = [], phones = []
export const customer = extra => { const phone = '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0'); phones.push(phone); return { name: 'Test Buyer', phone, email: '', address: '12 Lake View Road', city: 'Pune', state: 'Maharashtra', pin: '411001', ...extra } }

export const must = ({ data, error }) => { if (error) throw new Error(error.message); return data }
export async function signUp(client, isAdmin) {
  const email = `${randomUUID()}@test.local`, password = randomUUID()
  const { user } = must(await root.auth.admin.createUser({ email, password, email_confirm: true }))
  users.push(user.id)
  if (isAdmin) must(await root.from('admins').insert({ user_id: user.id }))
  must(await client.auth.signInWithPassword({ email, password }))
}
export async function product(extra) {
  const p = must(await root.from('products').insert({ name: 'Test item', category: 'Desk', price: 500, stock: 5, image: 'x', status: 'Published', ...extra }).select().single())
  products.push(p.id)
  return p
}
export const stock = async p => must(await root.from('products').select('stock').eq('id', p.id).single()).stock
export const line = (p, qty = 1, extra) => ({ id: p.id, qty, size: '', color: '', ...extra })
export const place = (items, total, { who = customer(), id = randomUUID(), client = visitor } = {}) => client.rpc('place_order', { p_request_id: id, p_customer: who, p_items: items, p_expected_total: total })
export const orderByToken = async token => must(await root.from('orders').select('*, items:order_items(*)').eq('token', token).single())
export async function cleanUp() {
  must(await root.from('orders').delete().in('phone', phones))
  must(await root.from('products').delete().in('id', products))
  await Promise.all(users.map(id => root.auth.admin.deleteUser(id)))
}
