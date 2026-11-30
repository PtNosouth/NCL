#!/usr/bin/env node
/* Maintenance CLI for the SQLite store.
 *
 *   node db-cli.js stats            row counts + integrity check
 *   node db-cli.js import           content.json + users.json → ncl.db (refuses if not empty)
 *   node db-cli.js import --force   replace whatever is in the database
 *   node db-cli.js export <file>    dump the database back to a content.json-shaped file
 *   node db-cli.js backup [dir]     consistent copy of ncl.db (VACUUM INTO, service can keep running)
 *
 * NCL_DATA selects the data folder (default /var/www/ncl-data).
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const DATA = process.env.NCL_DATA || '/var/www/ncl-data'
const DB_FILE = path.join(DATA, 'ncl.db')
const CONTENT = path.join(DATA, 'content.json')
const USERS = path.join(DATA, 'users.json')

const store = require('./db')

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return fallback }
}

function usage() {
  console.log(`usage: node db-cli.js <stats|import [--force]|export <file>|backup [dir]>

  NCL_DATA=${DATA}
  db=${DB_FILE}`)
  process.exit(1)
}

const cmd = process.argv[2] || 'stats'
const db = store.open(DB_FILE)

if (cmd === 'stats') {
  const st = store.stats(db)
  const size = fs.existsSync(DB_FILE) ? (fs.statSync(DB_FILE).size / 1024).toFixed(1) + ' KB' : 'missing'
  console.log(`database : ${DB_FILE} (${size})`)
  console.log('rows     :', Object.entries(st).filter(([k]) => !['quick_check', 'journal_mode'].includes(k))
    .map(([k, v]) => `${k}=${v}`).join(' '))
  console.log(`integrity: quick_check=${st.quick_check} · journal_mode=${st.journal_mode}`)
  process.exit(st.quick_check === 'ok' ? 0 : 1)
}

if (cmd === 'import') {
  const force = process.argv.includes('--force')
  if (!store.isEmpty(db) && !force) {
    console.error('the database is not empty; pass --force to replace it')
    process.exit(2)
  }
  const content = readJSON(CONTENT, null)
  if (!content) {
    console.error('no content.json to import at', CONTENT)
    process.exit(2)
  }
  content.updatedAt = content.updatedAt || new Date().toISOString()
  store.replaceAll(db, content)

  const users = readJSON(USERS, [])
  if (users.length) store.replaceUsers(db, users)

  const st = store.stats(db)
  console.log('imported:',
    `projects=${st.projects} groups=${st.groups} products=${st.products}`,
    `product_groups=${st.product_groups} patents=${st.patents}`,
    `craft_plates=${st.craft_plates} footer_columns=${st.footer_columns} users=${st.users}`)
  console.log('integrity:', st.quick_check)
  process.exit(0)
}

if (cmd === 'backup') {
  const dir = process.argv[3] || path.join(DATA, 'backups')
  fs.mkdirSync(dir, { recursive: true })
  const name = 'ncl-' + new Date().toISOString().replace(/[:.]/g, '-') + '.db'
  const out = path.join(dir, name)
  /* VACUUM INTO writes a single consistent file, including data still in the WAL */
  db.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`)
  console.log('backup:', out, '(' + (fs.statSync(out).size / 1024).toFixed(1) + ' KB)')
  const keep = (n) => {
    const files = fs.readdirSync(dir).filter((f) => /^ncl-.*\.db$/.test(f)).sort()
    for (const old of files.slice(0, Math.max(0, files.length - n))) fs.unlinkSync(path.join(dir, old))
  }
  keep(10)
  process.exit(0)
}

if (cmd === 'export') {
  const out = process.argv[3]
  if (!out) usage()
  const content = store.readAll(db)
  fs.writeFileSync(out, JSON.stringify(content, null, 2))
  const users = store.readUsers(db)
  if (users.length) {
    fs.writeFileSync(path.join(path.dirname(out), 'users.json'), JSON.stringify(users, null, 2))
  }
  console.log('exported', out)
  process.exit(0)
}

usage()
