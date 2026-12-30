// Asks Razorpay directly whether an order was paid, in case its webhook is late.
// The browser only says which order to check. What it claims about payment is never trusted.
import { markPaid, orderByToken, razorpay, razorpayKey, reply, serve } from '../_shared/shop.ts'

serve(async req => {
  const order = await orderByToken((await req.json()).token)
  if (razorpayKey && order.razorpay_order_id && ['Pending', 'Expired', 'Unpaid'].includes(order.payment)) {
    const { items } = await razorpay(`/orders/${order.razorpay_order_id}/payments`)
    const paid = items.find((p: { status: string }) => p.status === 'captured')
    if (paid) await markPaid({ ...paid, order_id: order.razorpay_order_id })
  }
  return reply({ ok: true })
})
