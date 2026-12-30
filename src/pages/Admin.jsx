import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { Menu, X, LayoutDashboard, Package, Boxes, ReceiptText, LogOut, Store, Settings as Gear, Eye, EyeOff } from 'lucide-react'
import { useStore, money } from '../context/StoreContext'
import { CATEGORIES } from '../config'
import { supabase, errorText } from '../lib/supabase'
import { call } from '../lib/pay'
import { LogoTile } from '../components/Logo'
import { Img, Stock, stockLabel, Field, Empty, Loading, Ready, useEscape } from '../components/ui'

const STATUS = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'], PAY = ['Paid', 'Unpaid', 'Refunded']
const WAITING = 'Awaiting payment', ONLINE_PAY = ['Pending', 'Expired', 'Needs refund']
// The choices the database will accept for this order.
const statusChoices = o => o.status === WAITING ? [WAITING, 'Cancelled'] : STATUS
const payChoices = o => o.method !== 'Online' ? PAY : ['Paid', 'Needs refund'].includes(o.payment) ? [o.payment, 'Refunded'] : [o.payment]
const Select = ({ options, all, ...p }) => <select className="field w-auto" {...p}>{all && <option value="">{all}</option>}{options.map(o => <option key={o}>{o}</option>)}</select>
const Search = ({ value, set, label }) => <input type="search" className="field max-w-xs" aria-label={label} placeholder={label} value={value} onChange={e => set(e.target.value)} />
function Table({ head, children }) { return <div className="overflow-x-auto border border-neutral-300 bg-white"><table className="w-full min-w-[640px] text-left text-sm [&_td]:p-3 [&_th]:p-3 [&_th]:font-bold [&_tr]:border-b [&_tr]:border-neutral-200"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div> }

const PAGE = 500
async function fetchOrders() {
  const all = []
  for (;;) {
    const { data, error } = await supabase.from('orders').select('*, items:order_items(*)').order('id', { ascending: false }).range(all.length, all.length + PAGE - 1)
    if (error) throw error
    all.push(...data)
    if (data.length < PAGE) return all
  }
}

// access is undefined while checking, then null (signed out), 'admin', 'denied' or 'error'.
function useAdmin() {
  const [user, setUser] = useState(), [access, setAccess] = useState()
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  const check = useCallback(async () => {
    if (user === undefined) return
    if (!user) return setAccess(null)
    setAccess(undefined)
    const { data, error } = await supabase.rpc('is_admin')
    setAccess(error ? 'error' : data ? 'admin' : 'denied')
  }, [user])
  useEffect(() => { check() }, [check])
  return [access, check]
}
const signOut = () => supabase.auth.signOut({ scope: 'local' })

function SignIn() {
  const { settings } = useStore()
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [show, setShow] = useState(false)
  const submit = async e => {
    e.preventDefault(); setBusy(true); setError('')
    const { error } = await supabase.auth.signInWithPassword(Object.fromEntries(new FormData(e.target)))
    if (!error) return
    setError(error.code === 'invalid_credentials' ? 'Wrong email or password.' : error.status === 429 ? 'Too many attempts. Wait a few minutes and try again.' : 'Could not sign in. Check your connection and try again.')
    setBusy(false)
  }
  return <div className="grid min-h-screen place-items-center p-5"><form className="box w-full max-w-sm space-y-4 p-8" onSubmit={submit}>
    <LogoTile className="size-20" /><h1 className="text-2xl font-extrabold">{settings.name} admin</h1>
    <Field label="Email"><input className="field" name="email" type="email" required autoComplete="username" /></Field>
    <div><label htmlFor="password" className="mb-1.5 block text-sm">Password</label><div className="relative"><input id="password" className="field pr-12" name="password" type={show ? 'text' : 'password'} required autoComplete="current-password" autoCapitalize="none" spellCheck="false" />
      <button type="button" className="icon-btn absolute right-0 top-1/2 -translate-y-1/2" aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</button></div></div>
    {error && <p role="alert" className="notice">{error}</p>}
    <button className="btn w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><Link to="/" className="block text-center text-sm underline">Back to store</Link></form></div>
}

