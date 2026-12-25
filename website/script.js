(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktopNavQuery = window.matchMedia('(min-width: 781px)');
  const root = document.documentElement;
  const hero = document.getElementById('hero');
  const heroTitle = document.querySelector('[data-reveal-words]');

  /**
   * Split headline into masked words while preserving inline accent spans
   * and an uninterrupted aria-label for screen readers.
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
   * Release will-change after an element's own transition finishes (ignoring bubbled child events).
   */
  function settleAfterTransition(element, fallbackMs = 1500) {
    let settled = false;
    let timerId = null;

    const done = () => {
      if (settled) return;
      settled = true;
      element.removeEventListener('transitionend', onTransitionEnd);
      if (timerId !== null) window.clearTimeout(timerId);
      element.classList.add('is-settled');
    };

    const onTransitionEnd = (event) => {
      if (event.target !== element) return;
      done();
    };

    element.addEventListener('transitionend', onTransitionEnd);
    timerId = window.setTimeout(done, fallbackMs);
  }

  function revealAllImmediately() {
    root.classList.remove('js-reveal');
    if (hero) hero.classList.add('is-loaded');
    document.querySelectorAll('.reveal-section, .stagger-card, .reveal-wipe').forEach((el) => {
      el.classList.add('is-visible', 'is-settled');
    });
  }

  function revealHero() {
    splitHeroWords(heroTitle);

    // Double rAF ensures initial hidden transforms commit before transitioning.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!hero) return;
        hero.classList.add('is-loaded');
        hero.querySelectorAll('.word, .hero-fade').forEach((el) => {
          settleAfterTransition(el, 1600);
        });
      });
    });
  }

  function observeSections() {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          settleAfterTransition(entry.target, 1100);
          obs.unobserve(entry.target);
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px -40px 0px' }
    );

    document.querySelectorAll('.reveal-section').forEach((section) => {
      observer.observe(section);
    });
    return observer;
  }

  function observeStaggerCards() {
    const allCards = Array.from(document.querySelectorAll('.stagger-card'));
    const cardOrder = new Map(allCards.map((card, i) => [card, i]));

    const observer = new IntersectionObserver(
      (entries, obs) => {
        const entering = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => (cardOrder.get(a.target) || 0) - (cardOrder.get(b.target) || 0));

        entering.forEach((entry, batchIndex) => {
          const card = entry.target;
          const delayMs = batchIndex * 90;
          card.style.setProperty('--stagger-delay', `${delayMs}ms`);
          card.classList.add('is-visible');
          settleAfterTransition(card, delayMs + 1000);
          obs.unobserve(card);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );

    allCards.forEach((card) => observer.observe(card));
    return observer;
  }

  function observeWipes() {
    const observer = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-visible');
          const img = entry.target.querySelector('img');
          const curtain = entry.target.querySelector('.wipe-curtain');
          if (img) settleAfterTransition(img, 1400);
          if (curtain) settleAfterTransition(curtain, 1400);
          obs.unobserve(entry.target);
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -32px 0px' }
    );

    document.querySelectorAll('[data-wipe]').forEach((frame) => {
      observer.observe(frame);
    });
    return observer;
  }

  function initReveals() {
    if (reducedMotionQuery.matches || !('IntersectionObserver' in window)) {
      revealAllImmediately();
      return;
    }

    revealHero();
    const observers = [observeSections(), observeStaggerCards(), observeWipes()];

    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', (event) => {
        if (!event.matches) return;
        observers.forEach((obs) => obs.disconnect());
        revealAllImmediately();
      });
    }
  }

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

    if (typeof desktopNavQuery.addEventListener === 'function') {
      desktopNavQuery.addEventListener('change', (event) => {
        if (event.matches) setOpen(false);
      });
    }
  }

  function initCopyCommand() {
    const codeEl = document.getElementById('cli-cmd');
    const copyBtn = document.getElementById('copy-btn');
    const copyLabel = copyBtn?.querySelector('.copy-label');
    if (!codeEl || !copyBtn || !copyLabel) return;

    let resetTimer = null;

    copyBtn.addEventListener('click', async () => {
      const text = codeEl.textContent.trim();
      try {
        await navigator.clipboard.writeText(text);
        copyLabel.textContent = tr('Copied');
        copyBtn.classList.add('is-copied');
      } catch {
        const range = document.createRange();
        range.selectNodeContents(codeEl);
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
        }
        copyLabel.textContent = tr('Selected');
      }

      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        copyLabel.textContent = tr('Copy');
        copyBtn.classList.remove('is-copied');
      }, 2000);
    });
  }

  initReveals();
  initHeaderState();
  initMobileNav();
  initCopyCommand();
})();
