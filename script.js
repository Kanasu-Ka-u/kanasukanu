// Kanasu Kāṇu — interactions
(function () {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Scroll progress bar */
  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.prepend(progress);

  function updateProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const value = max > 0 ? (window.scrollY / max) * 100 : 0;
    progress.style.setProperty('--progress', value.toFixed(2) + '%');
  }
  updateProgress();
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress);

  /* Reveal on scroll */
  const revealEls = document.querySelectorAll('.reveal');
  function showAll() {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -45px 0px' });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  } else {
    showAll();
  }
  setTimeout(function () {
    revealEls.forEach(function (el) {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('in');
    });
  }, 120);

  /* Counters — start when visible */
  document.querySelectorAll('[data-count]').forEach(function (el) {
    const target = parseFloat(el.getAttribute('data-count'));
    const suffix = el.getAttribute('data-suffix') || '';
    function run() {
      const duration = 1100;
      const start = performance.now();
      function tick(now) {
        const p = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
    if ('IntersectionObserver' in window) {
      const co = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) { run(); co.unobserve(el); }
        });
      }, { threshold: 0.6 });
      co.observe(el);
    } else {
      run();
    }
  });

  /* Video behaviour */
  const heroVideo = document.querySelector('.hero-video');
  if (heroVideo) {
    heroVideo.play().catch(function () {});
  }

  const filmVideo = document.querySelector('[data-scroll-video]');
  if (filmVideo) {
    if (!reduceMotion) {
      if ('IntersectionObserver' in window) {
        const vo = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting && !document.hidden) {
              filmVideo.play().catch(function () {});
            } else {
              filmVideo.pause();
            }
          });
        }, { threshold: 0.22 });
        vo.observe(filmVideo);
      } else {
        filmVideo.play().catch(function () {});
      }
    } else {
      filmVideo.removeAttribute('autoplay');
      filmVideo.pause();
    }
  }

  document.querySelectorAll('video[playsinline]').forEach(function (video) {
    if (video === filmVideo || video === heroVideo) return;
    if (video.hasAttribute('controls') || !video.muted) return;
    if (!('IntersectionObserver' in window)) return;
    const vo2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          video.play().catch(function () {});
        } else {
          video.pause();
        }
      });
    }, { threshold: 0.35 });
    vo2.observe(video);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && filmVideo) filmVideo.pause();
  });

  /* Sticky nav state */
  const nav = document.querySelector('nav');
  if (nav) {
    function navState() {
      nav.classList.toggle('nav-scrolled', window.scrollY > 18);
    }
    navState();
    window.addEventListener('scroll', navState, { passive: true });
  }

  /* Mobile menu */
  (function () {
    if (!nav) return;
    const links = nav.querySelector('.navlinks');
    if (!links) return;
    const host = nav.querySelector('.nav-inner') || nav;

    const btn = document.createElement('button');
    btn.className = 'hamburger';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'mobileMenu');
    btn.innerHTML = '<span></span><span></span><span></span>';
    host.appendChild(btn);

    const menu = document.createElement('div');
    menu.className = 'mobile-menu';
    menu.id = 'mobileMenu';
    menu.setAttribute('aria-hidden', 'true');
    menu.innerHTML =
      '<button class="close-btn" type="button" aria-label="Close menu">✕</button>' +
      '<div class="mobile-menu-links">' + links.innerHTML + '</div>' +
      '<div class="mobile-menu-foot"><a href="https://wa.me/916361222162">WhatsApp us ↗</a><span>Kanasu Kāṇu · Build more.</span></div>';
    document.body.appendChild(menu);

    function openMenu() {
      menu.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
      menu.setAttribute('aria-hidden', 'false');
      document.body.classList.add('menu-open');
      const first = menu.querySelector('a');
      if (first) first.focus();
    }
    function closeMenu() {
      menu.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('menu-open');
    }

    btn.addEventListener('click', function () {
      if (menu.classList.contains('open')) closeMenu(); else openMenu();
    });
    const closeBtn = menu.querySelector('.close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeMenu);
    menu.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', closeMenu);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('open')) closeMenu();
    });

    /* Highlight current page */
    const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    links.querySelectorAll('a').forEach(function (a) {
      const href = (a.getAttribute('href') || '').split('/').pop().toLowerCase();
      if (href && href === file && file !== 'index.html' && !a.classList.contains('cta-nav')) a.classList.add('active');
    });
  })();

  /* Gentle 3D tilt for framed media */
  if (!reduceMotion && window.matchMedia('(pointer:fine)').matches) {
    document.querySelectorAll('.tilt').forEach(function (el) {
      const base = el.classList.contains('hero-frame') ? 1.6 : 0;
      el.addEventListener('mousemove', function (e) {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(950px) rotate(' + base + 'deg) rotateY(' + (px * 6).toFixed(2) + 'deg) rotateX(' + (-py * 6).toFixed(2) + 'deg)';
      });
      el.addEventListener('mouseleave', function () { el.style.transform = ''; });
    });
  }

  /* Footer year stays current */
  document.querySelectorAll('.footer-bottom span').forEach(function (s) {
    s.textContent = s.textContent.replace(/©\s*\d{4}/, '© ' + new Date().getFullYear());
  });
})();
