// studio/about-editor.mjs
import { publications } from '../src/js/publications.js';
import { biographyMarkup } from './biography.mjs';

const bio = document.querySelector('#bio');
const message = document.querySelector('#message');
const edit = document.querySelector('#edit');
const review = document.querySelector('#bio-review');
const publish = document.querySelector('#confirm');
const back = document.querySelector('#back');
let published;

function changed() {
  return published && bio.value.trim() !== published.bio;
}

function showEditor() {
  edit.hidden = false;
  review.hidden = true;
  bio.focus({preventScroll: true});
  edit.scrollIntoView();
}

window.addEventListener('beforeunload', event => {
  if (changed()) {
    event.preventDefault();
    event.returnValue = true;
  }
});

bio.oninput = () => {
  bio.setCustomValidity('');
  message.textContent = '';
};

document.querySelector('#reset').onclick = () => {
  if (changed() && !confirm('Undo your edits and return to the published biography?')) return;
  bio.value = published.bio;
  bio.setCustomValidity('');
  message.textContent = 'Back to the published version.';
};

document.querySelector('#preview').onclick = () => {
  bio.setCustomValidity(bio.value.trim() ? '' : 'Please write your biography before previewing.');
  if (!bio.reportValidity()) return;
  message.textContent = '';
  // The shared renderer escapes all entered text before adding the article link.
  document.querySelector('#copy').innerHTML = biographyMarkup(bio.value);
  edit.hidden = true;
  review.hidden = false;
  publish.disabled = !changed();
  review.scrollIntoView();
};
back.onclick = showEditor;

publish.onclick = async () => {
  if (publish.disabled || !changed()) return;
  publish.disabled = back.disabled = true;
  const data = new FormData();
  data.set('action', 'about');
  data.set('revision', published.revision);
  data.set('bio', bio.value);
  try {
    const response = await fetch('/admin/publish', {method: 'POST', body: data});
    if (response.status === 409) {
      const latest = await publications();
      const updated = latest.bio !== published.bio;
      published = latest;
      message.textContent = updated
        ? 'Your biography changed elsewhere. Your edits are still here. Compare them with the current About page before publishing again.'
        : 'Another page changed. Your edits are still here. Preview them again to continue.';
      if (updated) addAboutLink();
      showEditor();
    } else if (response.ok) {
      published = await response.json();
      bio.value = published.bio;
      review.hidden = true;
      edit.hidden = false;
      message.textContent = 'Your biography is published. ';
      addAboutLink();
    } else {
      message.textContent = 'Could not publish. Your edits are still here. Please try again.';
    }
  } catch {
    message.textContent = 'Could not confirm the update. Your edits are still here. ';
    addAboutLink();
  } finally {
    publish.disabled = !changed();
    back.disabled = false;
    message.scrollIntoView({block: 'center'});
  }
};

function addAboutLink() {
  const link = document.createElement('a');
  link.href = '/about.html';
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = 'View my About page';
  message.append(' ', link);
}

publications().then(feed => {
  if (typeof feed.bio !== 'string') throw new Error('Missing biography');
  published = feed;
  bio.value = published.bio;
  message.textContent = '';
  edit.hidden = false;
}).catch(() => {
  message.textContent = 'Could not load your current biography. Please reload before editing.';
});
