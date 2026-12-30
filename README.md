# Che10 Studio

Online shop and admin. React and Vite in the browser, Supabase for the database, admin login and product images. Hosted on Cloudflare Pages.

## Run it locally

Needs Node 22 and Docker.

```sh
npm install
npx supabase start          # local database with sample products
cp .env.example .env.local  # fill in the local URL and publishable key it prints
npm run dev
npm test                    # order privacy, pricing and stock checks
```

`npx supabase db reset` rebuilds the **local** database from scratch.

## How it fits together

- `supabase/migrations/`: tables, access rules, and the functions that place and change orders. Prices, shipping and stock are decided here, never in the browser.
- `src/config.js`: business details shown on the policy pages, and product categories.
- `src/pages/Store.jsx`, `Policies.jsx`, `Admin.jsx`: the pages.

If shipping changes, update `shipping_for()` in a new migration, `shippingFor()` in `src/context/StoreContext.jsx`, and the wording in `Policies.jsx` and the About page.

## Put it live

First time:

1. `npx supabase login`, then `npx supabase link` and choose the live project.
2. `npx supabase db push` creates the tables. Never add `--include-seed`: that loads the sample products.
3. In the Supabase dashboard, turn off new user sign-ups under Authentication, then add your admin user with a strong password.
4. In the SQL editor, give that user admin access:
   `insert into public.admins select id from auth.users where email = 'you@example.com';`
5. Put the live URL and publishable key in `.env.production.local`.
6. Fill in every value in `src/config.js`.

Every time: `npm run deploy`. It stops if any business details are missing or the site points at a test database.

## Daily running

- There are no order emails. Keep the admin open or check Orders often.
- Stock is one number per product, not per size. Confirm the size by phone before shipping.
- Cancelling an order puts its items back into stock.
