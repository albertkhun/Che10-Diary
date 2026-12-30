import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useStore, money } from '../context/StoreContext'

// Keyed by src, so a failed image doesn't keep its replacement hidden.
export const Img = ({ src, alt, className = '' }) => <img key={src} src={src} alt={alt} loading="lazy" className={`bg-neutral-200 object-cover ${className}`} onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
export const stockLabel = n => n === 0 ? 'Out of stock' : n <= 5 ? 'Low stock' : 'In stock'
export const Stock = ({ n }) => <span className={n > 0 && n <= 5 ? 'tag' : 'text-xs text-neutral-600'}>{stockLabel(n)}</span>
export const Empty = ({ title, to, action, onClick }) => <div className="px-5 py-24 text-center"><p className="mb-6 text-xl">{title}</p>{to && <Link className="btn" to={to}>{action}</Link>}{onClick && <button className="btn" onClick={onClick}>{action}</button>}</div>
export const Loading = () => <p role="status" className="py-24 text-center text-neutral-600">Loading…</p>
export const Field = ({ label, children, className = '' }) => <label className={`block text-sm ${className}`}><span className="mb-1.5 block">{label}</span>{children}</label>

// Shows children only once products have loaded.
export function Ready({ children }) {
  const { state, reload } = useStore()
  if (state === 'loading') return <Loading />
  if (state === 'error') return <Empty title="We couldn’t load the shop. Check your connection." action="Try again" onClick={reload} />
  return children
}

export function useEscape(active, close) {
  useEffect(() => {
    if (!active) return
    const onKey = e => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, close])
}

export const telLink = (phone = '') => `tel:${phone.replace(/[^\d+]/g, '')}`
const hasChoices = p => p.sizes.length > 1 || p.colors.length > 1
export function ProductGrid({ items }) {
  const { add } = useStore()
  return <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">{items.map(p => <article key={p.id} className="flex flex-col gap-2">
    <Link to={`/product/${p.id}`} className="relative overflow-hidden">{p.original && <span className="tag absolute left-0 top-0 z-10">Sale</span>}<Img src={p.image} alt={p.name} className="aspect-[4/5] w-full" /></Link>
    <Link to={`/product/${p.id}`} className="font-bold hover:underline">{p.name}</Link>
    <p className="text-sm">{money(p.price)} {p.original && <s className="text-neutral-600">{money(p.original)}</s>}</p>
    <p><Stock n={p.stock} /></p>
    {hasChoices(p) && p.stock > 0
      ? <Link className="btn-alt mt-auto px-2 py-2" to={`/product/${p.id}`} aria-label={`Choose options for ${p.name}`}>Choose options</Link>
      : <button className="btn-alt mt-auto px-2 py-2" disabled={!p.stock} onClick={() => add(p)}>{p.stock ? 'Add to cart' : 'Out of stock'}</button>}
  </article>)}</div>
}
