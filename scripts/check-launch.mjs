// Run before every deploy: stops the live site going out with missing details or test settings.
import { loadEnv } from 'vite'
import { BUSINESS } from '../src/config.js'

const problems = Object.entries(BUSINESS).filter(([, v]) => !v).map(([k]) => `src/config.js: "${k}" is not filled in`)
if (BUSINESS.returnShipping && !['you', 'we'].includes(BUSINESS.returnShipping)) problems.push('src/config.js: "returnShipping" must be \'you\' or \'we\'')
const url = loadEnv('production', process.cwd(), 'VITE_').VITE_SUPABASE_URL || ''
if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)) problems.push(`VITE_SUPABASE_URL is not a live Supabase project: ${url || 'missing'}`)
if (problems.length) { console.error('Not ready to go live:\n- ' + problems.join('\n- ')); process.exit(1) }
console.log('Launch details are complete.')
