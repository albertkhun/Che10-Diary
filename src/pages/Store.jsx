import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Menu, X, ShoppingBag, Minus, Plus, Trash2 } from 'lucide-react'
import { useStore, money, shippingFor } from '../context/StoreContext'
import { CATEGORIES, MAX_QTY } from '../config'
import { supabase, errorText } from '../lib/supabase'
import { call, openRazorpay } from '../lib/pay'
import { Img, Stock, Empty, Loading, Ready, Field, ProductGrid, useEscape } from '../components/ui'

const NAV = [['/', 'Home'], ['/shop', 'Shop'], ['/about', 'About']]
const POLICIES = [['/shipping', 'Shipping'], ['/returns', 'Cancellation and refunds'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/contact', 'Contact']]
const Logo = () => <Link to="/" className="text-lg font-bold tracking-tight">{useStore().settings.name}</Link>
export function StoreLayout() {
  const [open, setOpen] = useState(false)
  const { pathname, search } = useLocation()
  const { lines, settings, state } = useStore()
  const count = lines.reduce((s, l) => s + l.qty, 0)
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [pathname, search])
  useEscape(open, useCallback(() => setOpen(false), []))
  useEffect(() => { document.title = settings.name }, [settings.name])
  return <div className="flex min-h-screen flex-col overflow-x-clip">
    <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white"><div className="wrap flex h-16 items-center justify-between">
      <Logo />
      <nav className="hidden gap-9 text-sm md:flex">{NAV.map(([to, n]) => <NavLink key={to} to={to} end className={({ isActive }) => isActive ? 'underline underline-offset-8' : 'text-neutral-600'}>{n}</NavLink>)}</nav>
      <div className="flex items-center gap-1"><Link to="/cart" aria-label={`Cart, ${count} items`} className="flex gap-1 p-2"><ShoppingBag size={20} />{count}</Link>
        <button className="p-2 md:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Menu /></button></div>
    </div></header>
    <div className={`fixed inset-0 z-40 flex flex-col gap-6 bg-white p-6 text-2xl transition-all duration-300 md:hidden ${open ? 'visible translate-x-0' : 'invisible translate-x-full'}`}>
      <button className="self-end" aria-label="Close menu" onClick={() => setOpen(false)}><X /></button>
      {[...NAV, ['/cart', 'Cart'], ['/contact', 'Contact']].map(([to, n]) => <Link key={to} to={to} onClick={() => setOpen(false)}>{n}</Link>)}
    </div>
    {state === 'ready' && !settings.ready && <p className="bg-amber-100 px-5 py-3 text-center text-sm">We’re opening soon. You can look around, but we’re not taking orders yet.</p>}
    <main className="flex-1"><Outlet /></main>
    <footer className="mt-24 border-t border-neutral-200"><div className="wrap flex flex-wrap justify-between gap-6 py-10 text-sm"><Logo />
      <nav className="flex flex-wrap gap-6">{[...NAV, ['/cart', 'Cart']].map(([to, n]) => <Link key={to} to={to}>{n}</Link>)}</nav>
      <nav aria-label="Policies" className="flex w-full flex-wrap gap-x-6 gap-y-3 text-neutral-500">{POLICIES.map(([to, n]) => <Link key={to} to={to}>{n}</Link>)}</nav></div></footer>
  </div>
}

export function Home() {
  const { live } = useStore()
  const categories = CATEGORIES.map(c => [c, live.find(p => p.category === c)]).filter(([, p]) => p)
  return <>
    <section className={`wrap grid items-center gap-8 py-8 md:py-14 ${live.length ? 'md:grid-cols-[2fr_3fr]' : ''}`}>
      <div><h1 className="text-4xl font-medium leading-tight tracking-tight lg:text-6xl">Made for the days you make things.</h1>
        <p className="my-6 max-w-md text-neutral-600">A small collection of clothing and desk essentials, designed by the studio and worn on set.</p>
        <Link to="/shop" className="btn">Explore Collection</Link></div>
      {live.length > 0 && <Link to={`/product/${live[0].id}`}><Img src={live[0].image} alt={live[0].name} className="aspect-[4/5] w-full md:aspect-[5/4]" /></Link>}
    </section>
    <section className="wrap py-12"><h2 className="h1 mb-8">Featured products</h2><Ready>{live.length ? <ProductGrid items={live.slice(0, 4)} /> : <Empty title="Our first products are coming soon." />}</Ready></section>
    {categories.length > 0 && <section className="wrap py-12"><h2 className="h1 mb-8">Shop by category</h2><div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {categories.map(([c, p]) => <Link key={c} to={`/shop?category=${c}`} className="group"><Img src={p.image} alt="" className="aspect-square w-full transition group-hover:opacity-80" /><p className="mt-3 font-medium">{c}</p></Link>)}
    </div></section>}
    <section className="-mb-24 mt-12 bg-neutral-900 py-20 text-white"><div className="wrap"><p className="max-w-3xl text-2xl leading-snug md:text-4xl">Che10 started as the things we wanted on our own desk. We make fewer products, and only ones we use on camera and off it.</p><Link to="/about" className="mt-8 inline-block underline">About the studio</Link></div></section>
  </>
}

export const About = () => { const { settings } = useStore(); return <div className="wrap max-w-3xl py-20"><h1 className="h1 mb-6">About {settings.name}</h1><p className="leading-relaxed text-neutral-700">{settings.name} is an independent creator brand. Each product is chosen and tested by the team behind the channel, then made in small batches. Orders of ₹1,999 or more ship free; otherwise shipping is ₹99.</p><Link to="/shop" className="btn mt-8">Shop the collection</Link></div> }

export function Shop() {
  const [params, setParams] = useSearchParams()
  const [sort, setSort] = useState('new')
  const cat = params.get('category') || 'All'
  const items = useStore().live.filter(p => cat === 'All' || p.category === cat)
    .sort((a, b) => sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : new Date(b.created_at) - new Date(a.created_at))
  return <div className="wrap py-10"><h1 className="h1">Shop</h1><p className="mt-2 text-neutral-600">Apparel and everyday objects from the studio.</p>
    <div className="my-8 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap gap-2">{['All', ...CATEGORIES].map(c => <button key={c} aria-pressed={cat === c} className={cat === c ? 'btn px-4 py-2' : 'btn-alt px-4 py-2'} onClick={() => setParams(c === 'All' ? {} : { category: c })}>{c}</button>)}</div>
      <select aria-label="Sort products" className="field w-auto" value={sort} onChange={e => setSort(e.target.value)}><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
    </div>
    <Ready>{items.length ? <ProductGrid items={items} /> : <Empty title={cat === 'All' ? 'Our first products are coming soon.' : 'No products in this category yet.'} />}</Ready></div>
}

export function ProductDetails() {
  const { id } = useParams()
  const { live } = useStore()
  const p = live.find(x => x.id === id)
  return <Ready>{p ? <Detail key={p.id} p={p} related={live.filter(x => x.id !== p.id).sort((a, b) => (b.category === p.category) - (a.category === p.category)).slice(0, 4)} /> : <Empty title="This product isn’t available." to="/shop" action="Back to shop" />}</Ready>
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
      <div className="flex gap-3"><Qty value={qty} set={n => setQty(Math.max(1, Math.min(n, p.stock || 1, MAX_QTY)))} /><button className="btn flex-1" disabled={!p.stock} onClick={() => add(p, qty, size, color)}>Add to cart</button></div>
    </div></div>
    {related.length > 0 && <><h2 className="h1 mb-8 mt-20">You may also like</h2><ProductGrid items={related} /></>}</div>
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
  if (!lines.length) return <Ready><Empty title="Your cart is empty." to="/shop" action="Continue shopping" /></Ready>
  return <div className="wrap py-10"><h1 className="h1 mb-8">Your cart</h1><div className="grid gap-10 lg:grid-cols-[1fr_360px]">
    <ul className="divide-y divide-neutral-200">{lines.map(l => <li key={l.key} className="flex gap-4 py-5"><Img src={l.product.image} alt={l.name} className="h-28 w-24" />
      <div className="flex-1 space-y-2"><Link to={`/product/${l.id}`} className="font-medium">{l.name}</Link><p className="text-sm text-neutral-500">{[l.size, l.color].filter(Boolean).join(', ')}</p><Qty value={l.qty} set={n => setQty(l, n)} /></div>
      <div className="flex flex-col items-end justify-between"><span>{money(l.price * l.qty)}</span><button aria-label={`Remove ${l.name}`} className="p-2" onClick={() => remove(l.key)}><Trash2 size={17} /></button></div></li>)}</ul>
    <Summary><Link to="/checkout" className="btn w-full">Proceed to checkout</Link><Link to="/shop" className="btn-alt w-full">Continue shopping</Link></Summary></div></div>
}

// Accepts what people actually type: spaces, +91 or a leading 0.
const cleanPhone = v => { const d = v.replace(/\D/g, ''); return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d }
const FIELDS = [['name', 'Full name', { required: true, maxLength: 100, autoComplete: 'name' }], ['phone', 'Mobile number', { required: true, type: 'tel', autoComplete: 'tel' }], ['email', 'Email (optional)', { type: 'email', autoComplete: 'email' }], ['address', 'Complete delivery address', { required: true, minLength: 5, maxLength: 500, autoComplete: 'street-address' }], ['city', 'City', { required: true, maxLength: 100, autoComplete: 'address-level2' }], ['state', 'State', { required: true, maxLength: 100, autoComplete: 'address-level1' }], ['pin', 'PIN code', { required: true, pattern: '[1-9][0-9]{5}', inputMode: 'numeric', title: '6 digit PIN code', autoComplete: 'postal-code' }]]

export function Checkout() {
  const { lines, subtotal, settings, state, reload, clearCart } = useStore(), go = useNavigate()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [online, setOnline] = useState(false), [method, setMethod] = useState('cod')
  // Online payment appears only when the server has working Razorpay keys.
  useEffect(() => { call('checkout').then(({ data }) => { if (data?.online) { setOnline(true); setMethod('online') } }) }, [])
  const attempt = useRef({}) // Same details keep the same request id, so a retry can't order twice.
  if (!lines.length) return <Ready><Empty title="Add something to your cart to check out." to="/shop" action="Browse products" /></Ready>

  if (state === 'ready' && !settings.ready) return <Empty title="We’re not taking orders yet. Please check back soon." to="/shop" action="Back to shop" />

  const submit = async e => {
    e.preventDefault()
    if (busy) return
    const { method: _method, ...customer } = Object.fromEntries(new FormData(e.target))
    customer.phone = cleanPhone(customer.phone)
    if (!/^[6-9]\d{9}$/.test(customer.phone)) { setError('Enter a valid 10 digit mobile number.'); e.target.phone.focus(); return }
    const order = { p_customer: customer, p_items: lines.map(({ id, qty, size, color }) => ({ id, qty, size, color })), p_expected_total: subtotal + shippingFor(subtotal) }
    const body = JSON.stringify([method, order])
    if (attempt.current.body !== body) attempt.current = { body, id: crypto.randomUUID() }
    setBusy(true); setError('')
    const request = { p_request_id: attempt.current.id, ...order }
    let token, pay
    if (method === 'online') {
      const { data, error, replied } = await call('checkout', request)
      if (error) { if (replied) attempt.current = {}; setError(error); setBusy(false); reload(); return }
      token = data.token; pay = data.pay
    } else {
      const { data, error } = await supabase.rpc('place_order', request)
      if (error) { setError(errorText(error)); setBusy(false); reload(); return }
      token = data
    }
    go(`/order/${token}`, { replace: true, state: { placed: true, pay, prefill: { name: customer.name, contact: '+91' + customer.phone, email: customer.email || undefined } } }); clearCart(); reload()
  }
  return <form onSubmit={submit} className="wrap grid gap-10 py-10 lg:grid-cols-[1fr_380px]"><div className="space-y-5"><h1 className="h1">Checkout</h1>
    <div className="grid gap-4 sm:grid-cols-2">{FIELDS.map(([n, label, props]) => <Field key={n} label={label} className={n === 'address' ? 'sm:col-span-2' : ''}><input name={n} className="field" {...props} /></Field>)}</div>
    <fieldset className="space-y-2 text-sm"><legend className="mb-2 font-medium">Payment</legend>{[online && ['online', 'Pay online', 'UPI, card or netbanking, through Razorpay.'], ['cod', 'Cash on Delivery', 'Pay the courier when your order arrives. We may call to confirm before we ship.']].filter(Boolean).map(([v, title, text]) =>
      <label key={v} className="box flex gap-3">{online && <input type="radio" name="method" className="mt-1 self-start" checked={method === v} onChange={() => setMethod(v)} />}<span><span className="block font-medium">{title}</span><span className="text-neutral-600">{text}</span></span></label>)}</fieldset></div>
    <Summary>{error && <p role="alert" className="text-red-700">{error}</p>}<button className="btn w-full" disabled={busy}>{busy ? 'Placing order…' : method === 'online' ? `Pay ${money(subtotal + shippingFor(subtotal))}` : 'Place Order'}</button>
      <p className="text-xs text-neutral-500">By ordering you agree to our <Link className="underline" to="/terms">terms</Link> and <Link className="underline" to="/privacy">privacy policy</Link>.</p></Summary></form>
}

const PROGRESS = { 'Awaiting payment': 'Waiting for your payment.', New: 'Received. We’ll confirm it soon.', Confirmed: 'Confirmed. We’re getting it ready.', Shipped: 'Shipped. It’s on its way.', Delivered: 'Delivered.', Cancelled: 'Cancelled.' }
const PAYMENT = {
  Expired: 'We didn’t receive your payment in time, so this order was cancelled. If money left your account, contact us with your order number.',
  'Needs refund': 'Your payment arrived, but this order was cancelled. We will refund you in full.',
  Refunded: 'Your payment has been refunded. It can take a few days to reach your account.',
}
const wait = ms => new Promise(r => setTimeout(r, ms))

export function OrderPage() {
  const { token } = useParams(), { state } = useLocation(), go = useNavigate(), { settings, setToast } = useStore()
  const [o, setOrder] = useState(), [failed, setFailed] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState('')
  const load = useCallback(async () => {
    setFailed(false)
    const { data, error } = await supabase.rpc('get_order', { p_token: token })
    // 22P02: the link isn't a valid order code at all.
    if (error && error.code !== '22P02') setFailed(true); else setOrder(data ?? null)
    return data
  }, [token])

  // Razorpay tells our server about the payment, usually within seconds. Ask for it directly too.
  const confirm = useCallback(async tries => {
    for (let i = 0; i < tries; i++) {
      if (i) await wait(3000)
      await call('confirm-payment', { token })
      const now = await load()
      if (now && now.status !== 'Awaiting payment') return true
    }
    return false
  }, [token, load])

  const payNow = useCallback(async (pay, prefill) => {
    setBusy(true); setNote('')
    if (!pay) {
      const { data, error } = await call('checkout', { token })
      if (error) { setNote(error); setBusy(false); return }
      pay = data.pay
      if (!pay) { await confirm(1); setBusy(false); return } // Paid or out of time in the meantime.
    }
    try {
      const done = await openRazorpay({ pay, name: settings.name, prefill })
      setNote('Checking your payment…')
      const settled = await confirm(done ? 8 : 1)
      setNote(settled ? '' : done ? 'We’re still confirming your payment. This can take a few minutes, so please don’t pay again. Refresh this page to check.' : 'Your order isn’t paid yet. Pay soon to keep your items.')
    } catch { setNote('The payment window couldn’t open. Check your connection and try again.') }
    setBusy(false)
  }, [token, settings.name, confirm])

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    load().then(now => {
      if (now?.status !== 'Awaiting payment') return
      if (!state?.pay) return confirm(1)
      go('.', { replace: true, state: { placed: true } }) // So a refresh doesn't open the payment window again.
      payNow(state.pay, state.prefill)
    })
  }, [load, confirm, payNow, state, go])

  if (failed && !o) return <Empty title="We couldn’t load your order. Check your connection." action="Try again" onClick={load} />
  if (o === undefined) return <Loading />
  if (!o) return <Empty title="We couldn’t find that order. Check that you have the whole link." to="/contact" action="Contact us" />
  const unpaid = o.status === 'Awaiting payment'
  const copy = () => navigator.clipboard.writeText(window.location.href).then(() => setToast('Order link copied'), () => setToast('Copy the link from your address bar'))
  return <div className="wrap max-w-2xl py-16"><h1 className="h1">{unpaid ? 'Complete your payment' : state?.placed && o.status !== 'Cancelled' ? 'Thank you, your order is placed.' : `Order ${o.number}`}</h1>
    <p className="mt-3">Order number: <b>{o.number}</b></p><p>Status: {PROGRESS[o.status]}</p>
    {o.method === 'Online' && PAYMENT[o.payment] && <p className="box mt-6 text-sm">{PAYMENT[o.payment]}</p>}
    {unpaid && <div className="box mt-6 space-y-3 text-sm"><p>We’re holding your items for 30 minutes from when you ordered.</p>{note && <p role="status">{note}</p>}<button className="btn" disabled={busy} onClick={() => payNow()}>{busy ? 'Please wait…' : `Pay ${money(o.total)} now`}</button></div>}
    <div className="box mt-6 flex flex-wrap items-center justify-between gap-3 text-sm"><p className="max-w-sm">Save this page’s link to check your order later. We don’t send order emails yet.</p><button className="btn-alt px-4 py-2" onClick={copy}>Copy link</button></div>
    <div className="box my-6 space-y-2 text-sm">{o.items.map((i, n) => <p key={n} className="flex justify-between gap-3"><span>{[i.name, i.size, i.color].filter(Boolean).join(', ')} × {i.qty}</span><span>{money(i.price * i.qty)}</span></p>)}
      <p className="flex justify-between"><span>Shipping</span><span>{o.shipping ? money(o.shipping) : 'Free'}</span></p><p className="flex justify-between text-lg"><span>Total</span><span>{money(o.total)}</span></p><hr />
      <p>Deliver to: {o.name}, {o.address}, {o.city}, {o.state} {o.pin}</p><p>Payment: {o.method}, {o.payment.toLowerCase()}</p></div>
    <div className="flex flex-wrap gap-3"><Link to="/shop" className="btn-alt">Continue shopping</Link><Link to="/contact" className="btn-alt">Get help</Link></div></div>
}
