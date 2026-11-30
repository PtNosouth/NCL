/* NCL 新构思 — the collection
   One family at a time. The left rail switches families with a short cross-fade, and every
   plate is a link to its own page (product.html?id=...). */

(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var main = document.getElementById('col-main');
  var railLinks = [].slice.call(document.querySelectorAll('.col-rail-links a'));
  var families = [].slice.call(document.querySelectorAll('.col-family'));
  var note = document.getElementById('col-rail-note');
  var current = null;

  var NOTES = {};
  families.forEach(function (f) {
    var n = f.querySelector('.col-family-note');
    NOTES[f.dataset.family] = n ? n.textContent.trim() : '';
  });

  function cols() {
    /* the grid is three across on desktop, two on phones */
    return window.innerWidth <= 900 ? 2 : 3;
  }

  /* ── the reveal: plates rise in column order ──────────────────────────── */
  function inView(el, margin) {
    var box = el.getBoundingClientRect()
    var pad = margin || 0
    return box.top < window.innerHeight + pad && box.bottom > -pad
  }

  function markIn(el) {
    if (el.classList.contains('in')) return
    var i = parseInt(el.dataset.i, 10) || 0
    el.style.setProperty('--d', (i % cols()) * 65 + 'ms')
    el.classList.add('in')
  }

  function reveal(family) {
    var plates = [].slice.call(family.querySelectorAll('.plate'))
    if (!plates.length) return
    plates.forEach(function (p) { p.classList.remove('in') })

    if (reduce.matches || !('IntersectionObserver' in window)) {
      plates.forEach(markIn)
      return
    }

    /* whatever is already on screen appears immediately: an observer that is slow to
       fire (or never fires, which has happened on a restored page) must not leave the
       grid blank */
    plates.forEach(function (p) { if (inView(p, 60)) markIn(p) })

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return
        markIn(entry.target)
        io.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -5% 0px', threshold: 0.06 })
    plates.forEach(function (p) {
      if (!p.classList.contains('in')) io.observe(p)
    })
  }

  /* the safety net: after any scroll the plates on screen are revealed, observer or not */
  var ticking = false
  function sweep() {
    if (ticking) return
    ticking = true
    window.requestAnimationFrame(function () {
      ticking = false
      var family = families.filter(function (f) { return f.dataset.family === current })[0]
      if (!family) return
      ;[].forEach.call(family.querySelectorAll('.plate:not(.in)'), function (p) {
        if (inView(p, 60)) markIn(p)
      })
    })
  }
  window.addEventListener('scroll', sweep, { passive: true })
  window.addEventListener('resize', sweep, { passive: true })
  document.addEventListener('ncl:revive', sweep)

  /* ── switching families ─────────────────────────────────────────── */
  function show(name, opts) {
    opts = opts || {};
    if (current === name) return;
    var next = families.filter(function (f) { return f.dataset.family === name; })[0];
    if (!next) return;
    var prev = current;
    current = name;

    railLinks.forEach(function (a) {
      var on = a.dataset.family === name;
      a.classList.toggle('is-on', on);
      if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (note) note.textContent = NOTES[name] || '';

    function swap() {
      families.forEach(function (f) {
        var on = f.dataset.family === name;
        f.hidden = !on;
        f.classList.toggle('is-on', on);
      });
      main.classList.remove('is-swapping');
      reveal(next);
    }

    if (reduce.matches || !prev) { swap(); return; }
    main.classList.add('is-swapping');
    setTimeout(swap, 240);

    if (opts.hash !== false && history.replaceState) history.replaceState(null, '', '#' + name);
    if (opts.scroll !== false) {
      var top = document.querySelector('.col-body').getBoundingClientRect().top + window.scrollY - (document.getElementById('nav').offsetHeight + 10);
      window.scrollTo({ top: Math.max(0, top), behavior: reduce.matches ? 'auto' : 'smooth' });
    }
  }

  railLinks.forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      show(a.dataset.family, {});
    });
  });

  /* ── boot: honour the hash, otherwise open the first family ────── */
  var start = (location.hash || '').replace('#', '');
  var known = families.some(function (f) { return f.dataset.family === start; });
  show(known ? start : families[0].dataset.family, { hash: false, scroll: false });

  window.addEventListener('resize', function () {
    var f = families.filter(function (x) { return x.dataset.family === current; })[0];
    if (f) reveal(f);
  }, { passive: true });

  /* the bar retreats once you are reading, like the other pages */
  var nav = document.getElementById('nav');
  var lastY = window.scrollY;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    if (nav) {
      var away = nav.classList.contains('is-away');
      if (y > 220 && y > lastY + 6) away = true;
      else if (y < lastY - 6 || y <= 220) away = false;
      nav.classList.toggle('is-away', away);
      /* the families bar follows it: with the nav gone it takes the very top edge,
         otherwise a strip of page shows through above it */
      document.body.classList.toggle('nav-away', away);
    }
    lastY = y;
  }, { passive: true });


})()