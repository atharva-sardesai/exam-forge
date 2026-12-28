import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { lookup } from 'node:dns/promises'

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
    }
  }
}

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  console.error('DATABASE_URL is missing. Add the Supabase Postgres connection string, not VITE_SUPABASE_URL, to .env.')
  process.exit(1)
}

if (databaseUrl.startsWith('https://')) {
  console.error('DATABASE_URL must start with postgresql://. The https:// Supabase project URL belongs in VITE_SUPABASE_URL.')
  process.exit(1)
}

if (databaseUrl.includes('REGION') || databaseUrl.includes('<') || databaseUrl.includes('>')) {
  console.error('DATABASE_URL still contains a placeholder. Replace REGION and any <...> text with the exact connection string from Supabase Project Settings > Database.')
  process.exit(1)
}

let connection
try {
  connection = new URL(databaseUrl)
  if (!['postgres:', 'postgresql:'].includes(connection.protocol)) throw new Error('Invalid protocol')
} catch {
  console.error('DATABASE_URL is not a valid Postgres URL. It should look like postgresql://user:password@host:port/postgres')
  process.exit(1)
}

const host = connection.hostname
if (/^[a-z]+-[a-z]+-\d+\.pooler\.supabase\.com$/.test(host)) {
  console.error(`DATABASE_URL host "${host}" is only a region, not a full Supabase pooler hostname.`)
  console.error('Copy the complete URI from Supabase Project Settings > Database > Connection string. Pooler hosts usually look like aws-0-REGION.pooler.supabase.com, and direct hosts look like db.PROJECT_REF.supabase.co.')
  process.exit(1)
}

try {
  await lookup(host)
} catch {
  console.error(`DATABASE_URL host "${host}" could not be resolved by DNS.`)
  console.error('Copy the complete Postgres URI from Supabase Project Settings > Database > Connection string. Do not manually assemble it from the project URL or region.')
  process.exit(1)
}

const migrationDirectory = 'supabase/migrations'
const available = readdirSync(migrationDirectory).filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name))
const requested = process.argv[2] || '001_schema_rls.sql'
const filename = requested.replace(/^supabase\/migrations\//, '')
if (!available.includes(filename)) {
  console.error(`Unknown migration "${requested}". Available: ${available.join(', ')}`)
  process.exit(1)
}

const child = spawn('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-1', '-f', `${migrationDirectory}/${filename}`], {
  stdio: ['inherit', 'inherit', 'pipe'],
  env: {
    ...process.env,
    PGHOST: host,
    PGPORT: connection.port || '5432',
    PGUSER: decodeURIComponent(connection.username),
    PGPASSWORD: decodeURIComponent(connection.password),
    PGDATABASE: decodeURIComponent(connection.pathname.slice(1)),
    PGSSLMODE: connection.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '10',
  },
})

let stderr = ''
child.stderr.on('data', (chunk) => {
  const text = chunk.toString()
  stderr += text
  process.stderr.write(text)
})

child.on('error', (error) => {
  console.error(`Could not start psql: ${error.message}`)
  process.exit(1)
})

child.on('exit', (code) => {
  if (code !== 0 && /tenant\/user .* not found/i.test(stderr)) {
    console.error('\nSupabase rejected the pooler tenant/user.')
    console.error('This usually means DATABASE_URL was manually assembled with the wrong pooler host/region, even if the project ref in the username looks right.')
    console.error('Fix: Supabase Dashboard > Project Settings > Database > Connection string > URI, then copy the full string exactly.')
    console.error('Do not substitute only the region. The host, username, port, and project ref must match the exact URI Supabase provides.')
    console.error('You can also try the direct connection string host: db.PROJECT_REF.supabase.co on port 5432.')
  }
  process.exit(code ?? 1)
})
