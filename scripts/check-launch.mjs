// Run before every deploy: stops the live site going out pointed at a test database.
import { loadEnv } from 'vite'

const url = loadEnv('production', process.cwd(), 'VITE_').VITE_SUPABASE_URL || ''
if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)) { console.error(`VITE_SUPABASE_URL is not a live Supabase project: ${url || 'missing'}`); process.exit(1) }
console.log('Deploying against ' + url)
