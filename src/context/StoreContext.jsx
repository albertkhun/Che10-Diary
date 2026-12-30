import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { MAX_QTY, SHOP_NAME } from '../config'
import { supabase } from '../lib/supabase'

const CART_KEY = 'che10-cart-v2'
const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)
export const money = n => '₹' + n.toLocaleString('en-IN')
// For display only. The database works out the real charge in shipping_for().
export const shippingFor = sub => (sub === 0 || sub >= 1999 ? 0 : 99)

function readCart() {
  try { const c = JSON.parse(localStorage.getItem(CART_KEY)); return Array.isArray(c) ? c : [] } catch { return [] }
}

export function StoreProvider({ children }) {
  const [products, setProducts] = useState([])
  const [settings, setSettings] = useState({ name: SHOP_NAME, ready: false })
  const [state, setState] = useState('loading') // loading | ready | error
  const [cart, setCart] = useState(readCart)
  const [toast, setToast] = useState('')

  // Row Level Security decides what comes back: visitors get published products, admins get all.
  const reload = useCallback(async () => {
    const [{ data, error }, info] = await Promise.all([supabase.from('products').select('*').order('created_at', { ascending: false }), supabase.from('settings').select('*').single()])
    if (error || info.error) { setState(s => s === 'ready' ? s : 'error'); return false }
    setProducts(data); setSettings({ ...info.data, name: info.data.name || SHOP_NAME }); setState('ready')
    return true
  }, [])

  useEffect(() => {
    reload()
    const onShow = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [reload])
  useEffect(() => { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)) } catch { /* private mode: cart lasts for this visit */ } }, [cart])
  useEffect(() => {
    const onStorage = e => e.key === CART_KEY && setCart(readCart())
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t) }, [toast])

  const live = products.filter(p => p.status === 'Published')
  const lines = cart.flatMap(l => { const p = live.find(x => x.id === l.id); return p ? [{ ...l, product: p, name: p.name, price: p.price }] : [] })
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0)
  const inCart = (id, skip) => cart.filter(l => l.id === id && l.key !== skip).reduce((s, l) => s + l.qty, 0)

  const add = (p, qty = 1, size = p.sizes[0] || '', color = p.colors[0] || '') => {
    const max = Math.min(p.stock, MAX_QTY)
    if (inCart(p.id) + qty > max) return setToast(p.stock < MAX_QTY ? `Only ${p.stock} of ${p.name} available` : `You can order at most ${MAX_QTY} of ${p.name}`)
    const key = [p.id, size, color].join('|')
    setCart(c => c.some(l => l.key === key) ? c.map(l => l.key === key ? { ...l, qty: l.qty + qty } : l) : [...c, { key, id: p.id, size, color, qty }])
    setToast(`${p.name} added to cart`)
  }
  const setQty = (line, qty) => {
    if (qty < 1) return
    if (qty > line.qty && inCart(line.id, line.key) + qty > Math.min(line.product.stock, MAX_QTY)) return setToast(line.product.stock < MAX_QTY ? 'No more stock available' : `You can order at most ${MAX_QTY} of each product`)
    setCart(c => c.map(l => l.key === line.key ? { ...l, qty } : l))
  }
  const remove = key => { setCart(c => c.filter(l => l.key !== key)); setToast('Removed from cart') }
  const clearCart = () => setCart([])

  return <Ctx.Provider value={{ products, live, settings, state, reload, lines, subtotal, add, setQty, remove, clearCart, setToast }}>
    {children}
    <div role="status" className={`fixed bottom-5 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 bg-neutral-900 px-5 py-3 text-sm text-white transition ${toast ? '' : 'pointer-events-none translate-y-3 opacity-0'}`}>{toast}</div>
  </Ctx.Provider>
}
