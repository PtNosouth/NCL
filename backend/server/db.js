/* SQLite storage for the NCL content API.
 *
 * Node 22 ships `node:sqlite` (still flagged experimental upstream), so the project stays
 * dependency-free: no daemon, no npm package, one database file on disk.
 *
 *   ncl.db            the database (WAL mode, foreign keys on, synchronous=FULL)
 *   ncl.db-wal/shm    write-ahead log while the service runs
 *
 * The schema is normalised: products and groups are joined through `product_groups`, the
 * craft section has its own rows, the footer is columns + items + base line. The API layer
 * still works with one plain object, so reads build it from the tables and writes replace
 * the tables inside a single transaction (all-or-nothing).
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

let DatabaseSync = null
try {
  DatabaseSync = require('node:sqlite').DatabaseSync
} catch (err) {
  console.error('[db] node:sqlite is not available:', err && err.message)
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS cover (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  title_lines TEXT,
  sub         TEXT,
  cta         TEXT,
  eyebrow     TEXT,
  video_1080  TEXT,
  video_720   TEXT,
  poster      TEXT
);

CREATE TABLE IF NOT EXISTS projects (
  id            TEXT PRIMARY KEY,
  name          TEXT,
  line          TEXT,
  image         TEXT,
  alt           TEXT,
  displayed     INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT
);

CREATE TABLE IF NOT EXISTS groups (
  id     TEXT PRIMARY KEY,
  anchor TEXT,
  title  TEXT,
  note   TEXT,
  sort   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id            TEXT PRIMARY KEY,
  model         TEXT,
  spec          TEXT,
  image         TEXT,
  alt           TEXT,
  displayed     INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT
);

CREATE TABLE IF NOT EXISTS product_groups (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  sort       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, group_id)
);

CREATE TABLE IF NOT EXISTS product_variants (
  id         TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size       TEXT,
  diameter   TEXT,
  height     TEXT,
  lamps      TEXT,
  sort       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS variant_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  src        TEXT,
  medium     TEXT,
  large      TEXT,
  alt        TEXT,
  sort       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS patents (
  id            TEXT PRIMARY KEY,
  title         TEXT,
  meta          TEXT,
  image         TEXT,
  alt           TEXT,
  displayed     INTEGER NOT NULL DEFAULT 1,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT
);

CREATE TABLE IF NOT EXISTS craft (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  eyebrow_lead    TEXT,
  eyebrow_items   TEXT,
  title_lines     TEXT,
  close_label     TEXT,
  close_title     TEXT,
  close_body      TEXT,
  close_image     TEXT,
  close_alt       TEXT,
  close_parallax  REAL,
  close_cta_label TEXT,
  close_cta_href  TEXT
);

CREATE TABLE IF NOT EXISTS craft_plates (
  id          TEXT PRIMARY KEY,
  sort        INTEGER NOT NULL DEFAULT 0,
  layout      TEXT,
  label       TEXT,
  title_lines TEXT,
  body        TEXT,
  image       TEXT,
  alt         TEXT,
  parallax    REAL
);

CREATE TABLE IF NOT EXISTS footer (
  id    INTEGER PRIMARY KEY CHECK (id = 1),
  brand TEXT
);

CREATE TABLE IF NOT EXISTS footer_columns (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  sort  INTEGER NOT NULL DEFAULT 0,
  kind  TEXT,
  title TEXT
);

CREATE TABLE IF NOT EXISTS footer_items (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  column_id INTEGER NOT NULL REFERENCES footer_columns(id) ON DELETE CASCADE,
  sort      INTEGER NOT NULL DEFAULT 0,
  label     TEXT,
  href      TEXT,
  kind      TEXT,
  name      TEXT,
  note      TEXT,
  aria      TEXT,
  text      TEXT
);

CREATE TABLE IF NOT EXISTS footer_base (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  sort INTEGER NOT NULL DEFAULT 0,
  text TEXT,
  href TEXT
);

CREATE TABLE IF NOT EXISTS users (
  email               TEXT PRIMARY KEY,
  password            TEXT NOT NULL,
  added_at            TEXT,
  password_changed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_projects_order ON projects (displayed, display_order);
CREATE INDEX IF NOT EXISTS idx_patents_order  ON patents  (displayed, display_order);
CREATE INDEX IF NOT EXISTS idx_products_order ON products (displayed, display_order);
CREATE INDEX IF NOT EXISTS idx_pg_group       ON product_groups (group_id);
CREATE INDEX IF NOT EXISTS idx_variants       ON product_variants (product_id, sort);
CREATE INDEX IF NOT EXISTS idx_variant_images ON variant_images (variant_id, sort);
CREATE INDEX IF NOT EXISTS idx_footer_items   ON footer_items (column_id, sort);
CREATE INDEX IF NOT EXISTS idx_plates_sort    ON craft_plates (sort);
`

const parseJSON = (value, fallback) => {
  try { return JSON.parse(value) } catch { return fallback }
}
const toJSON = (value) => JSON.stringify(value == null ? [] : value)

/* CREATE TABLE IF NOT EXISTS does not add columns to a table that already exists */
function ensureColumns(db) {
  const cols = db.prepare('PRAGMA table_info(product_variants)').all().map((c) => c.name)
  for (const [name, type] of [['diameter', 'TEXT'], ['height', 'TEXT']]) {
    if (!cols.includes(name)) {
      db.exec('ALTER TABLE product_variants ADD COLUMN ' + name + ' ' + type)
      console.log('[db] added product_variants.' + name)
    }
  }
  const imageCols = db.prepare('PRAGMA table_info(variant_images)').all().map((c) => c.name)
  for (const name of ['medium', 'large']) {
    if (!imageCols.includes(name)) {
      db.exec('ALTER TABLE variant_images ADD COLUMN ' + name + ' TEXT')
      console.log('[db] added variant_images.' + name)
    }
  }
}

