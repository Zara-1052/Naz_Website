// src/js/home-editor.js
import { publications, pictureURL } from './publications.js';
import { rowLengths } from './rows.js';
import { enableViewer, pictureTile } from './viewer.js';

const byId = id => document.getElementById(id);
const practice = location.pathname.startsWith('/practice');
const intro = byId('intro');
const message = byId('message');
const rows = new Map();
let feed;
let order;
let busy = false;
enableViewer(byId('pictures'));

function makeRow(item) {
  const row = byId('illustration').content.firstElementChild.cloneNode(true);
  const thumbnail = row.querySelector('img');
  thumbnail.src = item.photo.src ? item.photo.src + '-480.webp' : pictureURL(item.photo);
  thumbnail.alt = item.imageAlt;
  const title = row.querySelector('[type=text]');
  const showTitle = row.querySelector('[type=checkbox]');
  const description = row.querySelector('textarea');
  title.value = item.title;
  showTitle.checked = Boolean(item.showTitle);
  description.value = item.imageAlt;
  title.oninput = () => {
    showTitle.disabled = !title.value.trim();
    if (showTitle.disabled) showTitle.checked = false;
    labelRow(item.id);
  };
  showTitle.disabled = !title.value.trim();
  const [earlier, later] = row.querySelectorAll('button');
  earlier.onclick = () => move(item.id, -1);
  later.onclick = () => move(item.id, 1);
  return {row, item, title, showTitle, description, earlier, later};
}

function labelRow(key) {
  const {row, earlier, later, title, showTitle} = rows.get(key);
  const index = order.indexOf(key);
  const name = title.value.trim() || 'illustration ' + (index + 1);
  row.querySelector('span').textContent = (index + 1) + '.';
  showTitle.setAttribute('aria-label', 'Show title for ' + name);
  earlier.setAttribute('aria-label', 'Move ' + name + ' earlier');
  later.setAttribute('aria-label', 'Move ' + name + ' later');
  earlier.disabled = index === 0;
  later.disabled = index === order.length - 1;
}

function renderOrder() {
  order.forEach(labelRow);
  byId('order').replaceChildren(...order.map(key => rows.get(key).row));
}

function move(key, step) {
  const index = order.indexOf(key);
  const target = index + step;
  [order[index], order[target]] = [order[target], order[index]];
  renderOrder();
  const {row, earlier, later, title} = rows.get(key);
  const preferred = step < 0 ? earlier : later;
  (preferred.disabled ? (step < 0 ? later : earlier) : preferred).focus({preventScroll: true});
  row.scrollIntoView({block: 'nearest'});
  message.textContent = (title.value.trim() || 'This picture') + ' is now number ' + (target + 1) + ' in your preview.';
}

byId('hide-titles').onclick = () => {
  for (const {showTitle} of rows.values()) showTitle.checked = false;
  message.textContent = 'All titles are hidden in your preview. Your wording is still here.';
};

function showEdit() {
  byId('edit').hidden = false;
  byId('review').hidden = true;
  byId('edit').scrollIntoView();
}

function reset() {
  intro.value = feed.intro;
  order = [...feed.order];
  rows.clear();
  const uploads = feed.items.filter(item => item.section === 'portfolio');
  for (const item of [...feed.originalArt, ...uploads]) rows.set(item.id, makeRow(item));
  renderOrder();
}

function changed() {
  return intro.value.trim() !== feed.intro || order.some((key, i) => {
    const {item, title, showTitle, description} = rows.get(key);
    return key !== feed.order[i] || title.value.trim() !== item.title ||
      showTitle.checked !== Boolean(item.showTitle) || description.value.trim() !== item.imageAlt;
  });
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
  for (const key of order) {
    const {description} = rows.get(key);
    description.setCustomValidity(description.value.trim() ? '' : 'Please describe this picture.');
    if (!description.validity.valid) {
      description.closest('details').open = true;
      description.focus();
      description.reportValidity();
      return;
    }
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
    const {item, title, showTitle, description} = rows.get(key);
    pictures.append(pictureTile({...item, title: title.value, showTitle: showTitle.checked, imageAlt: description.value}));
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
  form.set('editIllustrations', 'yes');
  for (const key of order) {
    const {title, showTitle, description} = rows.get(key);
    form.append('order', key);
    form.set('title-' + key, title.value);
    form.set('description-' + key, description.value);
    if (showTitle.checked) form.set('showTitle-' + key, 'yes');
  }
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
  feed = await publications();
  reset();
  byId('tasks').hidden = practice;
  if (practice) {
    byId('heading').textContent = 'Try editing your home page';
    byId('help').textContent = 'Hi Naz! This is a practice copy. Try moving a picture with the arrows or giving it a title. Tap “Preview my home page” to see how it looks. Nothing here changes your real website.';
    byId('review-note').textContent = 'Practice preview only. Choose “Keep editing” to try again or finish below.';
    byId('confirm').textContent = 'Finish practice';
  } else {
    byId('help').textContent = 'Hi Naz! Edit your introduction, pictures and titles here. Visitors see your changes only after you tap “Publish changes”.';
  }
  byId('edit').hidden = false;
}
start().catch(() => { byId('help').textContent = 'Could not load your current home page. Please reload before editing.'; });
