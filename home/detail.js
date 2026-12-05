/* The page for one product or one project.
 *
 * product.html?id=<productId>   project.html?id=<projectId>
 *
 * The data comes from /api/site.js (window.NCL_SITE_DATA), which the page loads before
 * this file. Both pages share everything here: only the copy differs. */
(function () {
  'use strict'

  var kind = (document.body.dataset.kind || 'product') === 'project' ? 'project' : 'product'
  var currentId = ''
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
      zoom: 'Click to zoom',
      size: 'Size',
      lamps: 'Lamp count',
      more: 'More projects',
      viewAll: 'View all',
      more: 'More pieces',
      viewAll: 'View all',
    },
    project: {
      back: { href: 'projects.html', label: 'Projects' },
      eyebrow: 'Commission',
      missingBack: 'Back to the studio',
      enquiry: 'Enquire about a project like this',
      zoom: 'Click to zoom',
      size: 'Size',
      lamps: 'Lamp count',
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

  /* one product = one model, with sizes; a size carries lamp counts; a count carries
     one or more photographs. The page shows two rows of choices and the matching images. */
  function sizesOf(item) {
    const groups = []
    const bySize = new Map()
    ;(item.variants || []).forEach(function (v) {
      const size = v.size || ''
      let bucket = bySize.get(size)
      if (!bucket) {
        bucket = { size: size, variants: [] }
        bySize.set(size, bucket)
        groups.push(bucket)
      }
      bucket.variants.push(v)
    })
    return groups.filter(function (g) { return g.variants.length })
  }

  function firstImage(item) {
    const sizes = sizesOf(item)
    for (const g of sizes) {
      for (const v of g.variants) {
        if (v.images && v.images.length) return v.images[0].src
      }
    }
    return item.image || ''
  }

  function paintProduct(data, id) {
    var item = (data.products || []).filter(function (p) { return p.id === id })[0]
    if (!item) return null
    var ids = (item.groupIds && item.groupIds.length) ? item.groupIds : (item.groupId ? [item.groupId] : [])
    var familyTitle = (ids.length && (data.groups || []).filter(function (g) { return g.id === ids[0] })[0]) || null
    var subject = encodeURIComponent('Enquiry — ' + (item.model || item.alt || 'a piece'))
    var sizes = sizesOf(item)
    var first = sizes.length ? sizes[0] : null
    return {
      type: 'product',
      item: item,
      sizes: sizes,
      title: item.model || 'Untitled piece',
      spec: first ? first.size : (item.spec || ''),
      lead: '',
      note: 'Made to order in Guangdong. Send the room and the ceiling height — we answer with a dimensioned drawing and a price, usually within two working days.',
      image: first && first.variants[0].images.length
        ? imageFor(first.variants[0].images[0], window.innerWidth >= 900 ? window.innerWidth * 0.7 : window.innerWidth)
        : firstImage(item),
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
      '<figure class="dp-media"><img id="dp-img" src="' + esc(view.image) + '" data-small="' + esc(view.image) + '" alt="' + esc(view.alt) +
        '" width="1200" height="1500" decoding="async" fetchpriority="high">' +
        '<button class="dp-zoom" type="button" id="dp-zoom">' +
          '<span class="dp-zoom-label">' + esc(COPY.zoom) + '</span>' +
          '<span class="dp-zoom-hint">+</span>' +
        '</button>' +
      '</figure>' +
      '<div class="dp-copy">' +
        '<p class="dp-eyebrow">' + esc(view.eyebrow) + '<i aria-hidden="true"></i></p>' +
        '<h1 class="dp-title">' + esc(view.title) + '</h1>' +
        '<div class="dp-options" id="dp-options"></div>' +
        '<div class="dp-shots" id="dp-shots" hidden></div>' +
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
    matchBackdrop(document.getElementById('dp-img'))
    if (view.type === 'product') paintOptions(view)
    mountRecommendations()
    paintRecommendations(view)
    bindContacts(view)
    bindViewer()
    /* the copy above was injected after i18n booted: let it translate the new nodes */
    if (typeof window.NCLreapplyLang === 'function') window.NCLreapplyLang()
    var meta = document.querySelector('meta[name="description"]')
    if (meta) meta.setAttribute('content', view.title + ' — ' + (view.spec || '') + '. NCL 新构思, made to order in Guangdong.')
  }

  /* ── size + lamp count + the photographs of that choice ─────────────────── */
  var picked = { size: 0, variant: 0, shot: 0, view: null }

  function variantNow() {
    var view = picked.view
    if (!view || !view.sizes.length) return null
    var group = view.sizes[picked.size] || view.sizes[0]
    var variant = group.variants[picked.variant] || group.variants[0]
    return { group: group, variant: variant, images: (variant && variant.images) || [] }
  }

  function paintOptions(view) {
    picked.view = view
    picked.size = 0
    picked.variant = 0
    picked.shot = 0

    var box = document.getElementById('dp-options')
    if (!box) return
    var sizes = view.sizes || []
    if (!sizes.length) { box.innerHTML = ''; return }

    var rows = []
    /* one size and one lamp count = nothing to choose: the spec line already says it */
    if (sizes.length > 1) {
      rows.push(
        '<div class="dp-opt" data-group="size">' +
          '<span class="dp-opt-label">' + esc(COPY.size) + '</span>' +
          '<span class="dp-opt-chips">' +
            sizes.map(function (g, i) {
              return '<button class="dp-chip' + (i === 0 ? ' is-on' : '') + '" type="button" data-size="' + i + '">' +
                esc(g.size || '—') + '</button>'
            }).join('') +
          '</span>' +
        '</div>')
    }
    box.innerHTML = rows.join('')
    paintLamps()
    paintMedia()

    box.addEventListener('click', function (e) {
      var sizeBtn = e.target.closest('[data-size]')
      if (sizeBtn) {
        picked.size = Number(sizeBtn.dataset.size)
        picked.variant = 0
        picked.shot = 0
        ;[].forEach.call(box.querySelectorAll('[data-size]'), function (b) {
          b.classList.toggle('is-on', Number(b.dataset.size) === picked.size)
        })
        paintLamps()
        return paintMedia()
      }
      var lampBtn = e.target.closest('[data-lamp]')
      if (lampBtn) {
        picked.variant = Number(lampBtn.dataset.lamp)
        picked.shot = 0
        ;[].forEach.call(box.querySelectorAll('[data-lamp]'), function (b) {
          b.classList.toggle('is-on', Number(b.dataset.lamp) === picked.variant)
        })
        paintMedia()
      }
    })
  }

  function paintLamps() {
    var box = document.getElementById('dp-options')
    if (!box || !picked.view) return
    var group = picked.view.sizes[picked.size] || picked.view.sizes[0]
    var old = box.querySelector('.dp-opt[data-group="lamps"]')
    if (old) old.remove()
    if (!group || group.variants.length < 2) return
    var row = document.createElement('div')
    row.className = 'dp-opt'
    row.setAttribute('data-group', 'lamps')
    row.innerHTML =
      '<span class="dp-opt-label">' + esc(COPY.lamps) + '</span>' +
      '<span class="dp-opt-chips">' +
        group.variants.map(function (v, i) {
          return '<button class="dp-chip' + (i === picked.variant ? ' is-on' : '') + '" type="button" data-lamp="' + i + '">' +
            esc(v.lamps || '—') + '</button>'
        }).join('') +
      '</span>'
    box.appendChild(row)
  }

  function paintMedia() {
    var now = variantNow()
    if (!now) return
    var img = document.getElementById('dp-img')
    var images = now.images
    var shot = images[picked.shot] || images[0]
    if (img && shot) {
      /* the detail page shows the whole photograph, at whatever size the screen needs */
      img.src = imageFor(shot, img.clientWidth || window.innerWidth)
      img.alt = shot.alt || (picked.view.title + ' ' + now.group.size + ' ' + now.variant.lamps)
      matchBackdrop(img)
    }
    var spec = document.querySelector('.dp-spec')
    if (spec) {
      spec.textContent = [now.group.size, now.variant.lamps].filter(Boolean).join(' · ')
    }

    var strip = document.getElementById('dp-shots')
    if (!strip) return
    if (images.length < 2) {
      strip.hidden = true
      strip.innerHTML = ''
      return
    }
    strip.hidden = false
    strip.innerHTML = images.map(function (im, i) {
      return '<button class="dp-shot' + (i === picked.shot ? ' is-on' : '') + '" type="button" data-shot="' + i + '">' +
        '<img src="' + esc(im.src) + '" alt="" loading="lazy" decoding="async"></button>'
    }).join('')
    if (!strip.dataset.bound) {
      strip.dataset.bound = '1'
      strip.addEventListener('click', function (e) {
        var b = e.target.closest('[data-shot]')
        if (!b) return
        picked.shot = Number(b.dataset.shot)
        ;[].forEach.call(strip.querySelectorAll('.dp-shot'), function (x) {
          x.classList.toggle('is-on', Number(x.dataset.shot) === picked.shot)
        })
        paintMedia()
      })
    }
    if (viewer && viewer.box && !viewer.box.hidden) syncViewerImages()
  }

  /* the viewer pages through the photographs of the current variant */
  /* the photograph is letterboxed (never stretched, never cropped): paint the frame with
     the colour of the photograph itself so the bars are invisible */
  function matchBackdrop(img) {
    if (!img) return
    var figure = img.closest('.dp-media')
    if (!figure) return
    var pick = function () {
      try {
        /* the bars touch the outer 1% of the photograph: average exactly that sliver,
           so the frame reads as the same black the picture sits on */
        var strip = Math.max(1, Math.round(img.naturalWidth * 0.01))
        var canvas = document.createElement('canvas')
        canvas.width = 2
        canvas.height = 1
        var ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, strip, img.naturalHeight, 0, 0, 1, 1)
        ctx.drawImage(img, img.naturalWidth - strip, 0, strip, img.naturalHeight, 1, 0, 1, 1)
        var data = ctx.getImageData(0, 0, 2, 1).data
        var r = Math.round((data[0] + data[4]) / 2)
        var g = Math.round((data[1] + data[5]) / 2)
        var b = Math.round((data[2] + data[6]) / 2)
        figure.style.background = 'rgb(' + r + ',' + g + ',' + b + ')'
      } catch (e) { /* a blocked canvas just keeps the default black */ }
    }
    if (img.complete && img.naturalWidth) pick()
    else img.addEventListener('load', pick, { once: true })
  }

  /* the image to show at this size: a phone at dpr 2-3 needs ~1300-1600 px, a desktop
     at 1x is happy with the 1000 px card crop, and zoom always wants the original */
  function imageFor(shot, boxWidth) {
    var dpr = window.devicePixelRatio || 1
    var need = Math.max(boxWidth || 0, 320) * dpr
    if (need > 1700 && shot.large) return shot.large
    if (need > 1000 && shot.medium) return shot.medium
    if (need > 1000 && shot.large) return shot.large
    return shot.src
  }

  /* the viewer opens the full-resolution copy when the upload kept one */
  function viewerSource(image) {
    return {
      src: image.large || image.src,
      alt: image.alt || '',
      small: image.src,
    }
  }

  function syncViewerImages() {
    var now = variantNow()
    if (!now) return
    viewer.images = now.images.map(viewerSource)
    viewer.at = Math.min(picked.shot, Math.max(0, viewer.images.length - 1))
    paintViewer()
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

  /* ── the photograph, enlarged: zoom, pan, reset ─────────────────────────── */
  var viewer = { box: null, zoom: 1, x: 0, y: 0, drag: null, moved: false, images: [], at: 0 }

  var MAX_ZOOM = 6

  function viewerParts() {
    var box = viewer.box
    if (!box) return {}
    return {
      stage: box.querySelector('.dp-viewer-stage'),
      img: box.querySelector('#dp-viewer-img'),
      pct: box.querySelector('#dp-viewer-zoom'),
    }
  }

  function paintViewer() {
    var parts = viewerParts()
    if (!parts.img) return
    var shot = viewer.images[viewer.at]
    if (shot) {
      parts.img.src = shot.src
      parts.img.alt = shot.alt || ''
    }
    var counter = viewer.box.querySelector('#dp-viewer-count')
    if (counter) {
      counter.textContent = viewer.images.length > 1 ? (viewer.at + 1) + ' / ' + viewer.images.length : ''
      counter.hidden = viewer.images.length < 2
    }
    ;[].forEach.call(viewer.box.querySelectorAll('[data-step]'), function (b) {
      var dir = Number(b.dataset.step)
      b.disabled = viewer.at + dir < 0 || viewer.at + dir >= viewer.images.length
    })
    parts.img.style.transform =
      'translate3d(' + viewer.x.toFixed(2) + 'px,' + viewer.y.toFixed(2) + 'px,0) scale(' + viewer.zoom.toFixed(3) + ')'
    if (parts.pct) parts.pct.textContent = Math.round(viewer.zoom * 100) + '%'
    if (parts.stage) {
      parts.stage.classList.toggle('is-zoomed', viewer.zoom > 1.001)
      parts.stage.classList.toggle('is-dragging', !!viewer.drag)
    }
    ;[].forEach.call(viewer.box.querySelectorAll('[data-zoom]'), function (b) {
      var dir = Number(b.dataset.zoom)
      if (dir < 0) b.disabled = viewer.zoom <= 1.001
      if (dir > 0) b.disabled = viewer.zoom >= MAX_ZOOM - 0.001
    })
  }

  /* zoom keeping the point under the cursor where it is */
  function setZoom(next, clientX, clientY) {
    var parts = viewerParts()
    if (!parts.stage) return
    var rect = parts.stage.getBoundingClientRect()
    var cx = (clientX == null ? rect.left + rect.width / 2 : clientX) - (rect.left + rect.width / 2)
    var cy = (clientY == null ? rect.top + rect.height / 2 : clientY) - (rect.top + rect.height / 2)
    var zoom = Math.min(MAX_ZOOM, Math.max(1, next))
    var ratio = zoom / viewer.zoom
    viewer.x = cx - (cx - viewer.x) * ratio
    viewer.y = cy - (cy - viewer.y) * ratio
    viewer.zoom = zoom
    if (zoom <= 1.001) { viewer.x = 0; viewer.y = 0 }
    else {
      /* never drag the picture completely out of the stage */
      var maxX = (rect.width * (zoom - 1)) / 2 + 40
      var maxY = (rect.height * (zoom - 1)) / 2 + 40
      viewer.x = Math.max(-maxX, Math.min(maxX, viewer.x))
      viewer.y = Math.max(-maxY, Math.min(maxY, viewer.y))
    }
    paintViewer()
  }

  function stepViewer(dir) {
    var next = viewer.at + dir
    if (next < 0 || next >= viewer.images.length) return
    viewer.at = next
    /* the page behind follows the photograph on screen */
    var strip = document.getElementById('dp-shots')
    if (strip && !strip.hidden) {
      picked.shot = next
      ;[].forEach.call(strip.querySelectorAll('.dp-shot'), function (b) {
        b.classList.toggle('is-on', Number(b.dataset.shot) === next)
      })
      var pageImg = document.getElementById('dp-img')
      var shot = viewer.images[next]
      if (pageImg && shot) { pageImg.src = shot.src; pageImg.alt = shot.alt || '' }
    }
    resetZoom()
    paintViewer()
  }

  function resetZoom() {
    viewer.zoom = 1
    viewer.x = 0
    viewer.y = 0
    paintViewer()
  }

  function openViewer() {
    var parts = viewerParts()
    if (!parts.box && !viewer.box) return
    var now = variantNow()
    if (now && now.images.length) {
      viewer.images = now.images.map(viewerSource)
      viewer.at = Math.min(picked.shot, viewer.images.length - 1)
    } else {
      var pageImg = document.getElementById('dp-img')
      viewer.images = pageImg ? [{ src: pageImg.currentSrc || pageImg.src, alt: pageImg.alt || '' }] : []
      viewer.at = 0
    }
    paintViewer()
    resetZoom()
    viewer.box.hidden = false
    document.documentElement.classList.add('dp-viewer-open')
    var close = viewer.box.querySelector('.dp-viewer-x')
    if (close) close.focus({ preventScroll: true })
  }

  function closeViewer() {
    if (!viewer.box || viewer.box.hidden) return
    viewer.box.hidden = true
    document.documentElement.classList.remove('dp-viewer-open')
    resetZoom()
    var zoom = document.getElementById('dp-zoom')
    if (zoom) zoom.focus({ preventScroll: true })
  }

  function bindViewer() {
    var zoom = document.getElementById('dp-zoom')
    if (!zoom) return
    if (viewer.box) return  /* built once; the contents follow the page image */

    var box = document.createElement('div')
    box.className = 'dp-viewer'
    box.id = 'dp-viewer'
    box.hidden = true
    box.innerHTML =
      '<div class="dp-viewer-scrim" data-close></div>' +
      '<div class="dp-viewer-stage">' +
        '<img id="dp-viewer-img" src="" alt="" draggable="false">' +
      '</div>' +
      '<div class="dp-viewer-bar">' +
        '<button class="dp-viewer-btn" type="button" data-step="-1" aria-label="Previous photograph">←</button>' +
        '<button class="dp-viewer-btn" type="button" data-zoom="-1" aria-label="Zoom out">−</button>' +
        '<span class="dp-viewer-zoom" id="dp-viewer-zoom">100%</span>' +
        '<button class="dp-viewer-btn" type="button" data-zoom="1" aria-label="Zoom in">+</button>' +
        '<button class="dp-viewer-btn is-reset" type="button" data-reset>Fit</button>' +
        '<button class="dp-viewer-btn" type="button" data-step="1" aria-label="Next photograph">→</button>' +
        '<span class="dp-viewer-count" id="dp-viewer-count" hidden></span>' +
      '</div>' +
      '<button class="dp-viewer-x" type="button" data-close aria-label="Close">×</button>'
    document.body.appendChild(box)
    viewer.box = box

    var parts = viewerParts()
    var stage = parts.stage

    zoom.addEventListener('click', openViewer)
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) return closeViewer()
      if (e.target.closest('[data-reset]')) return resetZoom()
      var step = e.target.closest('[data-zoom]')
      if (step) return setZoom(viewer.zoom * (Number(step.dataset.zoom) > 0 ? 1.5 : 1 / 1.5))
      var page = e.target.closest('[data-step]')
      if (page) stepViewer(Number(page.dataset.step))
    })

    stage.addEventListener('wheel', function (e) {
      e.preventDefault()
      setZoom(viewer.zoom * (e.deltaY > 0 ? 0.86 : 1.16), e.clientX, e.clientY)
    }, { passive: false })

    stage.addEventListener('dblclick', function (e) {
      if (viewer.zoom > 1.001) resetZoom()
      else setZoom(2.5, e.clientX, e.clientY)
    })

    stage.addEventListener('pointerdown', function (e) {
      if (viewer.zoom <= 1.001) return
      viewer.drag = { x: e.clientX - viewer.x, y: e.clientY - viewer.y, id: e.pointerId }
      if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId)
      paintViewer()
    })
    stage.addEventListener('pointermove', function (e) {
      if (!viewer.drag) return
      viewer.x = e.clientX - viewer.drag.x
      viewer.y = e.clientY - viewer.drag.y
      paintViewer()
    })
    function endDrag(e) {
      if (!viewer.drag) return
      viewer.drag = null
      if (stage.releasePointerCapture && e && e.pointerId != null) {
        try { stage.releasePointerCapture(e.pointerId) } catch (err) {}
      }
      paintViewer()
    }
    stage.addEventListener('pointerup', endDrag)
    stage.addEventListener('pointercancel', endDrag)
    stage.addEventListener('pointerleave', endDrag)

    document.addEventListener('keydown', function (e) {
      if (box.hidden) return
      if (e.key === 'Escape') closeViewer()
      else if (e.key === 'ArrowLeft') stepViewer(-1)
      else if (e.key === 'ArrowRight') stepViewer(1)
      else if (e.key === '+' || e.key === '=') setZoom(viewer.zoom * 1.5)
      else if (e.key === '-') setZoom(viewer.zoom / 1.5)
      else if (e.key === '0') resetZoom()
    })
  }

  /* the pieces shown under this one: its own family first, then anything else that is
     on display, never the piece you are looking at */
  function picksFor(view, data) {
    const all = (view.type === 'project' ? data.projects : data.products) || []
    const current = view.item || {}
    const mine = (current.groupIds && current.groupIds.length)
      ? current.groupIds
      : (current.groupId ? [current.groupId] : [])

    const sameFamily = all.filter(function (p) {
      if (p.id === current.id) return false
      if (!mine.length) return false
      const ids = (p.groupIds && p.groupIds.length) ? p.groupIds : (p.groupId ? [p.groupId] : [])
      return ids.some(function (g) { return mine.indexOf(g) >= 0 })
    })
    const rest = all.filter(function (p) {
      return p.id !== current.id && sameFamily.indexOf(p) < 0
    })
    return sameFamily.concat(rest).slice(0, 4)
  }

  /* the strip lives after the grid: it scrolls normally while the copy stays sticky */
  function mountRecommendations() {
    var old = document.getElementById('dp-rec')
    if (old) old.remove()
    var box = document.createElement('section')
    box.className = 'dp-rec'
    box.id = 'dp-rec'
    box.hidden = true
    box.setAttribute('aria-label', COPY.more)
    main.after(box)
  }

  function paintRecommendations(view) {
    var data = window.NCL_SITE_DATA
    var box = document.getElementById('dp-rec')
    if (!data || !box) return
    var items = picksFor(view, data)
    if (items.length < 2) { box.hidden = true; return }
    box.hidden = false

    var group = (view.item && (view.item.groupIds || [])[0]) || ''
    var groupTitle = ((data.groups || []).find(function (g) { return g.id === group }) || {}).title || ''
    var allHref = view.type === 'project' ? 'projects.html' : ('collection.html' + (groupTitle ? '#' + group : ''))

    box.innerHTML =
      '<div class="dp-rec-head">' +
        '<h2 class="dp-rec-title">' + esc(COPY.more) +
          (groupTitle ? '<span>' + esc(groupTitle) + '</span>' : '') +
        '</h2>' +
        '<a class="dp-rec-all" href="' + esc(allHref) + '"><span>' + esc(COPY.viewAll) + '</span>' +
          '<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h21M16 1l5 5-5 5"/></svg></a>' +
      '</div>' +
      '<div class="dp-rec-grid">' +
        items.map(function (p) {
          var href = view.type === 'project'
            ? 'project.html?id=' + encodeURIComponent(p.id)
            : 'product.html?id=' + encodeURIComponent(p.id)
          var image = p.image || ''
          if (!image && p.variants && p.variants.length) {
            var v = p.variants[0]
            image = (v.images.find(function (im) { return im && im.src }) || {}).src || ''
          }
          var name = p.model || p.name || ''
          var spec = (view.type === 'project' ? p.line : p.spec) || ''
          return '<a class="dp-rec-card" href="' + esc(href) + '">' +
            '<figure><img src="' + esc(image) + '" alt="' + esc(p.alt || name) + '" loading="lazy" decoding="async"></figure>' +
            '<span class="dp-rec-name">' + esc(name) + '</span>' +
            '<span class="dp-rec-spec">' + esc(spec) + '</span>' +
          '</a>'
        }).join('') +
      '</div>'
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
    currentId = id
    var view = id ? (kind === 'project' ? paintProject(data, id) : paintProduct(data, id)) : null
    if (!view) return missing()
    render(view)
    document.documentElement.classList.add('dp-ready')
  })
})()