function open(dbFile) {
  if (!DatabaseSync) {
    throw new Error('node:sqlite is unavailable; this build of Node is ' + process.version + ' (need >= 22.5)')
  }
  fs.mkdirSync(path.dirname(dbFile), { recursive: true })
  const db = new DatabaseSync(dbFile)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = FULL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(SCHEMA)
  ensureColumns(db)
  return db
}

/* ── read ────────────────────────────────────────────────────────────── */
function isEmpty(db) {
  const meta = db.prepare('SELECT COUNT(*) AS n FROM meta').get().n
  const projects = db.prepare('SELECT COUNT(*) AS n FROM projects').get().n
  return meta === 0 && projects === 0
}

function readMeta(db) {
  const out = {}
  for (const row of db.prepare('SELECT key, value FROM meta').all()) out[row.key] = row.value
  return out
}

function readAll(db) {
  const meta = readMeta(db)

  const coverRow = db.prepare('SELECT * FROM cover WHERE id = 1').get()
  const cover = coverRow
    ? {
        titleLines: parseJSON(coverRow.title_lines, []),
        sub: coverRow.sub || '',
        cta: coverRow.cta || '',
        eyebrow: coverRow.eyebrow || '',
        video: {
          1080: coverRow.video_1080 || '',
          720: coverRow.video_720 || '',
          poster: coverRow.poster || '',
        },
      }
    : null

  const projects = db.prepare('SELECT * FROM projects ORDER BY display_order, created_at').all().map((r) => ({
    id: r.id, name: r.name || '', line: r.line || '', image: r.image || '', alt: r.alt || '',
    displayed: !!r.displayed, displayOrder: r.display_order, createdAt: r.created_at || '',
  }))

  const groups = db.prepare('SELECT * FROM groups ORDER BY sort, title').all().map((r) => ({
    id: r.id, anchor: r.anchor || r.id, title: r.title || '', note: r.note || '',
  }))

  const byProduct = new Map()
  for (const link of db.prepare('SELECT * FROM product_groups ORDER BY product_id, sort').all()) {
    if (!byProduct.has(link.product_id)) byProduct.set(link.product_id, [])
    byProduct.get(link.product_id).push(link.group_id)
  }

  /* one product = one model; every size / lamp count pair is a variant with its images */
  const variantsByProduct = new Map()
  for (const v of db.prepare('SELECT * FROM product_variants ORDER BY product_id, sort').all()) {
    if (!variantsByProduct.has(v.product_id)) variantsByProduct.set(v.product_id, [])
    variantsByProduct.get(v.product_id).push({
      id: v.id,
      size: v.size || '',
      diameter: v.diameter || '',
      height: v.height || '',
      lamps: v.lamps || '',
      images: [],
    })
  }
  for (const img of db.prepare('SELECT * FROM variant_images ORDER BY variant_id, sort').all()) {
    for (const list of variantsByProduct.values()) {
      const hit = list.find((v) => v.id === img.variant_id)
      if (hit) { hit.images.push({ src: img.src || '', medium: img.medium || '', large: img.large || '', alt: img.alt || '' }); break }
    }
  }

  const products = db.prepare('SELECT * FROM products ORDER BY display_order, created_at').all().map((r) => {
    const ids = byProduct.get(r.id) || []
    return {
      id: r.id, model: r.model || '', spec: r.spec || '', image: r.image || '', alt: r.alt || '',
      groupIds: ids, groupId: ids[0] || '',
      variants: variantsByProduct.get(r.id) || [],
      displayed: !!r.displayed, displayOrder: r.display_order, createdAt: r.created_at || '',
    }
  })

  const patents = db.prepare('SELECT * FROM patents ORDER BY display_order, created_at').all().map((r) => ({
    id: r.id, title: r.title || '', meta: r.meta || '', image: r.image || '', alt: r.alt || '',
    displayed: !!r.displayed, displayOrder: r.display_order, createdAt: r.created_at || '',
  }))

  const craftRow = db.prepare('SELECT * FROM craft WHERE id = 1').get()
  let craft = null
  if (craftRow) {
    craft = {
      eyebrow: { lead: craftRow.eyebrow_lead || '', items: craftRow.eyebrow_items || '' },
      title: parseJSON(craftRow.title_lines, []),
      plates: db.prepare('SELECT * FROM craft_plates ORDER BY sort').all().map((r) => ({
        id: r.id,
        layout: r.layout === 'media-right' ? 'media-right' : 'media-left',
        label: r.label || '',
        title: parseJSON(r.title_lines, []),
        body: r.body || '',
        image: r.image || '',
        alt: r.alt || '',
        parallax: Number(r.parallax) || 0,
      })),
      close: {
        label: craftRow.close_label || '',
        title: parseJSON(craftRow.close_title, []),
        body: craftRow.close_body || '',
        image: craftRow.close_image || '',
        alt: craftRow.close_alt || '',
        parallax: Number(craftRow.close_parallax) || 0,
        cta: { label: craftRow.close_cta_label || '', href: craftRow.close_cta_href || '' },
      },
    }
  }

  const footerRow = db.prepare('SELECT * FROM footer WHERE id = 1').get()
  let footer = null
  if (footerRow) {
    const items = db.prepare('SELECT * FROM footer_items ORDER BY column_id, sort, id').all()
    footer = {
      brand: footerRow.brand || '',
      columns: db.prepare('SELECT * FROM footer_columns ORDER BY sort, id').all().map((c) => {
        const mine = items.filter((i) => i.column_id === c.id)
        if (c.kind === 'socials') {
          return {
            title: c.title || '',
            socials: mine.map((i) => ({
              kind: i.kind || 'link', href: i.href || '', aria: i.aria || '', name: i.name || '', note: i.note || '',
            })),
          }
        }
        if (c.kind === 'lines') return { title: c.title || '', lines: mine.map((i) => i.text || '') }
        return { title: c.title || '', links: mine.map((i) => ({ label: i.label || '', href: i.href || '' })) }
      }),
      base: db.prepare('SELECT * FROM footer_base ORDER BY sort, id').all().map((b) => ({
        text: b.text || '', href: b.href || '',
      })),
    }
  }

  return {
    version: Number(meta.version) || 1,
    cover,
    projects,
    groups,
    products,
    patents,
    craft,
    footer,
    updatedAt: meta.updated_at || '',
  }
}

