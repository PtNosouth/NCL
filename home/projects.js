/* The projects listing page.
 *
 * Cards are painted by site.js (renderProjectGrid) into #proj-grid, so this file only
 * handles the entrance: the same rise-in the collection uses, plus a safety sweep that
 * shows anything already on screen. */
(function () {
  'use strict'

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)')

  function inView(el, margin) {
    var box = el.getBoundingClientRect()
    var pad = margin || 0
    return box.top < window.innerHeight + pad && box.bottom > -pad
  }

  function markIn(el) {
    if (el.classList.contains('in')) return
    var i = parseInt(el.dataset.i, 10) || 0
    el.style.setProperty('--d', (i % 3) * 65 + 'ms')
    el.classList.add('in')
  }

  function reveal() {
    var cards = [].slice.call(document.querySelectorAll('#proj-grid .plate'))
    if (!cards.length) return
    if (reduce.matches || !('IntersectionObserver' in window)) {
      cards.forEach(markIn)
      return
    }
    cards.forEach(function (c) { if (inView(c, 60)) markIn(c) })
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return
        markIn(entry.target)
        io.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -5% 0px', threshold: 0.06 })
    cards.forEach(function (c) { if (!c.classList.contains('in')) io.observe(c) })
  }

  var ticking = false
  function sweep() {
    if (ticking) return
    ticking = true
    window.requestAnimationFrame(function () {
      ticking = false
      ;[].forEach.call(document.querySelectorAll('#proj-grid .plate:not(.in)'), function (c) {
        if (inView(c, 60)) markIn(c)
      })
    })
  }

  window.addEventListener('scroll', sweep, { passive: true })
  window.addEventListener('resize', sweep, { passive: true })
  document.addEventListener('ncl:revive', function () { reveal(); sweep() })

  /* the cards may be painted after this file runs (site.js loads it last); cover both */
  reveal()
  if (window.NCL_SITE_DATA) reveal()
  else document.addEventListener('ncl:data', reveal)
  window.setTimeout(reveal, 300)
})()
