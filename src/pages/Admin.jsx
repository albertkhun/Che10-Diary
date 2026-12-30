import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Menu, X, LayoutDashboard, Package, Boxes, ReceiptText, LogOut, Store } from 'lucide-react'
import { useStore, money } from '../context/StoreContext'
import { CATEGORIES } from '../data/seed'
import { Img, Stock, stockLabel, Field, Empty } from '../components/ui'

const STATUS = ['New', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled'], PAY = ['Paid', 'Unpaid', 'Refunded']
const Select = ({ options, all, ...p }) => <select className="field w-auto" {...p}>{all && <option value="">{all}</option>}{options.map(o => <option key={o}>{o}</option>)}</select>
const Search = ({ value, set, label }) => <input type="search" className="field max-w-xs" aria-label={label} placeholder={label} value={value} onChange={e => set(e.target.value)} />
function Table({ head, children }) { return <div className="overflow-x-auto border border-neutral-200 bg-white"><table className="w-full min-w-[640px] text-left text-sm [&_td]:p-3 [&_th]:p-3 [&_th]:font-medium [&_tr]:border-b [&_tr]:border-neutral-100"><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div> }

export function AdminLayout() {
  const [auth, setAuth] = useState(() => sessionStorage.getItem('che10-admin') === '1')
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  if (!auth) return <div className="grid min-h-screen place-items-center p-5"><form className="box w-full max-w-sm space-y-4 p-8" onSubmit={e => { e.preventDefault(); sessionStorage.setItem('che10-admin', '1'); setAuth(true) }}>
    <h1 className="text-2xl font-medium">Che10 Studio admin</h1><p className="text-sm text-neutral-500">Demo sign-in. Any email and a 4+ character password will work.</p>
    <Field label="Email"><input className="field" type="email" required defaultValue="owner@che10.studio" /></Field><Field label="Password"><input className="field" type="password" required minLength={4} /></Field>
    <button className="btn w-full">Sign in</button><Link to="/" className="block text-center text-sm underline">Back to store</Link></form></div>
  const links = [['/admin', 'Dashboard', LayoutDashboard], ['/admin/products', 'Products', Package], ['/admin/inventory', 'Inventory', Boxes], ['/admin/orders', 'Orders', ReceiptText]]
  return <div className="min-h-screen md:pl-60">
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-white px-4 md:hidden"><button aria-label="Open admin menu" onClick={() => setOpen(true)}><Menu /></button><b>Che10 Admin</b></header>
    {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col gap-1 border-r border-neutral-200 bg-white p-4 transition-all duration-300 md:visible md:translate-x-0 ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}>
      <div className="mb-6 flex justify-between px-3 text-lg font-bold">Che10 Studio<button className="md:hidden" aria-label="Close admin menu" onClick={() => setOpen(false)}><X /></button></div>
      {links.map(([to, n, I]) => <NavLink key={to} to={to} end={to === '/admin'} onClick={() => setOpen(false)} className={({ isActive }) => `flex gap-3 rounded-sm p-3 text-sm ${isActive ? 'bg-neutral-900 text-white' : 'hover:bg-neutral-100'}`}><I size={18} />{n}</NavLink>)}
      <Link to="/" className="mt-auto flex gap-3 p-3 text-sm"><Store size={18} />View store</Link>
      <button className="flex gap-3 p-3 text-sm" onClick={() => { sessionStorage.removeItem('che10-admin'); setAuth(false) }}><LogOut size={18} />Sign out</button>
    </aside>
    <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8"><Outlet /></main></div>
}

export function Dashboard() {
  const { products, orders } = useStore()
  const low = products.filter(p => p.stock <= 5)
  const stats = [['Total products', products.length], ['Total orders', orders.length], ['Total sales (paid)', money(orders.filter(o => o.payment === 'Paid' && o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0))], ['Pending orders', orders.filter(o => ['New', 'Confirmed'].includes(o.status)).length], ['Low or out of stock', low.length]]
  const days = [...Array(7)].map((_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return { label: d.toLocaleDateString('en-IN', { weekday: 'short' }), v: orders.filter(o => o.status !== 'Cancelled' && new Date(o.date).toDateString() === d.toDateString()).reduce((s, o) => s + o.total, 0) } })
  const max = Math.max(...days.map(d => d.v), 1)
  return <><h1 className="h1">Dashboard</h1>
    <div className="flex flex-wrap gap-3"><Link className="btn" to="/admin/products/new">Add New Product</Link><Link className="btn-alt" to="/admin/orders">Manage orders</Link><Link className="btn-alt" to="/admin/inventory">Update stock</Link></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{stats.map(([l, v]) => <div key={l} className="box"><p className="text-xs text-neutral-500">{l}</p><p className="mt-2 text-2xl font-medium">{v}</p></div>)}</div>
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]"><section className="box"><h2 className="mb-4 font-medium">Order value, last 7 days</h2><div className="flex h-44 items-end gap-2">{days.map((d, i) => <div key={i} title={money(d.v)} className="flex h-full flex-1 flex-col justify-end text-center text-xs"><div className="bg-neutral-800" style={{ height: `${d.v / max * 85}%` }} /><span className="mt-2">{d.label}</span></div>)}</div></section>
      <section className="box"><h2 className="mb-3 font-medium">Low stock</h2>{low.length ? low.map(p => <p key={p.id} className="flex justify-between py-1 text-sm"><span>{p.name}</span><span>{p.stock}</span></p>) : <p className="text-sm">All products are well stocked.</p>}</section></div>
    <h2 className="font-medium">Recent orders</h2><Table head={['Order', 'Customer', 'Total', 'Status']}>{orders.slice(0, 5).map(o => <tr key={o.id}><td>{o.id}</td><td>{o.customer.name}</td><td>{money(o.total)}</td><td>{o.status}</td></tr>)}</Table></>
}

