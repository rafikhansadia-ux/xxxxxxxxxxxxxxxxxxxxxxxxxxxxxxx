/* ============================================================
   RAFI KHAN - PORTFOLIO / v3
   Full-page cinematic scroll film + interactions
   ============================================================ */
(function () {
  'use strict';

  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var REDUCED = mqReduce.matches;
  var FINE_POINTER = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  var SEQ = {
    tileW: 960,
    tileH: 540,
    cols: 3,
    rows: 3,
    perSheet: 9,
    count: 299,
    sheetCount: 34,
    fps: 30,
    path: 'assets/frames/'
  };

  /* Frame ranges per section (0-indexed internally) */
  var SECTIONS = [
    { id: 'profile',      a: 0,   b: 59  },
    { id: 'capabilities', a: 60,  b: 119 },
    { id: 'experience',   a: 120, b: 179 },
    { id: 'education',    a: 180, b: 229 },
    { id: 'contact',      a: 230, b: 298 }
  ];

  /* Camera keys : zoom, pan x/y (% of overscan), dim */
  var CAM = {
    H0: { z: 1.26, x: 0,    y: 3.5,  d: 0.30 },
    H1: { z: 1.14, x: 0,    y: 1.2,  d: 0.42 },
    P0: { z: 1.20, x: -2,   y: 2,    d: 0.46 },
    P1: { z: 1.05, x: 2,    y: 0,    d: 0.50 },
    C0: { z: 1.10, x: 3.5,  y: 0,    d: 0.50 },
    C1: { z: 1.14, x: -3.5, y: 0,    d: 0.52 },
    E0: { z: 1.30, x: 0,    y: -1.5, d: 0.50 },
    E1: { z: 1.07, x: 0,    y: 1,    d: 0.52 },
    D0: { z: 1.10, x: 0,    y: -3,   d: 0.50 },
    D1: { z: 1.12, x: 0,    y: 3,    d: 0.54 },
    T0: { z: 1.06, x: 0,    y: 0,    d: 0.58 },
    T1: { z: 1.24, x: 0,    y: 0,    d: 0.80 }
  };

  function pad(n, len) { return String(n).padStart(len, '0'); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  /* ============================================================
     SEQUENCE PLAYER (camera-aware)
     ============================================================ */
  function SequencePlayer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.sheets = [];
    this.loadedCount = 0;
    this.cw = 0;
    this.ch = 0;
    this.lastTile = -1;
    this.lastCam = null;

    for (var i = 0; i < SEQ.sheetCount; i++) this.sheets.push(null);
  }

  SequencePlayer.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    var cap = window.innerWidth < 820 ? 1.5 : 2;
    var dpr = Math.min(window.devicePixelRatio || 1, cap);
    var w = Math.max(2, Math.round(rect.width * dpr));
    var h = Math.max(2, Math.round(rect.height * dpr));
    if (w !== this.canvas.width || h !== this.canvas.height) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.cw = w;
      this.ch = h;
      this.lastTile = -1;
      return true;
    }
    return false;
  };

  SequencePlayer.prototype.loadAll = function (onProgress) {
    var self = this;
    var loaded = 0;
    function track() {
      loaded++;
      self.loadedCount = loaded;
      if (onProgress) onProgress(loaded / SEQ.sheetCount);
    }
    for (var i = 0; i < SEQ.sheetCount; i++) {
      (function (idx) {
        var img = new Image();
        img.decoding = 'async';
        self.sheets[idx] = img;
        img.onload = track;
        img.onerror = track;
        img.src = SEQ.path + 'seq_' + pad(idx, 2) + '.webp';
      })(i);
    }
  };

  SequencePlayer.prototype.nearestReadySheet = function (idx) {
    if (!this.sheets[idx] || !this.sheets[idx].complete || !this.sheets[idx].naturalWidth) {
      for (var d = 1; d < SEQ.sheetCount; d++) {
        if (idx - d >= 0 && this.sheetOk(idx - d)) return idx - d;
        if (idx + d < SEQ.sheetCount && this.sheetOk(idx + d)) return idx + d;
      }
      return -1;
    }
    return idx;
  };

  SequencePlayer.prototype.sheetOk = function (idx) {
    var img = this.sheets[idx];
    return !!img && img.complete && img.naturalWidth > 0;
  };

  SequencePlayer.prototype.draw = function (frameFloat, cam) {
    if (!this.cw) { if (!this.resize()) return -1; }

    var f = clamp(Math.round(frameFloat), 0, SEQ.count - 1);
    var z = cam.z, cx = cam.x, cy = cam.y;
    var lc = this.lastCam;
    var camMoved = !lc ||
      Math.abs(z - lc.z) > 0.0008 ||
      Math.abs(cx - lc.x) > 0.03 ||
      Math.abs(cy - lc.y) > 0.03;

    if (f === this.lastTile && !camMoved) return f;

    var sheetIdx = Math.floor(f / SEQ.perSheet);
    var ready = this.nearestReadySheet(sheetIdx);
    if (ready === -1) return f;
    if (ready !== sheetIdx) f = ready * SEQ.perSheet;

    var img = this.sheets[ready];
    var t = f % SEQ.perSheet;
    var col = t % SEQ.cols;
    var row = Math.floor(t / SEQ.cols);

    var scale = Math.max(this.cw / SEQ.tileW, this.ch / SEQ.tileH);
    var dw = SEQ.tileW * scale * z;
    var dh = SEQ.tileH * scale * z;
    var ox = Math.max(0, (dw - this.cw) / 2);
    var oy = Math.max(0, (dh - this.ch) / 2);
    var dx = (this.cw - dw) / 2 + (cx / 100) * ox;
    var dy = (this.ch - dh) / 2 + (cy / 100) * oy;

    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    this.ctx.drawImage(
      img,
      col * SEQ.tileW, row * SEQ.tileH, SEQ.tileW, SEQ.tileH,
      dx, dy, dw, dh
    );

    this.lastTile = f;
    this.lastCam = { z: z, x: cx, y: cy };
    return f;
  };

  /* ============================================================
     BOOT
     ============================================================ */
  document.addEventListener('DOMContentLoaded', function () {
    var body = document.body;
    var docEl = document.documentElement;
    var loaderEl = document.querySelector('.loader');
    var loaderCount = document.querySelector('.loader-count');
    var loaderBarFill = document.querySelector('.loader-bar i');
    var heroSection = document.getElementById('hero');
    var heroSticky = heroSection ? heroSection.querySelector('.hero-sticky') : null;
    var canvas = document.getElementById('seq-canvas');
    var poster = document.querySelector('.hero-poster');
    var hudFrame = document.getElementById('hud-frame');
    var hudTime = document.getElementById('hud-time');
    var progressBar = document.querySelector('.progress i');
    var dimEl = document.querySelector('.stage-dim');
    var titleEl = document.querySelector('.hero-title');
    var metaRowEl = document.querySelector('.hero-meta-row');

    /* ----- Poster first ----- */
    if (poster && poster.complete) poster.classList.add('is-visible');
    else if (poster) poster.addEventListener('load', function () { poster.classList.add('is-visible'); });

    /* ----- Waypoints (scroll position -> frame + camera) ----- */
    var pts = [];
  var heroTopAbs = 0;
  var heroLen = 0;
    var secMeta = [];       /* cached tops/heights for nav state */
    var footerTopAbs = Infinity;
    var docEnd = 1;

    function measureAll() {
      var y = window.scrollY || window.pageYOffset;
      var vh = window.innerHeight;
      var vhEq = heroSticky ? heroSticky.offsetHeight : vh;
      docEnd = Math.max(vh, docEl.scrollHeight - vh);

      heroTopAbs = heroSection ? heroSection.getBoundingClientRect().top + y : 0;
      heroLen = heroSection ? Math.max(0, heroSection.offsetHeight - vhEq) : 0;
      secMeta = [];
      var ok = true;
      SECTIONS.forEach(function (s) {
        var el = document.getElementById(s.id);
        if (!el) { ok = false; return; }
        var r = el.getBoundingClientRect();
        secMeta.push({
          id: s.id, a: s.a, b: s.b,
          top: r.top + y, h: el.offsetHeight
        });
      });
      if (!ok || !secMeta.length) return;

      var foot = document.querySelector('.footer');
      footerTopAbs = foot ? foot.getBoundingClientRect().top + y : Infinity;

      /* Build waypoint chain */
      pts = [{ y: 0, f: 0, c: CAM.H0 }];

      var prevY = 0;
      function push(pt) {
        pt.y = clamp(pt.y, prevY + 1, docEnd);
        if (pt.y <= prevY) return;
        pts.push(pt);
        prevY = pt.y;
      }

      /* Hero dwell : barely-perceptible drift while pinned */
      push({ y: secMeta[0].top - vhEq * 0.85, f: 2, c: CAM.H1 });

      secMeta.forEach(function (m, i) {
        var key = ['P', 'C', 'E', 'D', 'T'][i];
        push({ y: m.top - vh * 0.85, f: m.a, c: CAM[key + '0'] });
        push({ y: m.top + m.h - vh, f: m.b, c: CAM[key + '1'] });
      });

      docEnd = Math.max(prevY, docEnd);
    }

    function lookup(pos) {
      if (!pts.length) return { f: 0, c: CAM.H0 };
      if (pos <= pts[0].y) return { f: pts[0].f, c: pts[0].c };
      var last = pts[pts.length - 1];
      if (pos >= last.y) return { f: last.f, c: last.c };
      for (var i = 1; i < pts.length; i++) {
        if (pos <= pts[i].y) {
          var p0 = pts[i - 1], p1 = pts[i];
          var tt = (pos - p0.y) / (p1.y - p0.y);
          var cs = smooth(tt);
          return {
            f: lerp(p0.f, p1.f, tt),
            c: {
              z: lerp(p0.c.z, p1.c.z, cs),
              x: lerp(p0.c.x, p1.c.x, cs),
              y: lerp(p0.c.y, p1.c.y, cs),
              d: lerp(p0.c.d, p1.c.d, cs)
            }
          };
        }
      }
      return { f: last.f, c: last.c };
    }

    /* ----- Reduced motion path ----- */
    if (REDUCED) {
      body.classList.add('reduced-motion', 'is-entered');
      if (loaderEl) loaderEl.classList.add('is-done');
      if (dimEl) dimEl.style.opacity = '0.42';
    }

    /* ----- Player setup ----- */
    var player = null;
    if (canvas && !REDUCED) {
      player = new SequencePlayer(canvas);
      player.loadAll(function (ratio) {
        if (loaderBarFill) loaderBarFill.style.transform = 'scaleX(' + ratio + ')';
        if (loaderCount) loaderCount.innerHTML = Math.round(ratio * 100) + '<sup>%</sup>';
      });
    } else if (loaderBarFill) {
      loaderBarFill.style.transform = 'scaleX(1)';
    }

    /* ----- Loader completion ----- */
    var MIN_LOADER_MS = 1100;
    var enteredAt = performance.now();
    var enterCalled = false;

    function enterSite() {
      if (enterCalled) return;
      enterCalled = true;
      var wait = Math.max(0, MIN_LOADER_MS - (performance.now() - enteredAt));
      setTimeout(function () {
        if (loaderEl) loaderEl.classList.add('is-done');
        body.classList.add('is-entered');
        measureAll();
      }, wait);
    }

    if (REDUCED) {
      setTimeout(function () {
        if (loaderEl) loaderEl.classList.add('is-done');
        body.classList.add('is-entered');
      }, 250);
    } else {
      var safetyTimer = setTimeout(enterSite, 6500);
      var pollAssets = setInterval(function () {
        if (player && player.loadedCount >= SEQ.sheetCount) {
          clearInterval(pollAssets);
          clearTimeout(safetyTimer);
          enterSite();
        }
      }, 100);
    }

    /* ----- HUD helpers ----- */
    var hudFrameCache = '', hudTimeCache = '', lastDim = -1, lastProg = -1;

    function updateChrome(frameInt, dim) {
      if (hudFrame) {
        var s = pad(frameInt + 1, 3) + ' / ' + SEQ.count;
        if (s !== hudFrameCache) { hudFrame.textContent = s; hudFrameCache = s; }
      }
      if (hudTime) {
        var sec = Math.floor(frameInt / SEQ.fps);
        var fr = frameInt % SEQ.fps;
        var tc = pad(Math.floor(sec / 60), 2) + ':' + pad(sec % 60, 2) + ':' + pad(fr, 2);
        if (tc !== hudTimeCache) { hudTime.textContent = tc; hudTimeCache = tc; }
      }
      if (dim !== lastDim && dimEl) {
        dimEl.style.opacity = dim.toFixed(3);
        lastDim = dim;
      }
    }

    /* ----- Nav behavior + active section ----- */
    var navEl = document.querySelector('.nav');
    var navLinks = {};
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      navLinks[a.getAttribute('data-nav')] = a;
    });
    var lastScrollY = window.scrollY;
    var activeId = '';

    function setActive(id) {
      if (id === activeId) return;
      activeId = id;
      Object.keys(navLinks).forEach(function (k) {
        if (k === id) navLinks[k].setAttribute('data-active', '');
        else navLinks[k].removeAttribute('data-active');
      });
    }

    function onScrollChrome() {
      var y = window.scrollY;
      var vh = window.innerHeight;

      if (navEl) {
        navEl.classList.toggle('is-solid', y > 60);
        if (y > lastScrollY + 6 && y > 320 && !body.classList.contains('menu-open')) {
          navEl.classList.add('is-hidden');
        } else if (y < lastScrollY - 6) {
          navEl.classList.remove('is-hidden');
        }
      }

      /* progress */
      if (progressBar) {
        var pr = clamp(y / docEnd, 0, 1);
        if (Math.abs(pr - lastProg) > 0.0015) {
          progressBar.style.transform = 'scaleX(' + pr.toFixed(4) + ')';
          lastProg = pr;
        }
      }

      /* active nav item */
      var probe = y + vh * 0.42;
      var cur = '';
      for (var i = 0; i < secMeta.length; i++) {
        if (probe >= secMeta[i].top && probe < secMeta[i].top + secMeta[i].h) { cur = secMeta[i].id; break; }
      }
      setActive(cur);

      /* HUD fades out once footer arrives */
      body.classList.toggle('hud-hidden', y + vh > footerTopAbs + 60);

      lastScrollY = y;
    }
    window.addEventListener('scroll', onScrollChrome, { passive: true });

    /* ----- Render loop ----- */
    var current = 0;
    var lastTime = performance.now();
    var lastTitleShift = -1;

    function tick(now) {
      var dt = Math.min(64, now - lastTime) / 16.667;
      lastTime = now;

      var y = window.scrollY || window.pageYOffset;
      var L = lookup(y);

      var diff = L.f - current;
      if (Math.abs(diff) > 0.002) {
        current += diff * (1 - Math.pow(1 - 0.16, dt));
      } else {
        current = L.f;
      }

      var drawn = player.draw(current, L.c);
      if (drawn >= 0) updateChrome(drawn, L.c.d);

      /* Hero copy drifts up + fades as its pin ends */
      if (heroSection && titleEl && heroLen > 0) {
        var hp = clamp((y - heroTopAbs) / heroLen, 0, 1);
        var shift = Math.max(0, (hp - 0.45) / 0.55);
        if (Math.abs(shift - lastTitleShift) > 0.004) {
          titleEl.style.transform = 'translateY(' + (-shift * 9).toFixed(2) + '%)';
          titleEl.style.opacity = String(1 - shift * 0.92);
          if (metaRowEl) metaRowEl.style.opacity = String(1 - Math.min(1, shift * 1.15));
          lastTitleShift = shift;
        }
      }

      requestAnimationFrame(tick);
    }

    if (player && !REDUCED) {
      requestAnimationFrame(function (t) { lastTime = t; requestAnimationFrame(tick); });
    }

    /* ----- Geometry measurement triggers ----- */
    var resizeTimer = null;
    function queueMeasure() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (player) player.resize();
        measureAll();
        onScrollChrome();
      }, 140);
    }
    window.addEventListener('resize', queueMeasure, { passive: true });
    window.addEventListener('orientationchange', queueMeasure, { passive: true });
    window.addEventListener('load', function () { measureAll(); onScrollChrome(); });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { measureAll(); onScrollChrome(); }).catch(function () {});
    }
    measureAll();
    onScrollChrome();

    /* ----- Mobile menu ----- */
    var burger = document.querySelector('.burger');
    var menuEl = document.querySelector('.menu');
    var menuLinks = menuEl ? menuEl.querySelectorAll('a') : [];

    function setMenu(open) {
      body.classList.toggle('menu-open', open);
      body.classList.toggle('is-locked', open);
      if (burger) {
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      }
      if (menuEl) menuEl.setAttribute('aria-hidden', open ? 'false' : 'true');
      if (open && menuLinks.length) menuLinks[0].focus({ preventScroll: true });
    }

    if (burger) burger.addEventListener('click', function () {
      setMenu(!body.classList.contains('menu-open'));
    });

    menuLinks.forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && body.classList.contains('menu-open')) {
        setMenu(false);
        if (burger) burger.focus();
      }
    });

    /* ----- Reveal on scroll ----- */
    var revealEls = document.querySelectorAll('[data-reveal]');
    if ('IntersectionObserver' in window && !REDUCED) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' });
      revealEls.forEach(function (el) { io.observe(el); });
    } else {
      revealEls.forEach(function (el) { el.classList.add('is-in'); });
    }

    /* ----- Custom cursor + magnetic buttons ----- */
    if (FINE_POINTER && !REDUCED) {
      var dot = document.querySelector('.cursor-dot');
      var ring = document.querySelector('.cursor-ring');
      var mx = -100, my = -100, rx = -100, ry = -100;
      var seen = false;

      document.addEventListener('mousemove', function (e) {
        mx = e.clientX;
        my = e.clientY;
        if (!seen) { seen = true; rx = mx; ry = my; body.classList.add('has-cursor'); }
      }, { passive: true });

      document.documentElement.addEventListener('mouseleave', function () {
        body.classList.remove('has-cursor');
        seen = false;
      });

      (function cursorLoop() {
        rx += (mx - rx) * 0.18;
        ry += (my - ry) * 0.18;
        if (dot) dot.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
        if (ring) ring.style.transform = 'translate(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px)';
        requestAnimationFrame(cursorLoop);
      })();

      document.querySelectorAll('a, button, .cap-row, .edu-row').forEach(function (el) {
        el.addEventListener('mouseenter', function () { if (ring) ring.classList.add('is-active'); });
        el.addEventListener('mouseleave', function () { if (ring) ring.classList.remove('is-active'); });
      });

      /* Magnetic pull on primary buttons */
      document.querySelectorAll('.magnet').forEach(function (el) {
        el.addEventListener('mousemove', function (e) {
          var r = el.getBoundingClientRect();
          var dx = e.clientX - (r.left + r.width / 2);
          var dy = e.clientY - (r.top + r.height / 2);
          el.style.transform = 'translate(' + (dx * 0.16).toFixed(1) + 'px,' + (dy * 0.22).toFixed(1) + 'px)';
        });
        el.addEventListener('mouseleave', function () {
          el.style.transform = '';
        });
      });
    }

    /* ----- Footer year ----- */
    var yearEl = document.getElementById('year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
  });
})();