export function AdminLayout() {
  const [access, recheck] = useAdmin()
  const { reload } = useStore()
  // Admins also see drafts, so load products again whenever access changes.
  useEffect(() => { if (access !== undefined) reload() }, [access, reload])
  if (access === undefined) return <Loading />
  if (access === null) return <SignIn />
  if (access === 'error') return <Empty title="Could not check your access. Check your connection." action="Try again" onClick={recheck} />
  if (access === 'denied') return <Empty title="This account doesn’t have admin access." action="Sign out" onClick={signOut} />
  return <AdminShell />
}

function AdminShell() {
  const { settings, state } = useStore()
  const [open, setOpen] = useState(false)
  const [orders, setOrders] = useState(null), [stale, setStale] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  useEscape(open, useCallback(() => setOpen(false), []))
  const reloadOrders = useCallback(() => fetchOrders().then(o => { setOrders(o); setStale(false) }, () => setStale(true)), [])
  useEffect(() => {
    reloadOrders()
    // There are no order emails, so keep orders fresh while the admin is open.
    const refresh = () => document.visibilityState === 'visible' && reloadOrders()
    const t = setInterval(refresh, 30000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refresh) }
  }, [reloadOrders])
  const fresh = orders?.filter(o => o.status === 'New').length || 0
  useEffect(() => { document.title = `${fresh ? `(${fresh}) ` : ''}${settings.name} admin` }, [fresh, settings.name])

  const links = [['/admin', 'Dashboard', LayoutDashboard], ['/admin/products', 'Products', Package], ['/admin/inventory', 'Inventory', Boxes], ['/admin/orders', 'Orders', ReceiptText], ['/admin/settings', 'Settings', Gear]]
  return <div className="min-h-screen md:pl-60">
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-white px-4 md:hidden"><button aria-label="Open admin menu" onClick={() => setOpen(true)}><Menu /></button><LogoTile className="size-8" /><b>{settings.name} admin</b></header>
    {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col gap-1 border-r border-neutral-300 bg-white p-4 transition-all duration-300 md:visible md:translate-x-0 ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}>
      <div className="mb-6 flex items-center gap-3 px-3 text-lg font-extrabold"><LogoTile className="size-10" />{settings.name}<button className="icon-btn -mr-3 ml-auto md:hidden" aria-label="Close admin menu" onClick={() => setOpen(false)}><X /></button></div>
      {links.map(([to, n, I]) => <NavLink key={to} to={to} end={to === '/admin'} onClick={() => setOpen(false)} className={({ isActive }) => `flex gap-3 p-3 text-sm ${isActive ? 'bg-black font-bold text-white' : 'hover:bg-neutral-100'}`}><I size={18} />{n}{n === 'Orders' && fresh > 0 && <span className="tag ml-auto">{fresh} new</span>}</NavLink>)}
      <Link to="/" className="mt-auto flex gap-3 p-3 text-sm"><Store size={18} />View store</Link>
      <button className="flex gap-3 p-3 text-sm" onClick={signOut}><LogOut size={18} />Sign out</button>
    </aside>
    <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      {stale && <p role="alert" className="notice flex items-center justify-between gap-3">Orders could not be refreshed. The list may be out of date.<button className="btn-alt px-4 py-2" onClick={reloadOrders}>Try again</button></p>}
      {state === 'ready' && !settings.ready && <p className="notice">Your shop isn’t taking orders yet. <Link className="underline" to="/admin/settings">Fill in every detail in Settings</Link> to open it.</p>}
      <Ready>{orders ? <Outlet context={{ orders, reloadOrders }} /> : !stale && <Loading />}</Ready>
    </main></div>
}

