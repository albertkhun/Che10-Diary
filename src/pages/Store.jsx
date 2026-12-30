import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Menu, X, ShoppingBag, Minus, Plus, Trash2 } from 'lucide-react'
import { useStore, money, shippingFor } from '../context/StoreContext'
import { CATEGORIES, HERO } from '../data/seed'
import { Img, Stock, Empty, Field, ProductGrid } from '../components/ui'

const NAV = [['/', 'Home'], ['/shop', 'Shop'], ['/about', 'About']]
const Logo = () => <Link to="/" className="text-lg font-bold tracking-tight">Che10 Studio</Link>
export function StoreLayout() {
  const [open, setOpen] = useState(false)
  const { pathname, search } = useLocation()
  const count = useStore().lines.reduce((s, l) => s + l.qty, 0)
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [pathname, search])
  return <div className="flex min-h-screen flex-col overflow-x-clip">
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white"><div className="wrap flex h-16 items-center justify-between">
      <Logo />
      <nav className="hidden gap-9 text-sm md:flex">{NAV.map(([to, n]) => <NavLink key={to} to={to} end className={({ isActive }) => isActive ? 'underline underline-offset-8' : 'text-neutral-600'}>{n}</NavLink>)}</nav>
      <div className="flex items-center gap-1"><Link to="/cart" aria-label={`Cart, ${count} items`} className="flex gap-1 p-2"><ShoppingBag size={20} />{count}</Link>
        <button className="p-2 md:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Menu /></button></div>
    </div></header>
    <div className={`fixed inset-0 z-40 flex flex-col gap-6 bg-white p-6 text-2xl transition-all duration-300 md:hidden ${open ? 'visible translate-x-0' : 'invisible translate-x-full'}`}>
      <button className="self-end" aria-label="Close menu" onClick={() => setOpen(false)}><X /></button>
      {[...NAV, ['/cart', 'Cart'], ['/admin', 'Admin']].map(([to, n]) => <Link key={to} to={to} onClick={() => setOpen(false)}>{n}</Link>)}
    </div>
    <main className="flex-1"><Outlet /></main>
    <footer className="mt-24 border-t border-neutral-200"><div className="wrap flex flex-wrap justify-between gap-6 py-10 text-sm"><Logo />
      <nav className="flex flex-wrap gap-6">{[...NAV, ['/cart', 'Cart'], ['/admin', 'Store admin']].map(([to, n]) => <Link key={to} to={to}>{n}</Link>)}</nav>
      <p className="w-full text-neutral-500">Demo store. No real payments are taken.</p></div></footer>
  </div>
}

export function Home() {
  const { products, setToast } = useStore()
  const live = products.filter(p => p.status === 'Published')
  return <>
    <section className="wrap grid items-center gap-8 py-8 md:grid-cols-[2fr_3fr] md:py-14">
      <div><h1 className="text-4xl font-medium leading-tight tracking-tight lg:text-6xl">Made for the days you make things.</h1>
        <p className="my-6 max-w-md text-neutral-600">A small collection of clothing and desk essentials, designed by the studio and worn on set.</p>
        <Link to="/shop" className="btn">Explore Collection</Link></div>
      <Img src={HERO} alt="Clothing displayed in the studio store" className="aspect-[4/5] w-full md:aspect-[5/4]" />
    </section>
    <section className="wrap py-12"><h2 className="h1 mb-8">Featured products</h2><ProductGrid items={live.slice(0, 4)} /></section>
    <section className="wrap py-12"><h2 className="h1 mb-8">Shop by category</h2><div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {CATEGORIES.map(c => <Link key={c} to={`/shop?category=${c}`} className="group"><Img src={live.find(p => p.category === c)?.image} alt="" className="aspect-square w-full transition group-hover:opacity-80" /><p className="mt-3 font-medium">{c}</p></Link>)}
    </div></section>
    <section className="bg-neutral-900 py-20 text-white"><div className="wrap"><p className="max-w-3xl text-2xl leading-snug md:text-4xl">Che10 started as the things we wanted on our own desk. We make fewer products, and only ones we use on camera and off it.</p><Link to="/about" className="mt-8 inline-block underline">About the studio</Link></div></section>
    <section className="wrap pt-20 text-center"><h2 className="h1">Hear about the next drop</h2>
      <form className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row" onSubmit={e => { e.preventDefault(); e.target.reset(); setToast('Thanks. This is a demo, so no email is sent.') }}>
        <input className="field" type="email" required aria-label="Email address" placeholder="Email address" /><button className="btn">Sign up</button></form></section>
  </>
}

