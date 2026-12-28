// src/js/gallery.js — make each static gallery a separate keyboard and touch viewer.
(() => {
  let items = [];
  let lightbox = null;
  let currentIndex = 0;
  let lastFocused = null;

  function buildLightbox() {
    const overlay = document.createElement('dialog');
    overlay.className = 'lightbox';
    overlay.addEventListener('close', () => {
      document.removeEventListener('keydown', onKeydown);
      lastFocused?.focus({ preventScroll: true });
    });
    overlay.setAttribute('aria-label', 'Image viewer');

    const figure = document.createElement('figure');
    figure.className = 'lightbox-figure';
    const img = document.createElement('img');
    img.className = 'lightbox-img';
    const caption = document.createElement('figcaption');
    caption.className = 'lightbox-caption';
    figure.append(img, caption);

    const makeButton = (className, label, text) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lightbox-btn ${className}`;
      btn.setAttribute('aria-label', label);
      btn.textContent = text;
      return btn;
    };
    const close = makeButton('lightbox-close', 'Close', '×');
    const prev = makeButton('lightbox-prev', 'Previous image', '‹');
    const next = makeButton('lightbox-next', 'Next image', '›');

    close.addEventListener('click', closeLightbox);
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeLightbox();
    });

    let touchStartX = null;
    overlay.addEventListener('touchstart', (event) => {
      touchStartX = event.changedTouches[0].clientX;
    }, { passive: true });
    overlay.addEventListener('touchend', (event) => {
      if (touchStartX === null) return;
      const delta = event.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(delta) > 50) step(delta > 0 ? -1 : 1);
    }, { passive: true });

    overlay.append(figure, close, prev, next);
    document.body.appendChild(overlay);
    return { overlay, img, caption, close };
  }

  function showCurrent() {
    const item = items[currentIndex];
    lightbox.img.src = item.href;
    lightbox.img.alt = item.querySelector('img').alt;
    lightbox.caption.textContent = item.dataset.caption || '';
  }

  function step(direction) {
    currentIndex = (currentIndex + direction + items.length) % items.length;
    showCurrent();
  }

  function onKeydown(event) {
    if (event.key === 'Escape') closeLightbox();
    else if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'ArrowRight') step(1);
  }

  function openLightbox(index, trigger) {
    if (!lightbox) lightbox = buildLightbox();
    lastFocused = trigger;
    currentIndex = index;
    showCurrent();
    lightbox.overlay.showModal();
    document.addEventListener('keydown', onKeydown);
    lightbox.close.focus();
  }

  function closeLightbox() {
    lightbox.overlay.close();
  }

  for (const gallery of document.querySelectorAll('.gallery')) {
    const tiles = [...gallery.querySelectorAll('.gallery-tile')];
    tiles.forEach((tile, index) => {
      tile.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        items = tiles;
        openLightbox(index, tile);
      });
    });
  }
})();
