/* The page for one product or one project.
 *
 * product.html?id=<productId>   project.html?id=<projectId>
 *
 * The data comes from /api/site.js (window.NCL_SITE_DATA), which the page loads before
 * this file. Both pages share everything here: only the copy differs. */
(function () {
  'use strict'

  var kind = (document.body.dataset.kind || 'product') === 'project' ? 'project' : 'product'
  var main = document.getElementById('dp')
  if (!main) return

  var ICONS = {
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.2 8.1h2.3V4.9c-.4-.06-1.5-.17-2.8-.17-2.8 0-4.6 1.6-4.6 4.6v2.6H6.5v3.6h2.6V23h3.7v-7.4h2.7l.4-3.6h-3.1V9.4c0-1 .3-1.3 1.4-1.3Z"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.4l1.4-4.5A8.4 8.4 0 1 1 20.5 11.6Z"/><path d="M9.2 8.4c.2-.4.4-.4.7-.4h.5c.2 0 .3.1.5.4l.7 1.6c.1.2 0 .4-.1.6l-.5.6c-.1.2-.1.3 0 .5.3.6.9 1.3 1.6 1.7.2.1.4.1.5 0l.6-.6c.2-.2.4-.2.6-.1l1.6.8c.2.1.3.3.3.5 0 .8-.6 1.6-1.3 1.8-.7.2-1.6.1-2.9-.5-1.7-.8-3-2.2-3.6-3.6-.5-1.2-.5-2.3 0-3.1Z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.2" cy="6.9" r="1.1" fill="currentColor" stroke="none"/></svg>',
    douyin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.4 3.4c.5 1.9 1.9 3.3 3.9 3.5v3.4c-1.4 0-2.7-.4-3.9-1.2v6.5c0 3.3-2.4 5.2-5.1 5.2-2.9 0-5.1-2-5.1-4.8 0-2.9 2.2-5 5.1-5 .4 0 .8 0 1.2.1v3.5c-.4-.1-.8-.2-1.2-.2-1.1 0-1.9.7-1.9 1.6 0 1 .8 1.7 1.9 1.7 1.2 0 1.9-.8 1.9-2.1V3.4h3.2Z" fill="currentColor" stroke="none"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.8 7 8.2 6 8.2-6"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/></svg>',
  }

  var COPY = {
    product: {
      back: { href: 'collection.html', label: 'The collection' },
      eyebrow: 'Collection',
      missingBack: 'Back to the collection',
      enquiry: 'Enquire about this piece',
    },
    project: {
      back: { href: 'index.html#bespoke', label: 'Projects' },
      eyebrow: 'Commission',
      missingBack: 'Back to the studio',
      enquiry: 'Enquire about a project like this',
    },
  }[kind]

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  }

  function idFromUrl() {
    var m = /[?&]id=([^&#]+)/.exec(location.search || '')
    return m ? decodeURIComponent(m[1]) : ''
  }

  /* wait for the data the site script has already started to bring in */
  function whenData(done) {
    var tries = 0
    ;(function poll() {
      var data = window.NCL_SITE_DATA
      if (data) return done(data)
      if (tries++ > 60) return done(null)
      setTimeout(poll, 50)
    })()
  }

  /* the contact list in the enquiry card comes from the footer, so there is one place to
     edit it (页脚 → Connect with us in the admin) */
  function contacts(data) {
    var rows = []
    var seen = {}
    var host = function (href) {
      try { return new URL(href, location.href).host.replace(/^www\./, '') } catch (e) { return '' }
    }
    var add = function (row) {
      if (!row.href || seen[row.href]) return
      seen[row.href] = true
      rows.push(row)
    }
    ;((data.footer && data.footer.columns) || []).forEach(function (col) {
      ;(col.socials || []).forEach(function (s) {
        add({
          icon: ICONS[s.kind] || ICONS.link,
          name: s.name || s.aria || host(s.href),
          detail: host(s.href),
          href: s.href,
          external: true,
        })
      })
      ;(col.links || []).forEach(function (l) {
        if (!/^mailto:/i.test(l.href || '')) return
        add({
          icon: ICONS.mail,
          name: l.label || 'Email us',
          detail: String(l.href).replace(/^mailto:/i, '').split('?')[0],
          href: l.href,
          external: false,
        })
      })
    })
    return rows
  }

  function groupTags(data, ids) {
    if (!ids || !ids.length) return ''
    var byId = {}
    ;(data.groups || []).forEach(function (g) { byId[g.id] = g })
    return ids.map(function (id) {
      var g = byId[id]
      if (!g) return ''
      return '<a class="dp-tag" href="collection.html#' + esc(g.anchor || g.id) + '">' +
        esc(g.title) + '<i aria-hidden="true">→</i></a>'
    }).join('')
  }

  function paintProduct(data, id) {
    var item = (data.products || []).filter(function (p) { return p.id === id })[0]
    if (!item) return null
    var ids = (item.groupIds && item.groupIds.length) ? item.groupIds : (item.groupId ? [item.groupId] : [])
    var familyTitle = (ids.length && (data.groups || []).filter(function (g) { return g.id === ids[0] })[0]) || null
    var subject = encodeURIComponent('Enquiry — ' + (item.model || item.alt || 'a piece'))
    return {
      title: item.model || 'Untitled piece',
      spec: item.spec || '',
      lead: '',
      note: 'Made to order in Guangdong. Send the room and the ceiling height — we answer with a dimensioned drawing and a price, usually within two working days.',
      image: item.image,
      alt: item.alt || item.model || '',
      tags: groupTags(data, ids),
      cta: 'mailto:studio@ncl.example?subject=' + subject,
      docTitle: (item.model || 'Piece') + ' — NCL 新构思',
      eyebrow: familyTitle ? COPY.eyebrow + ' · ' + familyTitle.title : COPY.eyebrow,
    }
  }

  function paintProject(data, id) {
    var item = (data.projects || []).filter(function (p) { return p.id === id })[0]
    if (!item) return null
    var subject = encodeURIComponent('Project enquiry — ' + (item.name || 'a commission'))
    return {
      title: item.name || 'Untitled project',
      spec: '',
      lead: item.line || '',
      note: 'A commissioned interior, photographed on site. Projects start from a drawing and a room — tell us the space and we will answer with options, dimensions and a price.',
      image: item.image,
      alt: item.alt || item.name || '',
      tags: '',
      cta: 'mailto:studio@ncl.example?subject=' + subject,
      docTitle: (item.name || 'Project') + ' — NCL 新构思',
      eyebrow: COPY.eyebrow,
    }
  }

  function render(view) {
    main.innerHTML =
      '<a class="dp-back" href="' + esc(COPY.back.href) + '">' +
        '<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M24 6H3M8 1L3 6l5 5"/></svg>' +
        '<span>' + esc(COPY.back.label) + '</span>' +
      '</a>' +
      '<figure class="dp-media"><img id="dp-img" src="' + esc(view.image) + '" alt="' + esc(view.alt) +
        '" width="1200" height="1500" decoding="async" fetchpriority="high"></figure>' +
      '<div class="dp-copy">' +
        '<p class="dp-eyebrow">' + esc(view.eyebrow) + '<i aria-hidden="true"></i></p>' +
        '<h1 class="dp-title">' + esc(view.title) + '</h1>' +
        (view.spec ? '<p class="dp-spec">' + esc(view.spec) + '</p>' : '') +
        (view.lead ? '<p class="dp-lead">' + esc(view.lead) + '</p>' : '') +
        '<p class="dp-note">' + esc(view.note) + '</p>' +
        (view.tags ? '<div class="dp-tags">' + view.tags + '</div>' : '') +
        '<div class="dp-actions">' +
          '<button class="cta" type="button" id="dp-enquire"><span>' + esc(COPY.enquiry) + '</span>' +
          '<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h21M16 1l5 5-5 5"/></svg></button>' +
        '</div>' +
      '</div>'
    document.title = view.docTitle
    bindContacts(view)
    var meta = document.querySelector('meta[name="description"]')
    if (meta) meta.setAttribute('content', view.title + ' — ' + (view.spec || '') + '. NCL 新构思, made to order in Guangdong.')
  }

  var lastFocus = null

  function closeCard() {
    var card = document.getElementById('dp-contact')
    if (!card || card.hidden) return
    card.hidden = true
    document.documentElement.classList.remove('dp-card-open')
    if (lastFocus && lastFocus.focus) lastFocus.focus()
  }

  function bindContacts(view) {
    var button = document.getElementById('dp-enquire')
    if (!button) return
    var rows = contacts(window.NCL_SITE_DATA)
    var list = rows.length
      ? rows.map(function (r) {
          return '<li><a href="' + esc(r.href) + '"' + (r.external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' +
            '<i aria-hidden="true">' + r.icon + '</i>' +
            '<b>' + esc(r.name) + '</b><span>' + esc(r.detail) + '</span></a></li>'
        }).join('')
      : '<li class="dp-contact-empty">The contact list is empty — add one under 页脚 → Connect with us.</li>'

    var card = document.createElement('div')
    card.className = 'dp-contact'
    card.id = 'dp-contact'
    card.hidden = true
    card.innerHTML =
      '<div class="dp-contact-scrim" data-close></div>' +
      '<div class="dp-contact-card" role="dialog" aria-modal="true" aria-labelledby="dp-contact-title">' +
        '<div class="dp-contact-head">' +
          '<div>' +
            '<p class="dp-contact-sub">' + esc(view.title) + '</p>' +
            '<h2 id="dp-contact-title">' + esc(COPY.enquiry) + '</h2>' +
          '</div>' +
          '<button class="dp-contact-x" type="button" data-close aria-label="Close">×</button>' +
        '</div>' +
        '<ul class="dp-contact-list">' + list + '</ul>' +
      '</div>'
    document.body.appendChild(card)

    button.setAttribute('aria-haspopup', 'dialog')
    button.addEventListener('click', function () {
      lastFocus = button
      card.hidden = false
      document.documentElement.classList.add('dp-card-open')
      var first = card.querySelector('.dp-contact-list a, .dp-contact-x')
      if (first) first.focus()
    })
    card.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeCard()
    })
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeCard()
    })
  }

  function missing() {
    main.innerHTML =
      '<div class="dp-missing">' +
        '<h1>That piece is not here.</h1>' +
        '<p>The link may be old, or the piece has been taken out of the collection.</p>' +
        '<a class="cta" href="' + esc(COPY.back.href) + '"><span>' + esc(COPY.missingBack) + '</span>' +
        '<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h21M16 1l5 5-5 5"/></svg></a>' +
      '</div>'
  }

  whenData(function (data) {
    if (!data) return missing()
    var id = idFromUrl()
    var view = id ? (kind === 'project' ? paintProject(data, id) : paintProduct(data, id)) : null
    if (!view) return missing()
    render(view)
    document.documentElement.classList.add('dp-ready')
  })
})()
