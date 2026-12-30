// GET: is online payment available? POST: place an online order, or continue paying for one ({ token }).
import { db, orderByToken, razorpay, razorpayKey, reply, serve, ShopError } from '../_shared/shop.ts'

serve(async req => {
  if (req.method === 'GET') return reply({ online: !!razorpayKey })
  if (!razorpayKey) throw new ShopError('Online payment isn’t available right now. Please choose Cash on Delivery.')
  const body = await req.json()

  let token = body.token
  if (!token) {
    const { data, error } = await db.rpc('place_online_order', { p_request_id: body.p_request_id, p_customer: body.p_customer, p_items: body.p_items, p_expected_total: body.p_expected_total })
    if (error?.code === 'P0001') throw new ShopError(error.message)
    if (error) throw error
    token = data
  }

  const order = await orderByToken(token)
  const seconds = Math.floor((Date.parse(order.expires_at) - Date.now()) / 1000)
  // Already paid, cancelled or out of time: the order page explains which.
  if (order.status !== 'Awaiting payment' || !(seconds > 30)) return reply({ token })

  let razorpayOrder = order.razorpay_order_id
  if (!razorpayOrder) {
    try {
      const created = await razorpay('/orders', {
        amount: order.total * 100, currency: 'INR', receipt: order.number,
        payment: { capture: 'automatic', capture_options: { automatic_expiry_period: 30, manual_expiry_period: 30, refund_speed: 'normal' } },
      })
      // If two requests race, both use whichever was saved first.
      await db.from('orders').update({ razorpay_order_id: created.id }).eq('id', order.id).is('razorpay_order_id', null).throwOnError()
      razorpayOrder = (await orderByToken(token)).razorpay_order_id
    } catch (e) {
      console.error(e)
      await db.rpc('expire_order', { p_id: order.id }) // Nobody can pay for it, so give the stock back.
      throw new ShopError('Online payment couldn’t be started. Please try again, or choose Cash on Delivery.')
    }
  }
  return reply({ token, pay: { key: razorpayKey, order_id: razorpayOrder, amount: order.total * 100, currency: 'INR', description: `Order ${order.number}`, timeout: seconds } })
})
