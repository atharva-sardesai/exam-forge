import { existsSync, readFileSync } from 'node:fs'
import { lookup } from 'node:dns/promises'

const env = { ...process.env }
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !env[match[1]]) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
  }
}

let failed = false
function check(label, ok, guidance) {
  console.log(`${ok ? 'OK' : 'FAIL'} ${label}${ok ? '' : `: ${guidance}`}`)
  if (!ok) failed = true
}

let projectHost = ''
try {
  const url = new URL(env.VITE_SUPABASE_URL)
  projectHost = url.hostname
  check('Supabase project URL', url.protocol === 'https:' && projectHost.endsWith('.supabase.co'), 'Use the exact HTTPS project URL from Supabase')
} catch {
  check('Supabase project URL', false, 'Set VITE_SUPABASE_URL to the exact HTTPS project URL')
}

check('Browser publishable key', env.VITE_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'), 'Set VITE_SUPABASE_PUBLISHABLE_KEY in your local and Netlify build environments')
check('Seed secret key', env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_'), 'Set SUPABASE_SECRET_KEY locally before seeding; never use a VITE_ prefix')

if (projectHost) {
  try {
    await lookup(projectHost)
    check('Supabase project DNS', true)
  } catch {
    check('Supabase project DNS', false, 'The configured hostname does not resolve. Confirm the project still exists and copy its URL from the Supabase dashboard')
  }
}

check('Postgres migration URL', /^postgres(ql)?:\/\//.test(env.DATABASE_URL || ''), 'DATABASE_URL must be a Postgres URI from Supabase Database settings, not the HTTPS project URL')
check('Netlify SPA redirect', existsSync('public/_redirects') && readFileSync('public/_redirects', 'utf8').includes('/index.html'), 'Add public/_redirects')

if (failed) process.exitCode = 1
