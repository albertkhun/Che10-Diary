import { Link } from 'react-router-dom'
import { useStore, money } from '../context/StoreContext'
export const Img = ({ src, alt, className = '' }) => <img src={src} alt={alt} loading="lazy" className={`bg-neutral-200 object-cover ${className}`} onError={e => { e.currentTarget.style.visibility = 'hidden' }} />
export const stockLabel = n => n === 0 ? 'Out of stock' : n <= 5 ? 'Low stock' : 'In stock'
export const Stock = ({ n }) => <span className={`text-xs ${n === 0 ? 'text-red-700' : n <= 5 ? 'text-amber-700' : 'text-emerald-700'}`}>● {stockLabel(n)}</span>
export const Empty = ({ title, to, action }) => <div className="py-24 text-center"><p className="mb-6 text-xl">{title}</p>{to && <Link className="btn" to={to}>{action}</Link>}</div>
export const Field = ({ label, children, className = '' }) => <label className={`block text-sm ${className}`}><span className="mb-1.5 block">{label}</span>{children}</label>
export function ProductGrid({ items }) {
  const { add } = useStore()
  return <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">{items.map(p => <article key={p.id} className="flex flex-col gap-2">
    <Link to={`/product/${p.id}`} className="group overflow-hidden"><Img src={p.image} alt={p.name} className="aspect-[4/5] w-full transition duration-500 group-hover:scale-[1.03]" /></Link>
    <Link to={`/product/${p.id}`} className="font-medium">{p.name}</Link>
    <p className="text-sm">{money(p.price)} {p.original && <s className="text-neutral-400">{money(p.original)}</s>}</p>
    <Stock n={p.stock} />
    <button className="btn-alt mt-auto px-2 py-2" disabled={!p.stock} onClick={() => add(p)}>Add to cart</button>
  </article>)}</div>
}