/* ── write (whole document inside one transaction) ───────────────────── */
function replaceAll(db, content) {
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const exists = (table, id) => !!db.prepare('SELECT 1 AS ok FROM ' + table + ' WHERE id = ?').get(id)

  db.exec('BEGIN IMMEDIATE')
  try {
    run("INSERT INTO meta (key, value) VALUES ('version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      String(content.version || 1))
    run("INSERT INTO meta (key, value) VALUES ('updated_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      content.updatedAt || new Date().toISOString())

    /* cover */
    db.exec('DELETE FROM cover')
    const c = content.cover
    if (c) {
      const video = c.video || {}
      run(`INSERT INTO cover (id, title_lines, sub, cta, eyebrow, video_1080, video_720, poster)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?)`,
        toJSON(c.titleLines), c.sub || '', c.cta || '', c.eyebrow || '',
        video['1080'] || '', video['720'] || '', video.poster || '')
    }

    /* projects */
    db.exec('DELETE FROM projects')
    for (const p of content.projects || []) {
      run(`INSERT INTO projects (id, name, line, image, alt, displayed, display_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id, p.name || '', p.line || '', p.image || '', p.alt || '',
        p.displayed === false ? 0 : 1, Number(p.displayOrder) || 0, p.createdAt || '')
    }

    /* groups, then products (children of groups), then their links and variants */
    db.exec('DELETE FROM variant_images')
    db.exec('DELETE FROM product_variants')
    db.exec('DELETE FROM product_groups')
    db.exec('DELETE FROM products')
    db.exec('DELETE FROM groups')
    ;(content.groups || []).forEach((g, i) => {
      run('INSERT INTO groups (id, anchor, title, note, sort) VALUES (?, ?, ?, ?, ?)',
        g.id, g.anchor || g.id, g.title || '', g.note || '', i)
    })

    for (const p of content.products || []) {
      run(`INSERT INTO products (id, model, spec, image, alt, displayed, display_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id, p.model || '', p.spec || '', p.image || '', p.alt || '',
        p.displayed === false ? 0 : 1, Number(p.displayOrder) || 0, p.createdAt || '')
      const ids = Array.isArray(p.groupIds) && p.groupIds.length ? p.groupIds : (p.groupId ? [p.groupId] : [])
      ids.forEach((gid, i) => {
        if (exists('groups', gid)) {
          run('INSERT OR IGNORE INTO product_groups (product_id, group_id, sort) VALUES (?, ?, ?)', p.id, gid, i)
        }
      })

      ;(p.variants || []).forEach((v, vi) => {
        const vid = v.id || (p.id + '-v' + vi)
        run('INSERT INTO product_variants (id, product_id, size, diameter, height, lamps, sort) VALUES (?, ?, ?, ?, ?, ?, ?)',
          vid, p.id, v.size || '', v.diameter || '', v.height || '', v.lamps || '', vi)
        ;(v.images || []).forEach((img, ii) => {
          run('INSERT INTO variant_images (variant_id, src, medium, large, alt, sort) VALUES (?, ?, ?, ?, ?, ?)',
            vid, img.src || '', img.medium || '', img.large || '', img.alt || '', ii)
        })
      })
    }

    /* patents */
    db.exec('DELETE FROM patents')
    for (const p of content.patents || []) {
      run(`INSERT INTO patents (id, title, meta, image, alt, displayed, display_order, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        p.id, p.title || '', p.meta || '', p.image || '', p.alt || '',
        p.displayed === false ? 0 : 1, Number(p.displayOrder) || 0, p.createdAt || '')
    }

    /* craft */
    db.exec('DELETE FROM craft_plates')
    db.exec('DELETE FROM craft')
    const craft = content.craft
    if (craft) {
      const close = craft.close || {}
      const cta = close.cta || {}
      const eyebrow = craft.eyebrow || {}
      run(`INSERT INTO craft (id, eyebrow_lead, eyebrow_items, title_lines,
                close_label, close_title, close_body, close_image, close_alt,
                close_parallax, close_cta_label, close_cta_href)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        eyebrow.lead || '', eyebrow.items || '', toJSON(craft.title),
        close.label || '', toJSON(close.title), close.body || '', close.image || '', close.alt || '',
        Number(close.parallax) || 0, cta.label || '', cta.href || '')
      ;(craft.plates || []).forEach((p, i) => {
        run(`INSERT INTO craft_plates (id, sort, layout, label, title_lines, body, image, alt, parallax)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          p.id || 'c' + i + '-' + i, i, p.layout === 'media-right' ? 'media-right' : 'media-left',
          p.label || '', toJSON(p.title), p.body || '', p.image || '', p.alt || '', Number(p.parallax) || 0)
      })
    }

    /* footer */
    db.exec('DELETE FROM footer_items')
    db.exec('DELETE FROM footer_base')
    db.exec('DELETE FROM footer_columns')
    db.exec('DELETE FROM footer')
    const f = content.footer
    if (f) {
      run('INSERT INTO footer (id, brand) VALUES (1, ?)', f.brand || '')
      ;(f.columns || []).forEach((col, ci) => {
        const kind = Array.isArray(col.socials) ? 'socials' : Array.isArray(col.lines) ? 'lines' : 'links'
        const info = db.prepare('INSERT INTO footer_columns (sort, kind, title) VALUES (?, ?, ?)')
          .run(ci, kind, col.title || '')
        const columnId = Number(info.lastInsertRowid)
        const rows = kind === 'socials' ? col.socials : kind === 'lines' ? col.lines : col.links
        ;(rows || []).forEach((row, ri) => {
          if (kind === 'socials') {
            run(`INSERT INTO footer_items (column_id, sort, kind, href, aria, name, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?)`,
              columnId, ri, row.kind || 'link', row.href || '', row.aria || '', row.name || '', row.note || '')
          } else if (kind === 'lines') {
            run('INSERT INTO footer_items (column_id, sort, text) VALUES (?, ?, ?)', columnId, ri, String(row))
          } else {
            run('INSERT INTO footer_items (column_id, sort, label, href) VALUES (?, ?, ?, ?)',
              columnId, ri, row.label || '', row.href || '')
          }
        })
      })
      ;(f.base || []).forEach((b, i) => {
        run('INSERT INTO footer_base (sort, text, href) VALUES (?, ?, ?)', i, b.text || '', b.href || '')
      })
    }

    db.exec('COMMIT')
  } catch (err) {
    try { db.exec('ROLLBACK') } catch {}
    throw err
  }
}

/* ── users ───────────────────────────────────────────────────────────── */
function readUsers(db) {
  return db.prepare('SELECT * FROM users ORDER BY email').all().map((u) => ({
    email: u.email,
    password: u.password,
    addedAt: u.added_at || '',
    passwordChangedAt: u.password_changed_at || '',
  }))
}

function replaceUsers(db, list) {
  db.exec('BEGIN IMMEDIATE')
  try {
    db.exec('DELETE FROM users')
    for (const u of list) {
      db.prepare('INSERT INTO users (email, password, added_at, password_changed_at) VALUES (?, ?, ?, ?)')
        .run(u.email, u.password, u.addedAt || '', u.passwordChangedAt || '')
    }
    db.exec('COMMIT')
  } catch (err) {
    try { db.exec('ROLLBACK') } catch {}
    throw err
  }
}

/* ── reporting ───────────────────────────────────────────────────────── */
function stats(db) {
  const one = (sql) => db.prepare(sql).get().n
  let quickCheck = 'n/a'
  try { quickCheck = db.prepare('PRAGMA quick_check').get().quick_check } catch {}
  let journal = 'n/a'
  try { journal = db.prepare('PRAGMA journal_mode').get().journal_mode } catch {}
  return {
    projects: one('SELECT COUNT(*) AS n FROM projects'),
    groups: one('SELECT COUNT(*) AS n FROM groups'),
    products: one('SELECT COUNT(*) AS n FROM products'),
    product_groups: one('SELECT COUNT(*) AS n FROM product_groups'),
    product_variants: one('SELECT COUNT(*) AS n FROM product_variants'),
    variant_images: one('SELECT COUNT(*) AS n FROM variant_images'),
    patents: one('SELECT COUNT(*) AS n FROM patents'),
    craft_plates: one('SELECT COUNT(*) AS n FROM craft_plates'),
    footer_columns: one('SELECT COUNT(*) AS n FROM footer_columns'),
    footer_items: one('SELECT COUNT(*) AS n FROM footer_items'),
    footer_base: one('SELECT COUNT(*) AS n FROM footer_base'),
    users: one('SELECT COUNT(*) AS n FROM users'),
    quick_check: quickCheck,
    journal_mode: journal,
  }
}

module.exports = {
  open, isEmpty, readAll, replaceAll, readUsers, replaceUsers, readMeta, stats,
  available: () => !!DatabaseSync,
}
