import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

// The database raises P0001 with messages written for people. Anything else is technical.
export const errorText = error => error?.code === 'P0001' ? error.message : 'Something went wrong. Check your connection and try again.'