export function Dashboard() {
  const { products } = useStore(), { orders } = useOutletContext()
  const low = products.filter(p => p.stock <= 5)
  const stats = [['Total products', products.length], ['Total orders', orders.length], ['Total sales (paid)', money(orders.filter(o => o.payment === 'Paid' && o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0))], ['Pending orders', orders.filter(o => ['New', 'Confirmed'].includes(o.status)).length], ['Low or out of stock', low.length]]
  const days = [...Array(7)].map((_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return { label: d.toLocaleDateString('en-IN', { weekday: 'short' }), v: orders.filter(o => !['Cancelled', WAITING].includes(o.status) && new Date(o.created_at).toDateString() === d.toDateString()).reduce((s, o) => s + o.total, 0) } })
  const max = Math.max(...days.map(d => d.v), 1)
  const refunds = orders.filter(o => o.payment === 'Needs refund')
  return <><h1 className="h1">Dashboard</h1>
    {refunds.length > 0 && <p role="alert" className="notice"><span className="tag mr-2">Refund needed</span> {refunds.map(o => o.number).join(', ')}. Send the refund in your Razorpay dashboard, then mark the order Refunded in <Link className="underline" to="/admin/orders">Orders</Link>.</p>}
    <div className="flex flex-wrap gap-3"><Link className="btn" to="/admin/products/new">Add New Product</Link><Link className="btn-alt" to="/admin/orders">Manage orders</Link><Link className="btn-alt" to="/admin/inventory">Update stock</Link></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{stats.map(([l, v]) => <div key={l} className="box"><p className="text-xs text-neutral-600">{l}</p><p className="mt-2 text-2xl font-bold">{v}</p></div>)}</div>
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><section className="box"><h2 className="mb-4 font-bold">Order value, last 7 days</h2><div className="flex h-44 items-end gap-2">{days.map((d, i) => <div key={i} title={money(d.v)} className="flex h-full flex-1 flex-col justify-end text-center text-xs"><div className="bg-black" style={{ height: `${d.v / max * 85}%` }} /><span className="mt-2">{d.label}</span></div>)}</div></section>
      <section className="box"><h2 className="mb-3 font-bold">Low stock</h2>{low.length ? low.map(p => <p key={p.id} className="flex justify-between py-1 text-sm"><span>{p.name}</span><span>{p.stock}</span></p>) : <p className="text-sm">All products are well stocked.</p>}</section></div>
    <h2 className="font-bold">Recent orders</h2><Table head={['Order', 'Customer', 'Total', 'Status']}>{orders.slice(0, 5).map(o => <tr key={o.id}><td>{o.number}</td><td>{o.name}</td><td>{money(o.total)}</td><td>{o.status}</td></tr>)}</Table></>
}

// Images live in Supabase Storage. Removing an old one is only tidy-up, so a failure is ignored.
const BUCKET = 'product-images'
const removeImage = async url => { const path = url?.split(`/${BUCKET}/`)[1]; if (path) await supabase.storage.from(BUCKET).remove([path]) }

export function Products() {
  const { products, reload, setToast } = useStore()
  const [q, setQ] = useState(''), [cat, setCat] = useState('')
  const list = products.filter(p => p.name.toLowerCase().includes(q.toLowerCase()) && (!cat || p.category === cat))
  const deleteProduct = async p => {
    if (!window.confirm(`Delete ${p.name}? Past orders keep their details.`)) return
    const { error } = await supabase.from('products').delete().eq('id', p.id)
    if (error) return setToast(errorText(error))
    removeImage(p.image); setToast('Product deleted'); reload()
  }
  return <><div className="flex justify-between gap-3"><h1 className="h1">Products</h1><Link className="btn" to="/admin/products/new">Add New Product</Link></div>
    <div className="flex flex-wrap gap-3"><Search value={q} set={setQ} label="Search products" /><Select aria-label="Category" all="All categories" options={CATEGORIES} value={cat} onChange={e => setCat(e.target.value)} /></div>
    <Table head={['Product', 'Category', 'Price', 'Stock', 'Status', 'Actions']}>{list.map(p => <tr key={p.id}><td><div className="flex items-center gap-3"><Img src={p.image} alt="" className="size-11" />{p.name}</div></td><td>{p.category}</td><td>{money(p.price)}</td><td>{p.stock}</td><td>{p.status}</td><td className="space-x-3 whitespace-nowrap"><Link className="underline" to={`/admin/products/new?edit=${p.id}`}>Edit</Link><button className="underline" onClick={() => deleteProduct(p)}>Delete</button></td></tr>)}</Table>
    {!list.length && <Empty title={products.length ? 'No products match your search.' : 'No products yet. Add your first one.'} />}</>
}

