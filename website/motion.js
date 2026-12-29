// Elements below the first screen start hidden and animate in once when scrolled to.
// Without this script, or with reduced motion on, everything is simply visible.
function splitWords(heading) {
  const words = heading.textContent.split(' ');
  heading.replaceChildren(...words.flatMap((word, index) => {
    const mask = document.createElement('span');
    const inner = document.createElement('span');
    mask.className = 'word-mask';
    inner.style.setProperty('--i', index);
    inner.textContent = word;
    mask.append(inner);
    return index ? [' ', mask] : [mask];
  }));
}

function startReveals() {
  const effects = {
    'reveal-words': '.section-head h2',
    'reveal-up': '.section-head .lede, .part > h3, .part-note, .os-pick',
    'reveal-step': '.part > ol > li',
    'reveal-group': '.specs, .features, .about, tbody, .faq',
  };
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -10% 0px' });

  for (const [effect, selector] of Object.entries(effects)) {
    for (const element of document.querySelectorAll(selector)) {
      if (element.getBoundingClientRect().top < innerHeight) continue;
      if (effect === 'reveal-words') splitWords(element);
      if (effect === 'reveal-group') [...element.children].forEach((child, i) => child.style.setProperty('--i', i));
      element.classList.add(effect);
      observer.observe(element);
    }
  }
}

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) startReveals();
