import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const env = { ...process.env }
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !env[match[1]]) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
  }
}

if (!env.DATABASE_URL) {
  console.error('Set DATABASE_URL in .env before running CAT database tests.')
  process.exit(1)
}

const connection = new URL(env.DATABASE_URL)
const result = spawnSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-f', 'tests/cat_rls.sql'], {
  encoding: 'utf8',
  timeout: 30_000,
  env: {
    ...process.env,
    PGHOST: connection.hostname,
    PGPORT: connection.port || '5432',
    PGUSER: decodeURIComponent(connection.username),
    PGPASSWORD: decodeURIComponent(connection.password),
    PGDATABASE: decodeURIComponent(connection.pathname.slice(1)),
    PGSSLMODE: connection.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '10',
  },
})

const checks = ['topics_visible=true', 'non_admin=true', 'image_bucket=true', 'image_admin_policy=true', 'non_admin_import=true',
  'non_admin_image=true', 'attempt_private=true', 'response_private=true', 'admin_member=true',
  'review_owner=true', 'lesson_owner=true', 'review_private=true',
  'non_owner_cannot_discard=true', 'owner_can_discard=true', 'discard_cascades_responses=true',
  'admin_image=true', 'import_atomic=true', 'import_linked=true']
const output = result.stdout || ''
if (result.status !== 0 || checks.some((check) => !output.includes(check))) {
  console.error('CAT database checks failed.')
  console.error(result.stderr?.trim() || output.trim() || result.error?.message || 'Unknown error')
  process.exit(1)
}

console.log('CAT database checks passed: taxonomy, constraints, admin import, atomic writes, image bucket, and private attempts/responses.')
