// scripts/gallery.mjs
import path from 'node:path';
import sharp from 'sharp';

function escapeText(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Equal heights within each row, with widths proportional to the originals.
// Avoid leaving a lone image to fill a wide final row.
export function rowLengths(count, columns) {
  const lengths = [];
  while (count > 0) {
    const size = columns === 3 && count === 4 ? 2 : Math.min(count, columns);
    lengths.push(size);
    count -= size;
  }
  return lengths;
}

export function galleryMarkup(name, items) {
  const originals = name === 'portfolio';
  const desktop = rowLengths(items.length, 3);
  const mobile = rowLengths(items.length, originals ? 1 : 2);
  let desktopEnd = desktop.shift();
  let mobileEnd = mobile.shift();
  const tiles = items.map(({src, w, h, alt, caption}, i) => {
    const breaks = [];
    if (i === desktopEnd) {
      breaks.push('wide-break');
      desktopEnd += desktop.shift();
    }
    if (i === mobileEnd) {
      breaks.push('small-break');
      mobileEnd += mobile.shift();
    }
    const sizes = originals ? '(max-width: 680px) 100vw, (min-width: 1200px) 600px, 50vw' : '50vw';
    const widths = [480, 880, 1440].filter(width => width < w);
    const candidates = widths.map(width => src + '-' + width + '.webp ' + width + 'w');
    candidates.push(src + ' ' + w + 'w');
    const loading = originals && i < 2 ? 'eager' : 'lazy';
    const split = breaks.length ? '<span class="' + breaks.join(' ') + '"></span>' : '';
    return `${split}<a class="gallery-tile" href="${src}" style="flex-grow:${100 * w / h}" data-caption="${escapeText(caption || '')}">
      <img src="${src}" srcset="${candidates.join(', ')}" sizes="${sizes}" loading="${loading}" width="${w}" height="${h}" alt="${escapeText(alt)}">
    </a>`;
  });
  return `<div class="gallery ${name}">${tiles.join('\n')}</div>`;
}

// Both brand JPEGs were exported on white. Fade only near-white pixels at
// the paper boundary so the ink can sit directly on the page and in tabs.
async function brandAsset(photos, source, region, output) {
  const {data, info} = await sharp(path.join(photos, source)).extract(region)
    .ensureAlpha().raw().toBuffer({resolveWithObject: true});
  for (let i = 0; i < data.length; i += 4) {
    const darkest = Math.min(data[i], data[i + 1], data[i + 2]);
    if (darkest > 232) data[i + 3] = Math.max(0, (250 - darkest) * 14);
  }
  await sharp(data, {raw: info}).png().toFile(path.join(photos, output));
}

export async function prepareImages(dist, images) {
  const photos = path.join(dist, 'photos');
  // The JPEGs have generous white margins. Keep a small bleed around the ink.
  await brandAsset(photos, 'turtle-mark.jpg', {left: 725, top: 636, width: 477, height: 464}, 'mark.png');
  await brandAsset(photos, 'naz-lettering.jpg', {left: 13, top: 43, width: 711, height: 147}, 'name.png');
  await sharp(path.join(photos, 'portrait.jpg')).resize(720).webp({quality: 92}).toFile(path.join(photos, 'portrait.webp'));
  for (const {src, w} of images) {
    const original = path.join(dist, src);
    for (const width of [480, 880, 1440]) {
      if (width >= w) continue;
      const output = original + '-' + width + '.webp';
      await sharp(original).resize(width).webp({quality: 90}).toFile(output);
    }
  }
}
