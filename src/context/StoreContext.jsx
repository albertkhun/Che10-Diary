import { createContext, useContext, useEffect, useState } from 'react'
import * as seed from '../data/seed'
const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)
export const money = n => '₹' + n.toLocaleString('en-IN')
export const shippingFor = sub => (sub === 0 || sub >= 1999 ? 0 : 99)

function usePersist(key, initial) {
  const [v, set] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) ?? initial } catch { return initial } })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { alert('Browser storage is full. Use a smaller image.') } }, [key, v])
  return [v, set]
}

export function StoreProvider({ children }) {
  const [products, setProducts] = usePersist('che10-products', seed.products)
  const [orders, setOrders] = usePersist('che10-orders', seed.orders)
  const [cart, setCart] = usePersist('che10-cart', [])
  const [toast, setToast] = useState('')
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t) }, [toast])

  const lines = cart.flatMap(l => { const p = products.find(x => x.id === l.id && x.status === 'Published'); return p ? [{ ...l, product: p, name: p.name, price: p.price }] : [] })
  const subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0)
  const inCart = (id, skip) => cart.filter(l => l.id === id && l.key !== skip).reduce((s, l) => s + l.qty, 0)

  const add = (p, qty = 1, size = p.sizes[0] || '', color = p.colors[0] || '') => {
    if (inCart(p.id) + qty > p.stock) return setToast(`Only ${p.stock} of ${p.name} available`)
    const key = [p.id, size, color].join('|')
    setCart(c => c.some(l => l.key === key) ? c.map(l => l.key === key ? { ...l, qty: l.qty + qty } : l) : [...c, { key, id: p.id, size, color, qty }])
    setToast(`${p.name} added to cart`)
  }
  const setQty = (line, qty) => {
    if (qty < 1) return
    if (inCart(line.id, line.key) + qty > line.product.stock && qty > line.qty) return setToast('No more stock available')
    setCart(c => c.map(l => l.key === line.key ? { ...l, qty } : l))
  }
  const remove = key => { setCart(c => c.filter(l => l.key !== key)); setToast('Removed from cart') }
  const adjust = (items, sign) => setProducts(ps => ps.map(p => ({ ...p, stock: Math.max(0, p.stock + sign * items.filter(i => i.id === p.id).reduce((s, i) => s + i.qty, 0)) })))

  const placeOrder = (customer, method) => {
    if (!lines.length || lines.some(l => inCart(l.id) > l.product.stock)) { setToast('Some items exceed available stock. Update your cart.'); return null }
    const shipping = shippingFor(subtotal)
    const order = { id: 'CH-' + Date.now().toString().slice(-6), date: new Date().toISOString(), customer, method, shipping, total: subtotal + shipping,
      payment: method === 'Online' ? 'Paid' : 'Unpaid', status: 'New', items: lines.map(({ id, name, price, qty, size, color }) => ({ id, name, price, qty, size, color })) }
    setOrders(o => [order, ...o]); adjust(order.items, -1); setCart([])
    return order
  }
  const updateOrder = (order, patch) => {
    if (patch.status === 'Cancelled' && order.status !== 'Cancelled') adjust(order.items, 1)
    if (patch.status && patch.status !== 'Cancelled' && order.status === 'Cancelled') adjust(order.items, -1)
    setOrders(os => os.map(o => o.id === order.id ? { ...o, ...patch } : o)); setToast('Order updated')
  }
  const saveProduct = p => { setProducts(ps => ps.some(x => x.id === p.id) ? ps.map(x => x.id === p.id ? p : x) : [p, ...ps]); setToast('Product saved') }
  const deleteProduct = id => { setProducts(ps => ps.filter(p => p.id !== id)); setToast('Product deleted') }
  const setStock = (id, stock) => { setProducts(ps => ps.map(p => p.id === id ? { ...p, stock } : p)); setToast('Stock updated') }

  return <Ctx.Provider value={{ products, orders, lines, subtotal, add, setQty, remove, placeOrder, updateOrder, saveProduct, deleteProduct, setStock, setToast }}>
    {children}
    <div role="status" className={`fixed bottom-5 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 bg-neutral-900 px-5 py-3 text-sm text-white transition ${toast ? '' : 'pointer-events-none translate-y-3 opacity-0'}`}>{toast}</div>
  </Ctx.Provider>
}
