import { supabase } from './supabase'

const GENERAL = 'Something went wrong. Check your connection and try again.'

// Calls a server function. Returns { data } or { error: message, replied }, where replied means the server did answer.
export async function call(name, body) {
  const { data, error } = await supabase.functions.invoke(name, body ? { body } : { method: 'GET' })
  if (!error) return { data }
  const reply = await error.context?.json?.().catch(() => null)
  return { error: reply?.error || GENERAL, replied: !!reply?.error }
}

let script
const loadRazorpay = () => script ??= new Promise((resolve, reject) => {
  const s = document.createElement('script')
  s.src = 'https://checkout.razorpay.com/v1/checkout.js'
  s.onload = resolve
  s.onerror = () => { script = undefined; s.remove(); reject(new Error('Razorpay did not load')) }
  document.head.append(s)
})

// Opens Razorpay's payment window. Resolves true if it reports a payment, false if the customer closed it.
// Only the server decides whether the order is really paid.
export async function openRazorpay({ pay, name, prefill }) {
  await loadRazorpay()
  return new Promise(resolve => new window.Razorpay({
    ...pay, name, prefill, theme: { color: '#171717' },
    handler: () => resolve(true),
    modal: { ondismiss: () => resolve(false) },
  }).open())
}