export function ProductForm() {
  const { search } = useLocation()
  const id = new URLSearchParams(search).get('edit')
  const found = useStore().products.find(p => p.id === id)
  if (id && !found) return <Empty title="This product no longer exists." to="/admin/products" action="Back to products" />
  return <FormBody key={id || 'new'} found={found} />
}
function FormBody({ found }) {
  const { reload, setToast } = useStore(), go = useNavigate()
  const [image, setImage] = useState(found?.image || ''), [blob, setBlob] = useState(null), [busy, setBusy] = useState(false)
  // Shrinks the photo in the browser. It is uploaded only when the product is saved.
  const upload = e => {
    const file = e.target.files[0]; if (!file) return
    const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => {
      const s = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas')
      c.width = img.width * s; c.height = img.height * s
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      c.toBlob(b => { if (!b) return setToast('That image could not be prepared'); setBlob(b); setImage(URL.createObjectURL(b)) }, 'image/jpeg', 0.85)
    }
    img.onerror = () => { URL.revokeObjectURL(url); setToast('That file is not a readable image') }
    img.src = url
  }
  const submit = async e => {
    e.preventDefault()
    if (busy) return
    const f = Object.fromEntries(new FormData(e.target))
    if (!image) return setToast('Add a product image')
    if (f.original && +f.original <= +f.price) return setToast('Original price must be higher than selling price')
    const list = s => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))]
    const row = { name: f.name.trim(), description: f.description.trim(), category: f.category, price: +f.price, original: f.original ? +f.original : null, sizes: list(f.sizes), colors: list(f.colors), status: f.status, image: found?.image }
    if (!found) row.stock = +f.stock // Existing stock only changes in Inventory.
    const fail = msg => { setToast(msg); setBusy(false) }
    setBusy(true)
    if (blob) {
      const path = `${crypto.randomUUID()}.jpg`
      const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
      if (error) return fail('The image could not be uploaded. Nothing was saved.')
      row.image = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
    }
    const { data, error } = await (found ? supabase.from('products').update(row).eq('id', found.id) : supabase.from('products').insert(row)).select('id')
    if (error || !data.length) { if (blob) removeImage(row.image); return fail(error ? errorText(error) : 'This product no longer exists.') }
    if (blob && found) removeImage(found.image)
    await reload(); setToast('Product saved'); go('/admin/products')
  }
  const input = (name, label, props) => <Field label={label}><input className="field" name={name} {...props} /></Field>
  return <form onSubmit={submit} className="box max-w-3xl space-y-4"><h1 className="h1">{found ? 'Edit product' : 'Add product'}</h1>
    {input('name', 'Product name', { required: true, maxLength: 120, pattern: '.*\\S.*', defaultValue: found?.name })}
    <Field label="Description"><textarea className="field" name="description" rows="4" required defaultValue={found?.description} /></Field>
    <Field label="Product image"><input type="file" accept="image/*" onChange={upload} className="field" /></Field>{image && <Img src={image} alt="Preview" className="size-32" />}
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Category"><Select name="category" options={CATEGORIES} defaultValue={found?.category} /></Field><Field label="Status"><Select name="status" options={['Published', 'Draft']} defaultValue={found?.status} /></Field>
      {input('price', 'Selling price (₹)', { type: 'number', min: 1, step: 1, required: true, defaultValue: found?.price })}{input('original', 'Original price (optional)', { type: 'number', min: 1, step: 1, defaultValue: found?.original || '' })}
      {found ? <div className="text-sm"><span className="mb-1.5 block">Stock quantity</span><p className="py-2.5">{found.stock}. <Link className="underline" to="/admin/inventory">Change in Inventory</Link></p></div> : input('stock', 'Stock quantity', { type: 'number', min: 0, step: 1, required: true })}
      {input('sizes', 'Sizes (comma separated)', { defaultValue: found?.sizes.join(', ') })}{input('colors', 'Colours (comma separated)', { defaultValue: found?.colors.join(', ') })}</div>
    <div className="flex gap-3"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button><Link className="btn-alt" to="/admin/products">Cancel</Link></div></form>
}

