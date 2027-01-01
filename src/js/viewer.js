// src/js/viewer.js — shared by the home preview and the public galleries.
import { pictureURL } from './publications.js';

export function setIllustrationText(tile, item) {
  tile.dataset.caption = item.showTitle ? item.title.trim() : '';
  tile.querySelector('img').alt = item.imageAlt.trim();
}

export function pictureTile(item) {
  const tile = document.createElement('a');
  tile.className = 'gallery-tile';
  tile.href = pictureURL(item.photo);
  tile.dataset.id = item.id;
  tile.style.flexGrow = 100 * item.photo.width / item.photo.height;
  const image = new Image(item.photo.width, item.photo.height);
  image.loading = 'lazy';
  image.src = tile.href;
  tile.append(image);
  if (item.section === 'cakes') {
    tile.dataset.caption = item.title;
    image.alt = item.imageAlt;
  } else {
    setIllustrationText(tile, item);
  }
  return tile;
}

export function enableViewer(gallery) {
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
    lightbox.caption.hidden = !lightbox.caption.textContent;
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

  gallery.addEventListener('click', event => {
    const tile = event.target.closest('.gallery-tile');
    if (!tile || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    items = [...gallery.querySelectorAll('.gallery-tile')];
    openLightbox(items.indexOf(tile), tile);
  });

  // An original may already be open when its saved title and description arrive.
  return function refreshViewer() {
    if (lightbox?.overlay.open) showCurrent();
  };
}
