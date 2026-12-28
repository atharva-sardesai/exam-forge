import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { attachCatFigure, mergeCatParts, partTitle, planCatFigures, remainingCatMarkers } from '../src/cat/bulkImport.js'
import { loadCatPages } from '../src/cat/data.js'
import { validateCatImport } from '../src/cat/import.js'

for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, '')
  }
}

function optionsFrom(args) {
  const options = { apply: false, replace: false, force: false, reserve: new Set(), path: '' }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]
    if (arg === '--apply') options.apply = true
    else if (arg === '--replace') options.replace = true
    else if (arg === '--force') options.force = true
    else if (arg === '--reserve' && args[index + 1]) options.reserve.add(args[++index])
    else if (arg.startsWith('--') || options.path) throw new Error(`Unexpected argument: ${arg}`)
    else options.path = arg
  }
  if (!options.path) throw new Error('Usage: npm run cat:import -- "CAT JSONs" [--apply] [--replace] [--force] [--reserve "Paper title"]')
  if (options.force && !options.replace) throw new Error('--force requires --replace')
  return options
}

function collectFiles(target) {
  const path = resolve(target)
  if (!existsSync(path)) throw new Error(`Path does not exist: ${path}`)
  if (statSync(path).isFile()) {
    if (extname(path).toLowerCase() !== '.json') throw new Error('Choose a .json file or a folder of .json files')
    return { root: dirname(path), files: [path] }
  }
  if (!statSync(path).isDirectory()) throw new Error('Choose a file or directory')
  const files = readdirSync(path, { withFileTypes: true }).filter((item) => item.isFile() && extname(item.name).toLowerCase() === '.json')
    .map((item) => join(path, item.name)).sort()
  if (!files.length) throw new Error('No top-level .json files found')
  return { root: path, files }
}

function readGroups(files) {
  const groups = new Map()
  const failures = []
  for (const file of files) {
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'))
      const title = partTitle(data?.paper?.title).base || `? ${basename(file)}`
      if (!groups.has(title)) groups.set(title, [])
      groups.get(title).push({ file: basename(file), path: file, data })
    } catch (cause) {
      failures.push({ file: basename(file), title: 'Unknown', sections: '-', stimuli: '-', figures: '-', status: `failed: Invalid JSON: ${cause.message}` })
    }
  }
  return { groups, failures }
}

function sectionCounts(questions) {
  return ['VARC', 'DILR', 'QA'].map((section) => `${section} ${questions.filter((item) => item.section === section).length}`).join(', ')
}

function figureFiles(root, title) {
  if (title.includes('/') || title.includes('\\') || title === '.' || title === '..') throw new Error('Paper title cannot be used as a figure folder name')
  const directory = join(root, 'figures', title)
  if (!existsSync(directory)) return { directory: null, files: [] }
  if (!statSync(directory).isDirectory()) throw new Error('Figure path is not a directory')
  return { directory, files: readdirSync(directory, { withFileTypes: true })
    .filter((item) => item.isFile() && !item.name.startsWith('.')).map((item) => item.name).sort() }
}

function archiveDestinations(root, parts, figureDirectory, title) {
  const archive = join(root, 'imported')
  const destinations = parts.map((part) => ({ from: part.path, to: join(archive, part.file) }))
  if (figureDirectory) destinations.push({ from: figureDirectory, to: join(archive, 'figures', title) })
  for (const item of destinations) if (existsSync(item.to)) throw new Error(`Archive destination already exists: ${item.to}`)
  return destinations
}

function moveImported(destinations) {
  for (const item of destinations) {
    mkdirSync(dirname(item.to), { recursive: true })
    renameSync(item.from, item.to)
  }
}

function imagePath(paperId, attachment) {
  const extension = extname(attachment.file).toLowerCase()
  return `${paperId}/${attachment.section}-Q${attachment.from}${attachment.to > attachment.from ? `-${attachment.to}` : ''}${extension}`
}

async function cleanupUploads(client, paths) {
  if (!paths.length) return ''
  const { error } = await client.storage.from('cat-figures').remove(paths)
  return error ? `Storage cleanup failed: ${error.message}` : ''
}

async function cleanupReplacedFigures(client, oldId) {
  if (!oldId) return ''
  const { data, error } = await client.storage.from('cat-figures').list(oldId, { limit: 1000 })
  if (error) return `Old figure listing failed: ${error.message}`
  return cleanupUploads(client, (data || []).filter((item) => item.name && item.id).map((item) => `${oldId}/${item.name}`))
}

