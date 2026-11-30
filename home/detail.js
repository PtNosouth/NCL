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
          '<a class="cta" href="' + esc(view.cta) + '"><span>' + esc(COPY.enquiry) + '</span>' +
          '<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h21M16 1l5 5-5 5"/></svg></a>' +
        '</div>' +
      '</div>'
    document.title = view.docTitle
    var meta = document.querySelector('meta[name="description"]')
    if (meta) meta.setAttribute('content', view.title + ' — ' + (view.spec || '') + '. NCL 新构思, made to order in Guangdong.')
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