export function Products() {
  const { products, deleteProduct } = useStore()
  const [q, setQ] = useState(''), [cat, setCat] = useState('')
  const list = products.filter(p => p.name.toLowerCase().includes(q.toLowerCase()) && (!cat || p.category === cat))
  return <><div className="flex justify-between gap-3"><h1 className="h1">Products</h1><Link className="btn" to="/admin/products/new">Add New Product</Link></div>
    <div className="flex flex-wrap gap-3"><Search value={q} set={setQ} label="Search products" /><Select aria-label="Category" all="All categories" options={CATEGORIES} value={cat} onChange={e => setCat(e.target.value)} /></div>
    <Table head={['Product', 'Category', 'Price', 'Stock', 'Status', 'Actions']}>{list.map(p => <tr key={p.id}><td><div className="flex items-center gap-3"><Img src={p.image} alt="" className="size-11" />{p.name}</div></td><td>{p.category}</td><td>{money(p.price)}</td><td>{p.stock}</td><td>{p.status}</td><td className="space-x-3 whitespace-nowrap"><Link className="underline" to={`/admin/products/new?edit=${p.id}`}>Edit</Link><button className="text-red-700 underline" onClick={() => window.confirm(`Delete ${p.name}?`) && deleteProduct(p.id)}>Delete</button></td></tr>)}</Table>
    {!list.length && <Empty title="No products match your search." />}</>
}

export function ProductForm() {
  const { search } = useLocation()
  const id = new URLSearchParams(search).get('edit')
  const found = useStore().products.find(p => p.id === id)
  return <FormBody key={id || 'new'} found={found} />
}
function FormBody({ found }) {
  const { saveProduct, setToast } = useStore(), go = useNavigate()
  const [image, setImage] = useState(found?.image || '')
  const upload = e => { const file = e.target.files[0]; if (!file) return; const img = new Image(), url = URL.createObjectURL(file)
    img.onload = () => { const s = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); setImage(c.toDataURL('image/jpeg', 0.8)); URL.revokeObjectURL(url) }
    img.onerror = () => setToast('That file is not a readable image'); img.src = url }
  const submit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (!image) return setToast('Add a product image')
    const list = s => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))]
    if (f.original && +f.original <= +f.price) return setToast('Original price must be higher than selling price')
    saveProduct({ id: found?.id || String(Date.now()), created: found?.created ?? Date.now(), name: f.name.trim(), description: f.description.trim(), category: f.category, price: +f.price, original: f.original ? +f.original : null, stock: +f.stock, sizes: list(f.sizes), colors: list(f.colors), status: f.status, image }); go('/admin/products') }
  const input = (name, label, props) => <Field label={label}><input className="field" name={name} {...props} /></Field>
  return <form onSubmit={submit} className="box max-w-3xl space-y-4"><h1 className="h1">{found ? 'Edit product' : 'Add product'}</h1>
    {input('name', 'Product name', { required: true, pattern: '.*\\S.*', defaultValue: found?.name })}
    <Field label="Description"><textarea className="field" name="description" rows="4" required defaultValue={found?.description} /></Field>
    <Field label="Product image"><input type="file" accept="image/*" onChange={upload} className="field" /></Field>{image && <Img src={image} alt="Preview" className="size-32" />}
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Category"><Select name="category" options={CATEGORIES} defaultValue={found?.category} /></Field><Field label="Status"><Select name="status" options={['Published', 'Draft']} defaultValue={found?.status} /></Field>
      {input('price', 'Selling price (₹)', { type: 'number', min: 1, required: true, defaultValue: found?.price })}{input('original', 'Original price (optional)', { type: 'number', min: 1, defaultValue: found?.original || '' })}
      {input('stock', 'Stock quantity', { type: 'number', min: 0, step: 1, required: true, defaultValue: found?.stock })}{input('sizes', 'Sizes (comma separated)', { defaultValue: found?.sizes.join(', ') })}{input('colors', 'Colours (comma separated)', { defaultValue: found?.colors.join(', ') })}</div>
    <div className="flex gap-3"><button className="btn">Save product</button><Link className="btn-alt" to="/admin/products">Cancel</Link></div></form>
}

