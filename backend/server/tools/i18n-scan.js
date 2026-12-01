#!/usr/bin/env node
/* Copy audit for the language system.
 *
 *   node i18n-scan.js                     report, exit 1 when a page string has no entry
 *   node i18n-scan.js --json out.json     also write the report
 *   node i18n-scan.js --write tr.json     merge translations into home/i18n.js
 *
 * It fetches the public pages, pulls every piece of visible copy out of the mark-up
 * (text nodes + alt / aria-label / title / placeholder), works out which language each
 * string is written in, and compares that with the dictionary in home/i18n.js.
 *
 * The site's dictionary is keyed by the English source, so:
 *   en string with no entry      -> needs zh + ar          (the usual case)
 *   zh / ar string in the page   -> content typed in that language; it cannot be keyed
 *                                   by English, so it is reported, never auto-written
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..', '..')   /* tools -> server -> backend -> repo */
const I18N = path.join(ROOT, 'home', 'i18n.js')
const BASE = process.env.NCL_BASE || 'https://nclzs.com'

const PAGES = [
  { name: 'home', url: '/' },
  { name: 'products', url: '/collection.html' },
  { name: 'projects', url: '/projects.html' },
]

const SKIP_TEXT = new Set(['EN', '中文', 'العربية', 'Language'])

/* ── extracting the copy ─────────────────────────────────────────────────── */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

function decode(text) {
  return text
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (m, k) => ENTITIES[k])
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
}

function copyFromHtml(html) {
  const out = new Set()
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')

  /* attributes that carry user-facing copy */
  for (const m of body.matchAll(/\b(?:alt|aria-label|title|placeholder)\s*=\s*"([^"]+)"/gi)) {
    const text = decode(m[1]).replace(/\s+/g, ' ').trim()
    if (text) out.add(text)
  }

  const stripped = body.replace(/<[^>]+>/g, '\u0000')
  for (const raw of stripped.split('\u0000')) {
    const text = decode(raw).replace(/\s+/g, ' ').trim()
    if (text.length > 1) out.add(text)
  }
  return out
}

/* ── which language is this string in? ───────────────────────────────────── */
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/
const ARABIC = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/
const LATIN = /[A-Za-z]/

function detect(text) {
  const hasCjk = CJK.test(text)
  const hasArabic = ARABIC.test(text)
  const hasLatin = LATIN.test(text)
  if (hasArabic && !hasCjk) return 'ar'
  if (hasCjk && !hasArabic) return 'zh'
  if (hasArabic && hasCjk) return 'mixed'
  if (hasLatin) return 'en'
  return 'other'
}

/* ── what is content and what is UI copy ─────────────────────────────────── */
/* Everything the API sends is authored content: product models, sizes, alt text, group
   titles, project names. Those strings are translated only when an exact dictionary entry
   happens to exist, so they must never be reported as "missing copy". */
function collectDataStrings(value, out) {
  if (typeof value === 'string') {
    if (value.trim().length > 2) out.push(value.trim())
  } else if (Array.isArray(value)) {
    for (const item of value) collectDataStrings(item, out)
  } else if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key === 'href' || key === 'image' || key === 'poster') continue
      collectDataStrings(value[key], out)
    }
  }
  return out
}

async function readContentStrings() {
  try {
    const res = await fetch(BASE + '/api/site', { headers: { 'user-agent': 'ncl-i18n-audit' } })
    const data = await res.json()
    return collectDataStrings(data, [])
  } catch (err) {
    console.warn('could not read /api/site, treating every string as UI copy:', err.message || err)
    return []
  }
}

function isContent(text, dataStrings) {
  for (const value of dataStrings) {
    if (value === text) return true
    if (value.length >= 8 && text.includes(value)) return true
  }
  return false
}

/* ── the dictionary as it stands ─────────────────────────────────────────── */
function readDictionary() {
  const src = fs.readFileSync(I18N, 'utf8')
  const map = new Map()
  for (const m of src.matchAll(/^\s*'((?:[^'\\]|\\.)*)'\s*:\s*\[\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*\]/gm)) {
    map.set(m[1], m[2])
  }
  return map
}

