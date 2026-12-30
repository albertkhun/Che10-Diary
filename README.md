# Che10 Diary

Online shop and admin. React and Vite in the browser, Supabase for the database, admin login and product images. Hosted on Cloudflare Pages.

## Run it locally

Needs Node 22 and Docker.

```sh
npm install
npx supabase start          # local database with sample products
cp .env.example .env.local  # fill in the local URL and publishable key it prints
npm run dev
```

To run the tests, start the server functions in one terminal and the tests in another:

```sh
npx supabase functions serve --env-file tests/functions.env
npm test                    # order privacy, pricing, stock and payment checks
```

`npx supabase db reset` rebuilds the **local** database from scratch.

## How it fits together

- `supabase/migrations/`: tables, access rules, and the functions that place and change orders. Prices, shipping and stock are decided here, never in the browser.
- `supabase/functions/`: starts online payments and listens for Razorpay's confirmation. Only these can mark an online order paid.
- `src/config.js`: product categories and the per-product order limit. Business details are edited in Admin > Settings.
- `src/pages/Store.jsx`, `Policies.jsx`, `Admin.jsx`: the pages.

If shipping changes, update `shipping_for()` in a new migration, `shippingFor()` in `src/context/StoreContext.jsx`, and the wording in `Policies.jsx` and the About page.

## Put it live

First time:

1. `npx supabase login`, then `npx supabase link` and choose the live project.
2. `npx supabase db push --remote` creates the tables. Never add `--include-seed`: that loads the sample products.
3. In the Supabase dashboard, turn off new user sign-ups under Authentication, then add your admin user with a strong password.
4. In the SQL editor, give that user admin access:
   `insert into public.admins select id from auth.users where email = 'you@example.com';`
5. Put the live URL and publishable key in `.env.production.local`.
6. After the first deploy, sign in at `/admin` and fill in Settings. The shop takes no orders until every detail is there.

Every time: `npm run deploy`. It stops if the site points at a test database. If there are new files in `supabase/migrations/`, run step 2 first.

If anything in `supabase/functions/` changed, also run `npx supabase functions deploy`.

## Online payment (Razorpay)

Checkout offers online payment only when all three keys below are set. Without them it shows Cash on Delivery only.

**Live site:** in Supabase, open Edge Functions > Secrets and add:

| Name | Value |
|---|---|
| `RAZORPAY_KEY_ID` | Live key ID, starts with `rzp_live_` |
| `RAZORPAY_KEY_SECRET` | Live key secret |
| `RAZORPAY_WEBHOOK_SECRET` | A long random password that you make up |

Then in Razorpay (Live mode) add a webhook with that same password as its secret, the events `payment.captured` and `order.paid`, and this address: `https://<project>.supabase.co/functions/v1/razorpay-webhook`

The live site ignores test keys, because they accept fake money.

**On your computer:** copy `supabase/functions/.env.example` to `supabase/functions/.env`, fill in **test** keys (`rzp_test_`), and run `npx supabase functions serve`. Razorpay can't reach your computer, so the order page asks Razorpay about the payment instead of waiting for the webhook.

**How it behaves:** an online order holds its stock for 30 minutes, then cancels itself. If money arrives after the items sold out, the order says "Needs refund". Send refunds from the Razorpay dashboard, then mark the order Refunded in the admin.

To turn online payment off, delete `RAZORPAY_KEY_ID`.

## Daily running

- There are no order emails. Keep the admin open or check Orders often.
- Stock is one number per product, not per size. Confirm the size by phone before shipping.
- Cancelling an order puts its items back into stock.
