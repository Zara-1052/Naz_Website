// src/js/home-editor.js
import { publications, pictureURL } from './publications.js';
import { rowLengths } from './rows.js';

const byId = id => document.getElementById(id);
const practice = location.pathname.startsWith('/practice');
const intro = byId('intro');
const message = byId('message');
const images = new Map();
let feed;
let order;
let busy = false;

function renderOrder() {
  const rows = order.map((key, index) => {
    const image = images.get(key);
    const row = document.createElement('li');
    const thumbnail = new Image();
    thumbnail.alt = '';
    thumbnail.src = image.thumb;
    const name = document.createElement('span');
    name.textContent = (index + 1) + '. ' + image.title;
    row.append(thumbnail, name);
    for (const step of [-1, 1]) {
      const target = index + step;
      const move = document.createElement('button');
      move.textContent = step < 0 ? '↑' : '↓';
      move.setAttribute('aria-label', 'Move ' + image.title + (step < 0 ? ' earlier' : ' later'));
      move.disabled = target < 0 || target >= order.length;
      move.onclick = () => {
        [order[index], order[target]] = [order[target], order[index]];
        renderOrder();
        const buttons = byId('order').children[target].querySelectorAll('button');
        const preferred = buttons[step < 0 ? 0 : 1];
        (preferred.disabled ? [...buttons].find(b => !b.disabled) : preferred).focus({preventScroll: true});
        byId('order').children[target].scrollIntoView({block:'nearest'});
        message.textContent = image.title + ' is now number ' + (target + 1) + ' in your preview.';
      };
      row.append(move);
    }
    return row;
  });
  byId('order').replaceChildren(...rows);
}

function showEdit() {
  byId('edit').hidden = false;
  byId('review').hidden = true;
  byId('edit').scrollIntoView();
}

function reset() {
  intro.value = feed.intro;
  order = [...feed.order];
  renderOrder();
}

function changed() {
  return intro.value.trim() !== feed.intro || order.some((key, i) => key !== feed.order[i]);
}

byId('reset').onclick = () => {
  if (changed() && !confirm('Undo your edits and restore the words and pictures on the website?')) return;
  reset();
  message.textContent = 'Back to the published version.';
};
byId('back').onclick = showEdit;
byId('preview').onclick = () => {
  intro.setCustomValidity(intro.value.trim() ? '' : 'Please write a short introduction.');
  if (!intro.reportValidity()) {
    intro.focus();
    message.textContent = 'Please write a short introduction.';
    return;
  }
  message.textContent = '';
  byId('text').textContent = intro.value.trim();
  const pictures = byId('pictures');
  pictures.replaceChildren();
  const lengths = rowLengths(order.length, 3);
  let boundary = lengths.shift();
  order.forEach((key, index) => {
    if (index > 0) {
      const split = document.createElement('span');
      split.className = 'small-break';
      if (index === boundary) {
        split.classList.add('wide-break');
        boundary += lengths.shift();
      }
      pictures.append(split);
    }
    const item = images.get(key);
    const img = new Image(item.w, item.h);
    img.style.flexGrow = 100 * item.w / item.h;
    img.alt = item.title;
    img.src = item.src;
    pictures.append(img);
  });
  byId('edit').hidden = true;
  byId('review').hidden = false;
  byId('confirm').disabled = !practice && !changed();
  byId('review').scrollIntoView();
};

byId('confirm').onclick = async () => {
  if (practice) {
    message.textContent = 'You’ve finished the practice run! Nothing on your site changed. In your private editor, this last button says “Publish changes”.';
    const link = document.createElement('a');
    link.href = '/admin/';
    link.textContent = 'Open my private editor';
    message.append(' ', link);
    message.scrollIntoView({block: 'center'});
    return;
  }
  if (busy || !changed()) return;
  const form = new FormData();
  form.set('action', 'home');
  form.set('revision', feed.revision);
  form.set('introduction', intro.value);
  order.forEach(key => form.append('order', key));
  busy = true;
  byId('back').disabled = byId('confirm').disabled = true;
  try {
    const response = await fetch('/admin/publish', {method: 'POST', body: form});
    const result = await response.json();
    if (!response.ok) {
      message.textContent = result.error + ' Your edits are still here. Copy your text before reloading.';
      return;
    }
    feed = result;
    reset();
    message.textContent = 'Your home page has been updated. ';
    const link = document.createElement('a');
    link.href = '/';
    link.textContent = 'See it on your website';
    message.append(link);
  } catch {
    message.textContent = 'Could not confirm the update. Your edits are still here. Check Home before trying again.';
  } finally {
    busy = false;
    byId('back').disabled = false;
    byId('confirm').disabled = !changed();
  }
};

window.addEventListener('beforeunload', event => {
  if (!practice && order && (busy || changed())) {
    event.preventDefault();
    event.returnValue = true;
  }
});

async function start() {
  const [current, portfolio] = await Promise.all([publications(), fetch('/content/portfolio.json').then(r => r.json())]);
  for (const item of portfolio.items) {
    images.set(item.src, {...item, title: item.caption, thumb: item.src + '-480.webp'});
  }
  for (const item of current.items.filter(item => item.section === 'portfolio')) {
    const src = pictureURL(item.photo);
    images.set(item.id, {src, thumb: src, title: item.title, w: item.photo.width, h: item.photo.height});
  }
  feed = current;
  reset();
  byId('tasks').hidden = practice;
  if (practice) {
    byId('heading').textContent = 'Try editing your home page';
    byId('help').textContent = 'Hi Naz! This is a practice copy. Try changing a few words below, then tap ↑ beside Lost Turtle to move it above Forest Fox. Tap “Preview my home page” to see how it looks. Nothing here changes your real website.';
    byId('review-note').textContent = 'Practice preview only. Choose “Keep editing” to try again or finish below.';
    byId('confirm').textContent = 'Finish practice';
  } else {
    byId('help').textContent = 'Hi Naz! Change your introduction or move your pictures here. Check the preview first. Visitors see your changes only after you tap “Publish changes”.';
  }
  byId('edit').hidden = false;
}
start().catch(() => { byId('help').textContent = 'Could not load your current home page. Please reload before editing.'; });