export const About = () => <div className="wrap max-w-3xl py-20"><h1 className="h1 mb-6">About Che10 Studio</h1><p className="leading-relaxed text-neutral-700">Che10 Studio is an independent creator brand. Each product is chosen and tested by the team behind the channel, then made in small batches. Orders above ₹1,999 ship free; otherwise shipping is ₹99.</p><Link to="/shop" className="btn mt-8">Shop the collection</Link></div>

export function Shop() {
  const [params, setParams] = useSearchParams()
  const [sort, setSort] = useState('new')
  const cat = params.get('category') || 'All'
  const items = useStore().products.filter(p => p.status === 'Published' && (cat === 'All' || p.category === cat))
    .sort((a, b) => sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : b.created - a.created)
  return <div className="wrap py-10"><h1 className="h1">Shop</h1><p className="mt-2 text-neutral-600">Apparel and everyday objects from the studio.</p>
    <div className="my-8 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap gap-2">{['All', ...CATEGORIES].map(c => <button key={c} aria-pressed={cat === c} className={cat === c ? 'btn px-4 py-2' : 'btn-alt px-4 py-2'} onClick={() => setParams(c === 'All' ? {} : { category: c })}>{c}</button>)}</div>
      <select aria-label="Sort products" className="field w-auto" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
    </div>
    {items.length ? <ProductGrid items={items} /> : <Empty title="No products in this category yet." />}</div>
}

export function ProductDetails() {
  const { id } = useParams()
  const { products } = useStore()
  const p = products.find(x => x.id === id && x.status === 'Published')
  return p ? <Detail key={p.id} p={p} related={products.filter(x => x.id !== p.id && x.status === 'Published').sort((a, b) => (b.category === p.category) - (a.category === p.category)).slice(0, 4)} /> : <Empty title="This product isn’t available." to="/shop" action="Back to shop" />
}
function Detail({ p, related }) {
  const { add } = useStore()
  const [view, setView] = useState('center'), [qty, setQty] = useState(1), [size, setSize] = useState(p.sizes[0] || ''), [color, setColor] = useState(p.colors[0] || '')
  const pos = { center: 'object-center', top: 'object-top scale-125', bottom: 'object-bottom scale-150' }
  return <div className="wrap py-8"><div className="grid gap-10 md:grid-cols-2">
    <div><div className="overflow-hidden"><Img src={p.image} alt={p.name} className={`aspect-[4/5] w-full transition ${pos[view]}`} /></div>
      <div className="mt-3 flex gap-3">{Object.keys(pos).map(v => <button key={v} aria-label={`Show ${v} view`} onClick={() => setView(v)} className={`w-20 overflow-hidden border ${v === view ? 'border-neutral-900' : 'border-transparent'}`}><Img src={p.image} alt="" className={`aspect-square ${pos[v]}`} /></button>)}</div></div>
    <div className="space-y-6"><h1 className="h1">{p.name}</h1>
      <p className="text-xl">{money(p.price)} {p.original > p.price && <><s className="text-neutral-400">{money(p.original)}</s> <span className="text-sm text-emerald-700">{Math.round((1 - p.price / p.original) * 100)}% off</span></>}</p>
      <p className="leading-relaxed text-neutral-600">{p.description}</p>
      {[['Size', p.sizes, size, setSize], ['Colour', p.colors, color, setColor]].map(([label, list, val, set]) => list.length > 0 && <fieldset key={label}><legend className="mb-2 text-sm">{label}: {val}</legend><div className="flex flex-wrap gap-2">{list.map(o => <button key={o} aria-pressed={val === o} onClick={() => set(o)} className={val === o ? 'btn px-4 py-2' : 'btn-alt px-4 py-2'}>{o}</button>)}</div></fieldset>)}
      <p><Stock n={p.stock} /> {p.stock > 0 && <span className="text-xs text-neutral-500">({p.stock} left)</span>}</p>
      <div className="flex gap-3"><Qty value={qty} set={n => setQty(Math.max(1, Math.min(n, p.stock || 1)))} /><button className="btn flex-1" disabled={!p.stock} onClick={() => add(p, qty, size, color)}>Add to cart</button></div>
    </div></div>
    <h2 className="h1 mb-8 mt-20">You may also like</h2><ProductGrid items={related} /></div>
}
const Qty = ({ value, set }) => <div className="inline-flex items-center border border-neutral-300"><button className="p-3" aria-label="Decrease quantity" onClick={() => set(value - 1)}><Minus size={14} /></button><span className="w-8 text-center">{value}</span><button className="p-3" aria-label="Increase quantity" onClick={() => set(value + 1)}><Plus size={14} /></button></div>

