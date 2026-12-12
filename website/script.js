(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const hero = document.getElementById('hero');
  const heroTitle = document.querySelector('[data-reveal-words]');

  /**
   * 1. Split hero headline into masked words while preserving inline wrappers
   *    (such as <span class="text-accent">) and clean screen-reader text.
   */
  function splitHeroWords(heading) {
    if (!heading || heading.dataset.wordsSplit === 'true') return;

    const fullText = heading.textContent.replace(/\s+/g, ' ').trim();
    heading.setAttribute('aria-label', fullText);

    const fragment = document.createDocumentFragment();
    let wordIndex = 0;

    function processNode(node, extraClass = '') {
      if (node.nodeType === Node.TEXT_NODE) {
        const tokens = node.textContent.split(/(\s+)/);
        for (const token of tokens) {
          if (!token) continue;
          if (/^\s+$/.test(token)) {
            fragment.appendChild(document.createTextNode(' '));
          } else {
            const mask = document.createElement('span');
            mask.className = 'word-mask';
            mask.setAttribute('aria-hidden', 'true');

            const word = document.createElement('span');
            word.className = extraClass ? `word ${extraClass}` : 'word';
            word.style.setProperty('--word-index', String(wordIndex));
            word.textContent = token;

            mask.appendChild(word);
            fragment.appendChild(mask);
            wordIndex += 1;
          }
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const cls = node.getAttribute('class') || '';
        for (const child of Array.from(node.childNodes)) {
          processNode(child, cls);
        }
      }
    }

    for (const child of Array.from(heading.childNodes)) {
      processNode(child);
    }

    heading.textContent = '';
    heading.appendChild(fragment);
    heading.dataset.wordsSplit = 'true';
  }

  /**
   * Release will-change after transitions finish so idle layers stay light.
   */
  function settleAfterTransition(element, fallbackMs = 1500) {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      element.classList.add('is-settled');
    };
    element.addEventListener('transitionend', done, { once: true });
    window.setTimeout(done, fallbackMs);
  }

  /**
   * Reveal everything immediately (used when reduced motion is enabled or
   * IntersectionObserver is unavailable).
   */
  function revealAllImmediately() {
    root.classList.remove('js-reveal');
    if (hero) hero.classList.add('is-loaded');
    document.querySelectorAll('.reveal-section, .stagger-card, .reveal-wipe').forEach((el) => {
      el.classList.add('is-visible', 'is-settled');
    });
  }

  /**
   * Set up all reveal animations via IntersectionObserver.
   */
  function initReveals() {
    if (reducedMotionQuery.matches || !('IntersectionObserver' in window)) {
      revealAllImmediately();
      return;
    }

    // Hero word-by-word load animation
    splitHeroWords(heroTitle);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (hero) {
          hero.classList.add('is-loaded');
          hero.querySelectorAll('.word, .hero-fade').forEach((el) => {
            settleAfterTransition(el, 1600);
          });
        }
      });
    });

    // Sections fade in as they scroll into view
    const sectionObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          settleAfterTransition(entry.target, 1100);
          observer.unobserve(entry.target);
        }
      },
      {
        threshold: 0.08,
        rootMargin: '0px 0px -6% 0px',
      }
    );

    document.querySelectorAll('.reveal-section').forEach((section) => {
      sectionObserver.observe(section);
    });

    // Cards appear one after another (staggered per intersecting batch)
    const allCards = Array.from(document.querySelectorAll('.stagger-card'));
    const cardOrder = new Map(allCards.map((card, i) => [card, i]));

    const cardObserver = new IntersectionObserver(
      (entries, observer) => {
        const entering = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => (cardOrder.get(a.target) || 0) - (cardOrder.get(b.target) || 0));

        entering.forEach((entry, batchIndex) => {
          const card = entry.target;
          const delayMs = batchIndex * 95;
          card.style.setProperty('--stagger-delay', `${delayMs}ms`);
          card.classList.add('is-visible');
          settleAfterTransition(card, delayMs + 1000);
          observer.unobserve(card);
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -4% 0px',
      }
    );

    allCards.forEach((card) => cardObserver.observe(card));

    // Images unmask with a smooth wipe
    const wipeObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          const img = entry.target.querySelector('img');
          const curtain = entry.target.querySelector('.wipe-curtain');
          if (img) settleAfterTransition(img, 1400);
          if (curtain) settleAfterTransition(curtain, 1400);
          observer.unobserve(entry.target);
        }
      },
      {
        threshold: 0.18,
        rootMargin: '0px 0px -6% 0px',
      }
    );

    document.querySelectorAll('[data-wipe]').forEach((frame) => {
      wipeObserver.observe(frame);
    });

    // Respond dynamically if the user enables prefers-reduced-motion mid-session
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', (event) => {
        if (event.matches) {
          sectionObserver.disconnect();
          cardObserver.disconnect();
          wipeObserver.disconnect();
          revealAllImmediately();
        }
      });
    }
  }

  /**
   * Subtle sticky header border via IntersectionObserver sentinel (no scroll listener).
   */
  function initHeaderState() {
    const header = document.getElementById('site-header');
    const sentinel = document.querySelector('.top-sentinel');
    if (!header || !sentinel || !('IntersectionObserver' in window)) return;

    const sentinelObserver = new IntersectionObserver(
      (entries) => {
        const atTop = entries[0]?.isIntersecting ?? true;
        header.classList.toggle('is-scrolled', !atTop);
      },
      { threshold: 0 }
    );

    sentinelObserver.observe(sentinel);
  }

  /**
   * Accessible mobile navigation drawer.
   */
  function initMobileNav() {
    const toggle = document.querySelector('.menu-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    if (!toggle || !mobileNav) return;

    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      mobileNav.hidden = !open;
    };

    toggle.addEventListener('click', () => {
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      setOpen(!isOpen);
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setOpen(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  /**
   * Minimal CTA quick-install command switcher & clipboard copy.
   */
  function initInstallBox() {
    const tabs = Array.from(document.querySelectorAll('.install-tab'));
    const codeEl = document.getElementById('install-code');
    const copyBtn = document.getElementById('copy-btn');
    const copyLabel = copyBtn?.querySelector('.copy-label');
    if (!tabs.length || !codeEl || !copyBtn || !copyLabel) return;

    let resetTimer = null;

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        codeEl.textContent = tab.dataset.cmd || '';
        copyLabel.textContent = 'Copy';
        copyBtn.classList.remove('is-copied');
      });
    });

    copyBtn.addEventListener('click', async () => {
      const text = codeEl.textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        copyLabel.textContent = 'Copied';
        copyBtn.classList.add('is-copied');
      } catch {
        // Fallback selection if clipboard API is restricted on non-HTTPS origins
        const range = document.createRange();
        range.selectNodeContents(codeEl);
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
        copyLabel.textContent = 'Selected';
      }

      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        copyLabel.textContent = 'Copy';
        copyBtn.classList.remove('is-copied');
      }, 2000);
    });
  }

  initReveals();
  initHeaderState();
  initMobileNav();
  initInstallBox();
})();