export function Inventory() {
  const { products, setStock } = useStore()
  const [q, setQ] = useState('')
  return <><h1 className="h1">Inventory</h1><Search value={q} set={setQ} label="Search inventory" />
    <Table head={['Product', 'Current', 'Status', 'New quantity']}>{products.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.stock}</td><td title={stockLabel(p.stock)}><Stock n={p.stock} /></td>
      <td><form key={p.stock} className="flex gap-2" onSubmit={e => { e.preventDefault(); setStock(p.id, +e.target.stock.value) }}><input name="stock" type="number" min="0" step="1" required defaultValue={p.stock} aria-label={`Stock for ${p.name}`} className="field w-24" /><button className="btn-alt px-4 py-2">Update</button></form></td></tr>)}</Table></>
}

export function Orders() {
  const { orders, updateOrder } = useStore()
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [pay, setPay] = useState(''), [sel, setSel] = useState(null)
  const list = orders.filter(o => `${o.id} ${o.customer.name} ${o.customer.phone}`.toLowerCase().includes(q.toLowerCase()) && (!status || o.status === status) && (!pay || o.payment === pay))
  const o = orders.find(x => x.id === sel), c = o?.customer
  return <><h1 className="h1">Orders</h1><div className="flex flex-wrap gap-3"><Search value={q} set={setQ} label="Search ID, name or phone" /><Select aria-label="Order status" all="All order statuses" options={STATUS} value={status} onChange={e => setStatus(e.target.value)} /><Select aria-label="Payment status" all="All payment statuses" options={PAY} value={pay} onChange={e => setPay(e.target.value)} /></div>
    <Table head={['Order ID', 'Customer', 'Date', 'Products', 'Total', 'Method', 'Payment', 'Status', '']}>{list.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.customer.name}</td><td>{new Date(x.date).toLocaleDateString('en-IN')}</td><td>{x.items.map(i => `${i.name} × ${i.qty}`).join(', ')}</td><td>{money(x.total)}</td><td>{x.method}</td><td>{x.payment}</td><td>{x.status}</td><td><button className="underline" onClick={() => setSel(x.id)}>View</button></td></tr>)}</Table>
    {!list.length && <Empty title="No orders match these filters." />}
    {o && <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4" onClick={() => setSel(null)}><div role="dialog" aria-modal="true" aria-label={`Order ${o.id}`} className="box max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto text-sm" onClick={e => e.stopPropagation()}>
      <div className="flex justify-between"><h2 className="text-xl font-medium">Order {o.id}</h2><button autoFocus aria-label="Close" onClick={() => setSel(null)}><X /></button></div>
      <p><b>{c.name}</b><br />{c.phone} {c.email}<br />{c.address}, {c.city}, {c.state} {c.pin}</p>
      {o.items.map((i, n) => <p key={n}>{i.name} {i.size} {i.color} × {i.qty}: {money(i.price * i.qty)}</p>)}<p>Shipping {money(o.shipping)}. Total {money(o.total)}. {o.method}.</p>
      <Field label="Order status"><Select options={STATUS} value={o.status} onChange={e => updateOrder(o, { status: e.target.value })} /></Field>
      <Field label="Payment status"><Select options={PAY} value={o.payment} onChange={e => updateOrder(o, { payment: e.target.value })} /></Field></div></div>}</>
}
