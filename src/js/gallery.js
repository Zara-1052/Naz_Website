// src/js/gallery.js — make each static gallery a separate keyboard and touch viewer.
import { publications, pictureURL, showWarning } from './publications.js';
import { rowLengths } from './rows.js';

function addPublications(gallery, additions, isArt, order) {
  const links = additions.map(entry => {
    const tile = document.createElement('a');
    tile.className = 'gallery-tile';
    tile.href = pictureURL(entry.photo);
    tile.dataset.id = entry.id;
    tile.dataset.caption = entry.title;
    tile.style.flexGrow = 100 * entry.photo.width / entry.photo.height;
    const image = new Image(entry.photo.width, entry.photo.height);
    image.alt = entry.imageAlt;
    image.loading = 'lazy';
    image.src = tile.href;
    tile.append(image);
    return tile;
  });
  links.push(...gallery.querySelectorAll('a'));
  if (isArt) {
    const rank = new Map(order.map((key, index) => [key, index]));
    const position = tile => rank.get(tile.dataset.id || tile.getAttribute('href')) ?? Infinity;
    links.sort((a, b) => position(a) - position(b));
  }
  gallery.replaceChildren(...links);
  for (const [columns, className] of [[3, 'wide-break'], [isArt ? 1 : 2, 'small-break']]) {
    let index = 0;
    for (const count of rowLengths(links.length, columns)) {
      index += count;
      if (index === links.length) break;
      const marker = document.createElement('span');
      marker.className = className;
      links[index].before(marker);
    }
  }
}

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
    gallery.addEventListener('click', event => {
      const tile = event.target.closest('.gallery-tile');
      if (!tile || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      items = [...gallery.querySelectorAll('.gallery-tile')];
      openLightbox(items.indexOf(tile), tile);
    });
  }

  const gallery = document.querySelector('.portfolio, .cakes');
  const section = gallery.classList.contains('portfolio') ? 'portfolio' : 'cakes';
  publications().then(feed => {
    const extras = feed.items.filter(entry => entry.section === section);
    const home = section === 'portfolio';
    if (home) {
      document.querySelector('.hero-tagline').textContent = feed.intro;
      document.querySelector('meta[name="description"]').content = feed.intro;
    }
    const reordered = home && [...gallery.querySelectorAll('a')].some((a, i) => a.getAttribute('href') !== feed.order[i]);
    if (extras.length || reordered) addPublications(gallery, extras, home, feed.order);
  }).catch(() => showWarning(gallery));
})();