async function run() {
  const options = optionsFrom(process.argv.slice(2))
  const { root, files } = collectFiles(options.path)
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!url || !secret) throw new Error('Set VITE_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local, .env, or the environment')
  const client = createClient(url, secret, { auth: { persistSession: false } })
  const existing = await loadCatPages(() => client.from('cat_papers').select('id,title,reserve_for_mocks').order('id'))
  const byTitle = new Map(existing.map((item) => [item.title.trim().toLowerCase(), item]))
  const titleCounts = new Map()
  for (const item of existing) {
    const key = item.title.trim().toLowerCase()
    titleCounts.set(key, (titleCounts.get(key) || 0) + 1)
  }
  const { groups, failures } = readGroups(files)
  const missingReservations = [...options.reserve].filter((title) => !groups.has(title))
  if (missingReservations.length) throw new Error(`--reserve title not found in input: ${missingReservations.join(', ')}`)
  const report = [...failures]
  const unmatched = []
  const matched = []
  const markers = []
  let failed = failures.length > 0
  console.log(options.apply ? 'CAT bulk import: APPLY' : 'CAT bulk import: DRY RUN (no writes)')

  for (const [title, parts] of groups) {
    const names = parts.map((part) => part.file).join(', ')
    const row = { file: names, title, sections: '-', stimuli: '-', figures: '-', status: '' }
    report.push(row)
    try {
      const raw = mergeCatParts(parts)
      const { value, errors } = validateCatImport(raw)
      if (errors.length) throw new Error(errors.map((item) => `${item.path}: ${item.message}`).join('; '))
      row.sections = sectionCounts(value.questions)
      row.stimuli = value.stimuli.length
      if ((titleCounts.get(title.toLowerCase()) || 0) > 1) throw new Error('Multiple existing papers have this title; resolve duplicates before bulk import')
      const previous = byTitle.get(title.toLowerCase())
      if (previous && !options.replace) {
        row.figures = 0
        if (options.apply && options.reserve.has(title) && !previous.reserve_for_mocks) {
          const { error } = await client.from('cat_papers').update({ reserve_for_mocks: true }).eq('id', previous.id)
          if (error) throw error
        }
        row.status = `skipped: already imported${options.apply && options.reserve.has(title) ? '; reserved' : ''}`
        continue
      }
      const { directory, files: images } = figureFiles(root, title)
      const plan = planCatFigures(value, images)
      row.figures = plan.attachments.length
      for (const attachment of plan.attachments) matched.push({ paper: title, image: attachment.file,
        destination: `${attachment.targetType} ${attachment.section} Q${attachment.from}${attachment.to > attachment.from ? `-${attachment.to}` : ''}` })
      for (const image of plan.unmatched) unmatched.push({ paper: title, ...image })
      const preview = structuredClone(value)
      for (const attachment of plan.attachments) attachCatFigure(preview, attachment, 'https://dry-run.invalid/figure')
      for (const marker of remainingCatMarkers(preview)) markers.push({ paper: title, ...marker })
      if (plan.unmatched.length) throw new Error(`${plan.unmatched.length} figure(s) did not match; rename them before importing`)
      if (!options.apply) {
        row.status = previous ? 'ready: replace requested (attempts checked on apply)' : 'ready: dry run'
        continue
      }
      const archived = archiveDestinations(root, parts, directory, title)
      const paperId = randomUUID()
      const payload = structuredClone(value)
      payload.paper.id = paperId
      if (options.reserve.has(title)) payload.paper.reserve_for_mocks = true
      const uploaded = []
      let preserveUploads = false
      try {
        for (const attachment of plan.attachments) {
          const path = imagePath(paperId, attachment)
          uploaded.push(path)
          const { error: uploadError } = await client.storage.from('cat-figures').upload(path,
            readFileSync(join(directory, attachment.file)), {
              contentType: /\.png$/i.test(attachment.file) ? 'image/png' : 'image/jpeg', upsert: false,
            })
          if (uploadError) throw new Error(`${attachment.file}: ${uploadError.message}`)
          const publicUrl = client.storage.from('cat-figures').getPublicUrl(path).data.publicUrl
          attachCatFigure(payload, attachment, publicUrl)
        }
        let { data, error: importError } = await client.rpc('bulk_import_cat_paper', {
          payload, replace_existing: options.replace, force_replace: options.force,
        })
        if (importError) {
          const { data: committed, error: lookupError } = await client.from('cat_papers').select('id').eq('id', paperId).maybeSingle()
          if (lookupError) {
            preserveUploads = true
            throw new Error(`${importError.message}; database outcome could not be checked, so uploaded figures were left for review`)
          }
          if (!committed) throw importError
          data = { status: 'imported', id: paperId, replaced_id: previous?.id || null }
        }
        if (data.status === 'skipped') {
          const warning = await cleanupUploads(client, uploaded)
          row.status = `skipped: already imported${warning ? `; ${warning}` : ''}`
          if (warning) failed = true
          continue
        }
        byTitle.set(title.toLowerCase(), { id: data.id, title, reserve_for_mocks: payload.paper.reserve_for_mocks })
        titleCounts.set(title.toLowerCase(), 1)
        const warning = await cleanupReplacedFigures(client, data.replaced_id)
        try { moveImported(archived) }
        catch (cause) { row.status = `imported, but archive failed: ${cause.message}`; failed = true; continue }
        row.status = warning ? `imported; ${warning}` : 'imported'
        if (warning) failed = true
      } catch (cause) {
        const warning = preserveUploads ? '' : await cleanupUploads(client, uploaded)
        throw new Error(`${cause.message}${warning ? `; ${warning}` : ''}`)
      }
    } catch (cause) {
      row.status = `failed: ${cause.message}`
      failed = true
    }
  }

  console.table(report)
  if (matched.length) { console.log('Matched figure destinations:'); console.table(matched) }
  if (unmatched.length) { console.log('Unmatched images:'); console.table(unmatched) }
  if (markers.length) { console.log('Remaining [FIGURE NEEDED] / [UNREADABLE] markers:'); console.table(markers) }
  if (failed) process.exitCode = 1
}

run().catch((error) => { console.error(error.message); process.exitCode = 1 })
