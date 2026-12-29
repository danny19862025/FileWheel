for (const code of document.querySelectorAll('pre > code')) {
  const block = document.createElement('div');
  block.className = 'cmd';
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = tr('Copy');
  button.setAttribute('aria-live', 'polite');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = tr('Copied');
    } catch (error) {
      console.warn('Copy failed:', error);
      getSelection().selectAllChildren(code);
      button.textContent = tr('Selected');
    }
    setTimeout(() => { button.textContent = tr('Copy'); }, 1600);
  });
  const pre = code.parentElement;
  pre.tabIndex = 0;
  pre.replaceWith(block);
  block.append(pre, button);
}

const usesLinux = /Linux|X11/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent);
if (usesLinux) {
  document.getElementById('os-linux').checked = true;
  for (const button of document.querySelectorAll('.cta-row .btn')) {
    button.classList.toggle('btn-primary', button.dataset.os === 'linux');
    button.classList.toggle('btn-ghost', button.dataset.os !== 'linux');
  }
}

// The steps for the other system are hidden, so a link to them has to pick that system first.
function showLinkedSystem(hash) {
  const radio = document.getElementById(`os-${hash.slice(1)}`);
  if (!radio) return;
  radio.checked = true;
  document.querySelector(hash).scrollIntoView();
}
document.querySelector('.cta-row a[href="#linux"]').addEventListener('click', () => showLinkedSystem('#linux'));
addEventListener('hashchange', () => showLinkedSystem(location.hash));
showLinkedSystem(location.hash);
