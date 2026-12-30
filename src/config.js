// Business details used across the shop and the policy pages.
// Leave a value as null until it is confirmed: `npm run deploy` refuses to publish while any are missing.
export const BUSINESS = {
  legalName: null,        // Registered or trading name, e.g. 'Che10 Studio'
  address: null,          // Full postal address
  phone: null,            // Customer support number
  email: null,            // Customer support email
  hours: null,            // When you answer, e.g. 'Monday to Saturday, 10 am to 6 pm'
  deliveryArea: null,     // e.g. 'all serviceable PIN codes in India'
  dispatchTime: null,     // e.g. '2 working days'
  deliveryTime: null,     // e.g. '4 to 7 working days'
  returnWindow: null,     // e.g. '7 days'
  returnShipping: null,   // Who pays for a change-of-mind return: 'you' or 'we'
  refundTime: null,       // e.g. '7 working days'
  courtCity: null,        // City whose courts handle disputes
  policyDate: null,       // e.g. '31 December 2026'
}

export const CATEGORIES = ['Apparel', 'Accessories', 'Desk', 'Drinkware']
export const MAX_QTY = 10
