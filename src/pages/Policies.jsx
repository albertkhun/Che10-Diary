import { Link } from 'react-router-dom'
import { Ready } from '../components/ui'
import { useStore } from '../context/StoreContext'

// Details come from Admin > Settings. Until they are complete, customers see a short notice instead.
const V = ({ k }) => useStore().settings[k]
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`
function Page({ title, children }) {
  const { settings } = useStore()
  return <div className="wrap max-w-3xl py-16"><h1 className="h1 mb-2">{title}</h1><Ready>{settings.ready ? <>
    <p className="mb-8 text-sm text-neutral-500">Last updated: {new Date(settings.updated_at).toLocaleDateString('en-IN', { dateStyle: 'long' })}</p>
    <div className="space-y-4 leading-relaxed text-neutral-700 [&_a]:underline [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:text-neutral-900">{children}</div></>
    : <p className="mt-6 text-neutral-600">We’re still finishing this page. Please check back before we open.</p>}</Ready></div>
}
const Reach = () => <>call <V k="phone" /> or email <V k="email" /></>

export const Shipping = () => <Page title="Shipping policy">
  <p>We deliver to <V k="delivery_area" />.</p>
  <h2>Charges</h2><p>Shipping is free on orders of ₹1,999 or more. Below that, it costs ₹99. The full amount is shown before you place your order.</p>
  <h2>Timing</h2><p>We usually hand orders to the courier within <V k="dispatch_time" />. Delivery then usually takes <V k="delivery_time" />. We may call you to confirm your order before sending it.</p>
  <h2>Cash on Delivery</h2><p>Please keep the exact order total ready for the courier.</p>
  <h2>Late or missing parcels</h2><p>If your order hasn’t arrived in the time above, <Reach /> with your order number.</p>
</Page>

export const Returns = () => { const { settings: s } = useStore(); return <Page title="Cancellation and refund policy">
  <h2>Cancelling an order</h2><p>You can cancel free of charge any time before your order is shipped. If you have already paid, we refund you in full. To cancel, <Reach /> with your order number.</p>
  <h2>Returns</h2>{s.return_days > 0
    ? <p>You can ask to return an item within {days(s.return_days)} of delivery. It must be unused and unwashed, with its original tags and packaging. For a change of mind, {s.return_shipping === 'shop' ? 'we' : 'you'} pay the return shipping.</p>
    : <p>We don’t accept returns for a change of mind.</p>}
  <h2>Damaged, faulty or wrong items</h2><p>If your item arrives damaged or faulty, or isn’t what you ordered, <Reach />. We will replace it or refund you in full, including shipping, and we pay for the return.</p>
  <h2>Refunds</h2><p>Once a return is accepted, we refund you within {days(s.refund_days)}. Online payments go back to the account or card you paid with. For Cash on Delivery orders we will ask for your UPI ID or bank details to send the refund. We will never ask for your PIN, OTP or password.</p>
</Page> }

export const Privacy = () => <Page title="Privacy policy">
  <p><V k="name" /> runs this shop and is responsible for your information.</p>
  <h2>What we collect</h2><p>When you order, we collect your name, phone number, delivery address, email address if you give one, and what you ordered. Your cart is kept in your own browser. We don’t use advertising or tracking cookies.</p>
  <h2>How we use it</h2><p>We use it to confirm, deliver and support your order, to handle returns, to prevent fake orders, and to keep the records the law requires.</p>
  <h2>Who we share it with</h2><p>We share only what is needed with the courier that delivers your order and with the companies that host our website and database. If you pay online, Razorpay handles the payment. We never see your full card number, UPI PIN or bank password. Fonts are loaded from Google, which receives your IP address when a page opens. We don’t sell your information.</p>
  <h2>Your order link</h2><p>Your order page opens with a private link. Anyone who has that link can see the name, address and items on that order, so share it with care.</p>
  <h2>Your choices</h2><p>To see, correct or delete your information, <Reach />. We may need to keep some order records for tax and legal reasons.</p>
</Page>

export const Terms = () => <Page title="Terms and conditions">
  <p>This shop is run by <V k="name" />, <V k="address" />. By placing an order you agree to these terms.</p>
  <h2>Orders</h2><p>Your order is a request to buy. We may cancel it if an item is unavailable, a price is clearly wrong, we can’t deliver to you, or we can’t confirm the order with you. If you have already paid, we refund you in full.</p>
  <h2>Prices and payment</h2><p>Prices are in Indian rupees. The total shown at checkout is what you pay. You can pay with any method shown there.</p>
  <h2>Products</h2><p>We try to show colours and details accurately, but they can look slightly different on your screen.</p>
  <h2>Delivery, returns and privacy</h2><p>Our <Link to="/shipping">shipping</Link>, <Link to="/returns">cancellation and refund</Link> and <Link to="/privacy">privacy</Link> policies are part of these terms.</p>
  <h2>Law</h2><p>Indian law applies, and the courts in <V k="court_city" /> handle any dispute. Nothing here limits your rights under consumer law.</p>
</Page>

export const Contact = () => { const { settings: s } = useStore(); return <Page title="Contact us">
  <p><b>{s.name}</b><br /><span className="whitespace-pre-line">{s.address}</span></p>
  <p>Phone: <a href={`tel:${s.phone?.replace(/[^\d+]/g, '')}`}>{s.phone}</a><br />Email: <a href={`mailto:${s.email}`}>{s.email}</a><br />Hours: {s.hours}</p>
  <p>For help with an order, please have your order number ready.</p>
</Page> }