export function Inventory() {
  const { products, reload, setToast } = useStore()
  const [q, setQ] = useState('')
  const setStock = async (p, stock) => {
    const { error } = await supabase.rpc('set_stock', { p_id: p.id, p_stock: stock, p_expected: p.stock })
    setToast(error ? errorText(error) : 'Stock updated'); reload()
  }
  return <><h1 className="h1">Inventory</h1><Search value={q} set={setQ} label="Search inventory" />
    <Table head={['Product', 'Current', 'Status', 'New quantity']}>{products.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.stock}</td><td title={stockLabel(p.stock)}><Stock n={p.stock} /></td>
      <td><form key={p.stock} className="flex gap-2" onSubmit={e => { e.preventDefault(); setStock(p, +e.target.stock.value) }}><input name="stock" type="number" min="0" step="1" required defaultValue={p.stock} aria-label={`Stock for ${p.name}`} className="field w-24" /><button className="btn-alt px-4 py-2">Update</button></form></td></tr>)}</Table></>
}

export function Orders() {
  const { reload, setToast } = useStore(), { orders, reloadOrders } = useOutletContext()
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [pay, setPay] = useState(''), [sel, setSel] = useState(null), [busy, setBusy] = useState(false)
  const list = orders.filter(o => `${o.number} ${o.name} ${o.phone}`.toLowerCase().includes(q.toLowerCase()) && (!status || o.status === status) && (!pay || o.payment === pay))
  const o = orders.find(x => x.id === sel)
  useEscape(!!o, useCallback(() => setSel(null), []))
  const update = async (fn, args) => {
    if (args.p_status === 'Cancelled' && !window.confirm(`Cancel order ${o.number}? Its items go back into stock.`)) return
    setBusy(true)
    const { error } = await supabase.rpc(fn, { p_id: o.id, ...args })
    await Promise.all([reloadOrders(), reload()])
    setToast(error ? errorText(error) : 'Order updated'); setBusy(false)
  }
  const recheck = async () => {
    setBusy(true)
    const { error } = await call('confirm-payment', { token: o.token })
    await Promise.all([reloadOrders(), reload()])
    setToast(error || 'Checked with Razorpay'); setBusy(false)
  }
  return <><h1 className="h1">Orders</h1><div className="flex flex-wrap gap-3"><Search value={q} set={setQ} label="Search ID, name or phone" /><Select aria-label="Order status" all="All order statuses" options={[WAITING, ...STATUS]} value={status} onChange={e => setStatus(e.target.value)} /><Select aria-label="Payment status" all="All payment statuses" options={[...PAY, ...ONLINE_PAY]} value={pay} onChange={e => setPay(e.target.value)} /></div>
    <Table head={['Order ID', 'Customer', 'Date', 'Products', 'Total', 'Method', 'Payment', 'Status', '']}>{list.map(x => <tr key={x.id}><td className="whitespace-nowrap">{x.number}</td><td>{x.name}</td><td className="whitespace-nowrap">{new Date(x.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{x.items.map(i => `${i.name} × ${i.qty}`).join(', ')}</td><td>{money(x.total)}</td><td>{x.method}</td><td>{x.payment}</td><td>{x.status}</td><td><button className="underline" onClick={() => setSel(x.id)}>View</button></td></tr>)}</Table>
    {!list.length && <Empty title={orders.length ? 'No orders match these filters.' : 'No orders yet.'} />}
    {o && <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4" onClick={() => setSel(null)}><div role="dialog" aria-modal="true" aria-label={`Order ${o.number}`} className="box max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto text-sm" onClick={e => e.stopPropagation()}>
      <div className="flex justify-between"><h2 className="text-xl font-bold">Order {o.number}</h2><button autoFocus aria-label="Close" onClick={() => setSel(null)}><X /></button></div>
      <p><b>{o.name}</b><br /><a className="underline" href={`tel:+91${o.phone}`}>{o.phone}</a> {o.email}<br />{o.address}, {o.city}, {o.state} {o.pin}</p>
      {o.items.map(i => <p key={i.id}>{i.name} {i.size} {i.color} × {i.qty}: {money(i.price * i.qty)}</p>)}<p>Shipping {money(o.shipping)}. Total {money(o.total)}. {o.method}.</p>
      <Field label="Order status"><Select options={statusChoices(o)} disabled={busy} value={o.status} onChange={e => update('set_order_status', { p_status: e.target.value })} /></Field>
      <Field label="Payment status"><Select options={payChoices(o)} disabled={busy} value={o.payment} onChange={e => update('set_order_payment', { p_payment: e.target.value })} /></Field>
      {o.razorpay_payment_id && <p>Razorpay payment: {o.razorpay_payment_id}</p>}
      {o.payment === 'Needs refund' && <p className="notice">Send the refund in your Razorpay dashboard first, then mark it Refunded here.</p>}
      {o.razorpay_order_id && ['Pending', 'Expired', 'Unpaid'].includes(o.payment) && <button className="btn-alt px-4 py-2" disabled={busy} onClick={recheck}>Check payment with Razorpay</button>}</div></div>}</>
}

const SETTINGS = [
  ['name', 'Business name', { maxLength: 100 }, 'Shown as your shop’s name across the website'],
  ['address', 'Full address', { maxLength: 500, wide: true }],
  ['phone', 'Support phone', { type: 'tel', maxLength: 30, pattern: '[0-9+ \\-]{10,30}', title: 'At least 10 digits' }],
  ['email', 'Support email', { type: 'email', maxLength: 200 }],
  ['hours', 'Support hours', { maxLength: 200 }, 'For example: Monday to Saturday, 10 am to 6 pm'],
  ['delivery_area', 'Delivery area', { maxLength: 300 }, 'Completes “We deliver to …”. For example: all PIN codes in India'],
  ['dispatch_time', 'Dispatch within', { maxLength: 100 }, 'For example: 2 working days'],
  ['delivery_time', 'Delivery takes', { maxLength: 100 }, 'For example: 4 to 7 working days'],
  ['return_days', 'Returns accepted within (days)', { type: 'number', min: 0, max: 365 }, 'Enter 0 if you don’t accept change-of-mind returns'],
  ['return_shipping', 'Change-of-mind return shipping paid by', { options: [['customer', 'Customer'], ['shop', 'Shop']] }],
  ['refund_days', 'Refund within (days)', { type: 'number', min: 1, max: 90 }],
  ['court_city', 'City for legal disputes', { maxLength: 100 }],
  ...[['youtube_url', 'YouTube link'], ['instagram_url', 'Instagram link'], ['facebook_url', 'Facebook link']].map(([k, label]) => [k, `${label} (optional)`, { link: true, inputMode: 'url', autoCapitalize: 'none', maxLength: 290, pattern: '\\s*\\S+\\.\\S+\\s*', title: 'A web address, such as https://www.youtube.com/@yourname' }, 'Shows an icon in the footer. Leave empty to hide it']),
]
// Accepts an address pasted with or without https://
const webLink = v => v && 'https://' + v.replace(/^(https?:)?\/\//i, '')

export function Settings() {
  const { settings, reload, setToast } = useStore()
  const [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault(); setBusy(true)
    const f = Object.fromEntries(new FormData(e.target))
    const row = Object.fromEntries(SETTINGS.map(([k, , p]) => [k, p.type === 'number' ? (f[k] === '' ? null : +f[k]) : p.link ? webLink(f[k].trim()) : f[k].trim()]))
    const { data, error } = await supabase.from('settings').update(row).eq('id', true).select('ready')
    if (!error && data.length) await reload()
    setToast(error ? errorText(error) : !data.length ? 'Settings could not be saved. Sign in again.' : data[0].ready ? 'Settings saved. Your shop can take orders.' : 'Settings saved. Fill in the rest to take orders.')
    setBusy(false)
  }
  return <form onSubmit={submit} className="box max-w-3xl space-y-4"><h1 className="h1">Settings</h1>
    <p className="text-sm text-neutral-600">Customers see these on your contact and policy pages. You can save part of it and finish later. If you clear a detail, the shop stops taking orders.</p>
    <div className="grid gap-4 sm:grid-cols-2">{SETTINGS.map(([k, label, { options, wide, link: _link, ...props }, hint]) => <Field key={k} label={label} className={wide ? 'sm:col-span-2' : ''}>
      {options ? <select name={k} className="field" defaultValue={settings[k]}><option value="">Choose…</option>{options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
        : wide ? <textarea name={k} rows="2" className="field" defaultValue={settings[k]} {...props} /> : <input name={k} className="field" defaultValue={settings[k] ?? ''} {...props} />}
      {hint && <span className="mt-1 block text-xs text-neutral-600">{hint}</span>}</Field>)}</div>
    <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></form>
}
