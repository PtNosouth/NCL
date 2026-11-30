/* Runs on every page, after everything else.
 *
 * Pressing Back can hand the page back from the browser's back/forward cache exactly as it
 * was left — mid-transition. The page then sits under a closed shutter (the veil keeps its
 * translate3d(0,0,0)), some blocks stay in the state that was animating, and the scroll
 * transform is frozen where the pointer left it. This file puts the page back into a
 * resting state whenever it is restored, without reloading and without losing the scroll
 * position the browser restored. */
(function () {
  'use strict'

  function resetVeil(veil) {
    if (!veil) return
    veil.classList.remove('is-leaving', 'is-arriving', 'is-lifting', 'is-closing', 'is-open')
    /* inline styles set by a transition must not survive the restore */
    veil.style.removeProperty('transform')
    veil.style.removeProperty('opacity')
    veil.style.removeProperty('pointer-events')
  }

  function revive() {
    document.querySelectorAll('.page-veil, .deck-veil, .veil, .crystal-veil').forEach(resetVeil)

    document.body.classList.remove('preload', 'is-swapping', 'is-transitioning', 'is-zoom', 'is-past', 'is-empty')
    document.body.style.removeProperty('overflow')
    document.documentElement.style.removeProperty('overflow')
    document.documentElement.classList.remove('is-locked')

    /* anything that was fading in when the page was left should simply be there */
    document.querySelectorAll('.rev:not(.is-in), .rise:not(.is-in), .plate:not(.in)').forEach(function (n) {
      var box = n.getBoundingClientRect()
      if (box.top < window.innerHeight * 1.2 && box.bottom > -window.innerHeight * 0.2) {
        n.classList.add('is-in', 'in')
      }
    })

    try { sessionStorage.removeItem('ncl:transition') } catch (e) {}

    /* page scripts listen for this to re-read their layout (the deck re-syncs its cards) */
    window.dispatchEvent(new Event('resize'))
    document.dispatchEvent(new CustomEvent('ncl:revive'))

    /* a curtain can linger if the navigation it belonged to never happened */
    window.setTimeout(function () {
      document.querySelectorAll('.page-veil, .deck-veil').forEach(function (veil) {
        veil.classList.remove('is-leaving', 'is-arriving', 'is-lifting')
      })
    }, 60)
  }

  window.addEventListener('pageshow', function (event) {
    /* restored from bfcache: the DOM is frozen in whatever state it was left */
    if (event.persisted) revive()
  })

  /* some browsers restore the page without the persisted flag on the first Back */
  if (document.readyState === 'complete') {
    window.setTimeout(function () {
      var veil = document.querySelector('.page-veil.is-leaving, .page-veil.is-arriving')
      if (veil) revive()
    }, 900)
  }
})()