function Summary({ children }) {
  const { lines, subtotal } = useStore(), ship = shippingFor(subtotal)
  return <aside className="box h-fit space-y-3 text-sm"><h2 className="text-lg font-medium">Order summary</h2>
    {lines.map(l => <p key={l.key} className="flex justify-between gap-3"><span>{l.name} × {l.qty}</span><span>{money(l.price * l.qty)}</span></p>)}
    <p className="flex justify-between border-t pt-3"><span>Subtotal</span><span>{money(subtotal)}</span></p>
    <p className="flex justify-between"><span>Shipping</span><span>{ship ? money(ship) : 'Free'}</span></p>
    <p className="flex justify-between text-lg font-medium"><span>Total</span><span>{money(subtotal + ship)}</span></p>{children}</aside>
}
export function Cart() {
  const { lines, setQty, remove } = useStore()
  if (!lines.length) return <Empty title="Your cart is empty." to="/shop" action="Continue shopping" />
  return <div className="wrap py-10"><h1 className="h1 mb-8">Your cart</h1><div className="grid gap-10 lg:grid-cols-[1fr_360px]">
    <ul className="divide-y divide-neutral-200">{lines.map(l => <li key={l.key} className="flex gap-4 py-5"><Img src={l.product.image} alt={l.name} className="h-28 w-24" />
      <div className="flex-1 space-y-2"><Link to={`/product/${l.id}`} className="font-medium">{l.name}</Link><p className="text-sm text-neutral-500">{[l.size, l.color].filter(Boolean).join(', ')}</p><Qty value={l.qty} set={n => setQty(l, n)} /></div>
      <div className="flex flex-col items-end justify-between"><span>{money(l.price * l.qty)}</span><button aria-label={`Remove ${l.name}`} className="p-2" onClick={() => remove(l.key)}><Trash2 size={17} /></button></div></li>)}</ul>
    <Summary><Link to="/checkout" className="btn w-full">Proceed to checkout</Link><Link to="/shop" className="btn-alt w-full">Continue shopping</Link></Summary></div></div>
}

export function Checkout() {
  const { lines, placeOrder } = useStore(), go = useNavigate()
  const [method, setMethod] = useState('Online')
  if (!lines.length) return <Empty title="Add something to your cart to check out." to="/shop" action="Browse products" />
  const submit = e => { e.preventDefault(); const c = Object.fromEntries(new FormData(e.target)); const o = placeOrder(c, method); if (o) go(`/order-success?id=${o.id}`) }
  const fields = [['name', 'Full name', { required: true, pattern: '.*\\S.*', autoComplete: 'name' }], ['phone', 'Phone number (10 digits)', { required: true, type: 'tel', pattern: '[0-9]{10}', autoComplete: 'tel-national' }], ['email', 'Email (optional)', { type: 'email' }], ['address', 'Complete delivery address', { required: true, pattern: '.*\\S.*' }], ['city', 'City', { required: true }], ['state', 'State', { required: true }], ['pin', 'PIN code', { required: true, pattern: '[1-9][0-9]{5}', inputMode: 'numeric', title: '6 digit PIN code' }]]
  return <form onSubmit={submit} className="wrap grid gap-10 py-10 lg:grid-cols-[1fr_380px]"><div className="space-y-5"><h1 className="h1">Checkout</h1>
    <div className="grid gap-4 sm:grid-cols-2">{fields.map(([n, label, props]) => <Field key={n} label={label} className={n === 'address' ? 'sm:col-span-2' : ''}><input name={n} className="field" {...props} /></Field>)}</div>
    <fieldset className="space-y-2"><legend className="mb-2 font-medium">Payment method</legend>{[['Online', 'Online payment (simulated)'], ['Cash on Delivery', 'Cash on Delivery']].map(([v, l]) => <label key={v} className="box flex gap-3"><input type="radio" checked={method === v} onChange={() => setMethod(v)} />{l}</label>)}</fieldset></div>
    <Summary><button className="btn w-full">Place Order</button></Summary></form>
}

export function OrderSuccess() {
  const [params] = useSearchParams()
  const o = useStore().orders.find(x => x.id === params.get('id'))
  if (!o) return <Empty title="We couldn’t find that order." to="/shop" action="Continue shopping" />
  const c = o.customer
  return <div className="wrap max-w-2xl py-16"><h1 className="h1">Thank you, your order is placed.</h1><p className="mt-3">Order ID: <b>{o.id}</b></p>
    <div className="box my-8 space-y-2 text-sm">{o.items.map((i, n) => <p key={n} className="flex justify-between"><span>{i.name} {i.size} {i.color} × {i.qty}</span><span>{money(i.price * i.qty)}</span></p>)}
      <p>Shipping: {money(o.shipping)}</p><p className="text-lg">Total: {money(o.total)}</p><hr />
      <p>Deliver to: {c.name}, {c.address}, {c.city}, {c.state} {c.pin}</p><p>Payment method: {o.method}</p><p>Payment status: {o.payment}</p></div>
    <Link to="/shop" className="btn">Continue shopping</Link></div>
}