function unescapeJs(s) {
  return s.replace(/\\'/g, "'").replace(/\\\\/g, '\\')
}

/* ── run ────────────────────────────────────────────────────────────────── */
async function main() {
  const dict = readDictionary()
  for (const key of dict.keys()) dict.set(unescapeJs(key), dict.get(key))

  const report = { base: BASE, generatedAt: new Date().toISOString(), dictionarySize: dict.size, pages: [], missing: [], foreign: [], content: 0 }
  const dataStrings = await readContentStrings()

  for (const page of PAGES) {
    let html = ''
    try {
      const res = await fetch(BASE + page.url, { headers: { 'user-agent': 'ncl-i18n-audit' } })
      html = await res.text()
    } catch (err) {
      report.pages.push({ name: page.name, url: page.url, error: String(err.message || err) })
      continue
    }
    const strings = [...copyFromHtml(html)].filter((s) => !SKIP_TEXT.has(s))
    const missing = []
    const foreign = []
    let contentCount = 0
    for (const text of strings) {
      const lang = detect(text)
      if (lang === 'en') {
        if (isContent(text, dataStrings)) { contentCount++ ; report.content++ ; continue }
        if (!dict.has(text)) missing.push(text)
      } else if (lang === 'zh' || lang === 'ar') {
        foreign.push({ text, lang })
      }
    }
    report.pages.push({ name: page.name, url: page.url, strings: strings.length, content: contentCount, missing: missing.length, foreign: foreign.length })
    for (const text of missing) {
      if (!report.missing.includes(text)) report.missing.push(text)
    }
    for (const row of foreign) {
      if (!report.foreign.some((f) => f.text === row.text)) report.foreign.push({ ...row, page: page.name })
    }
  }

  const args = process.argv.slice(2)
  const jsonAt = args.indexOf('--json')
  if (jsonAt >= 0 && args[jsonAt + 1]) {
    fs.writeFileSync(args[jsonAt + 1], JSON.stringify(report, null, 2))
    console.log('report written to', args[jsonAt + 1])
  }

  console.log(`dictionary: ${dict.size} entries`)
  for (const page of report.pages) {
    if (page.error) console.log(`  ${page.name.padEnd(9)} ERROR ${page.error}`)
    else console.log(`  ${page.name.padEnd(9)} ${page.strings} strings · ${page.content} content (skipped) · ${page.missing} untranslated UI · ${page.foreign} written in zh/ar`)
  }
  if (report.missing.length) {
    console.log(`\n${report.missing.length} English string(s) need a dictionary entry:`)
    for (const text of report.missing) console.log('  · ' + text.slice(0, 120))
  }
  if (report.foreign.length) {
    console.log(`\n${report.foreign.length} string(s) are already zh/ar (content, not UI copy):`)
    for (const row of report.foreign.slice(0, 10)) console.log(`  ${row.lang} · ${row.text.slice(0, 80)}`)
  }

  const writeAt = args.indexOf('--write')
  if (writeAt >= 0 && args[writeAt + 1]) {
    const extra = JSON.parse(fs.readFileSync(args[writeAt + 1], 'utf8'))
    writeGenerated(extra)
  }

  process.exit(report.missing.length ? 1 : 0)
}

/* merge { 'source': ['zh', 'ar'] } into the generated block of home/i18n.js */
function writeGenerated(entries) {
  let src = fs.readFileSync(I18N, 'utf8')
  const order = Object.keys(entries)
  const body = order.map((k) => `    ${JSON.stringify(k)}: [${JSON.stringify(entries[k][0])}, ${JSON.stringify(entries[k][1])}],`).join('\n')
  const block = `  /* ── generated by tools/i18n-scan.js --write; this block is machine owned ── */\n` +
    `  var GENERATED = {\n${body}\n  }\n` +
    `  for (var gk in GENERATED) { if (!T[gk]) T[gk] = GENERATED[gk] }\n\n`

  const start = src.indexOf('  /* ── generated by tools/i18n-scan.js')
  if (start >= 0) {
    const end = src.indexOf("if (document.readyState === 'loading')", start)
    src = src.slice(0, start) + block + src.slice(end)
  } else {
    const anchor = src.indexOf("  if (document.readyState === 'loading')")
    if (anchor < 0) throw new Error('could not find the boot call in i18n.js')
    src = src.slice(0, anchor) + block + src.slice(anchor)
  }
  fs.writeFileSync(I18N, src)
  console.log(`\nwrote ${order.length} generated entries into home/i18n.js`)
}

main().catch((err) => { console.error(err); process.exit(2) })
