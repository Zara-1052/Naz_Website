// src/js/gallery.js — make each static gallery a separate keyboard and touch viewer.
import { publications, showWarning } from './publications.js';
import { enableViewer, pictureTile, setIllustrationText } from './viewer.js';
import { rowLengths } from './rows.js';

function addPublications(gallery, additions, isArt, order) {
  const links = additions.map(pictureTile);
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

const gallery = document.querySelector('.portfolio, .cakes');
const refreshViewer = enableViewer(gallery);
const home = gallery.classList.contains('portfolio');
const section = home ? 'portfolio' : 'cakes';

publications().then(feed => {
  const extras = feed.items.filter(entry => entry.section === section);
  if (home) {
    document.querySelector('.hero-tagline').textContent = feed.intro;
    document.querySelector('meta[name="description"]').content = feed.intro;
    for (const item of feed.originalArt) {
      const tile = gallery.querySelector(`a[href="${item.id}"]`);
      setIllustrationText(tile, item);
    }
    refreshViewer();
  }
  const reordered = home && [...gallery.querySelectorAll('a')].some((a, i) => a.getAttribute('href') !== feed.order[i]);
  if (extras.length || reordered) addPublications(gallery, extras, home, feed.order);
}).catch(() => showWarning(gallery));
