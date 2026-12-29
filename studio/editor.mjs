// studio/editor.mjs
import { login, logout, handleAuthCallback, requestPasswordRecovery, acceptInvite, updateUser } from '@netlify/identity';
import { get, set, del } from 'idb-keyval';
import { endpoint, pictureURL, publications } from '../src/js/publications.js';

const find = selector => document.querySelector(selector);
const form = find('#editor');
const fields = form.elements;
const loginForm = find('#login');
const status = find('#status');
const progress = find('#progress');
const picture = find('#picture');
const dialog = find('dialog');
const destinations = {portfolio: 'Home', cakes: 'Cakes', posts: 'What’s New'};
let draftKey;
let draftID;
let dirty = false;
let feed;
let current;
let upload;
let previewURL;
let pending = false;

function updatePreview() {
  const section = fields.section.value;
  const news = section === 'posts';
  const hasPicture = !!(upload || current?.photo);
  find('#writing').hidden = !news;
  fields.body.required = news;
  fields.link.disabled = !news;
  find('#linkLabel').hidden = !news || !fields.link.value;
  fields.linkText.required = !find('#linkLabel').hidden;
  find('#photoLabel').textContent = hasPicture ? 'Change picture' : news ? 'Choose a picture (optional)' : 'Choose a picture';
  find('#description').hidden = !hasPicture;
  fields.description.required = hasPicture;
  find('#remove').hidden = !hasPicture || !news;
  find('#withdraw').hidden = !current;
  picture.hidden = !hasPicture;
  picture.alt = fields.description.value;
  find('#headline').textContent = fields.title.value;
  find('#copy').textContent = news ? fields.body.value : '';
  find('#exampleLink').textContent = fields.linkText.required ? fields.linkText.value : '';
  find('#destination').textContent = (current ? 'Editing on ' : 'New on ') + destinations[section];
  find('#review').textContent = current ? 'Review changes' : 'Review & publish';
}

function displayPicture(file) {
  if (previewURL) URL.revokeObjectURL(previewURL);
  upload = file;
  previewURL = file ? URL.createObjectURL(file) : null;
  if (file) picture.src = previewURL;
  else if (current?.photo) picture.src = pictureURL(current.photo);
  else picture.removeAttribute('src');
  find('figcaption').textContent = file ? Math.ceil(file.size / 1000) + ' KB' : '';
  updatePreview();
}

// Re-encode in the browser to omit camera metadata. Keep full dimensions
// whenever possible, and report the exact size of the web copy.
async function prepare(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = type => new Promise(resolve => canvas.toBlob(resolve, type, .95));
    let blob = await encode('image/webp');
    if (blob?.type === 'image/png' && blob.size > 4_000_000 && file.type === 'image/jpeg') {
      blob = await encode('image/jpeg');
    }
    if (!blob || blob.size > 4_000_000) throw new Error('Please choose a smaller picture. The web copy must be under 4 MB.');
    return blob;
  } finally {
    bitmap.close();
  }
}

function setBusy(value) {
  pending = value;
  for (const control of document.querySelectorAll('#workspace button, #editor input, #editor textarea, #logout')) {
    control.disabled = value;
  }
  if (!pending) updatePreview();
}

fields.image.addEventListener('change', async () => {
  const file = fields.image.files[0];
  if (!file) return;
  setBusy(true);
  progress.textContent = 'Preparing your picture…';
  try {
    const blob = await prepare(file);
    displayPicture(blob);
    await picture.decode();
    find('figcaption').textContent += ' · ' + picture.naturalWidth + ' × ' + picture.naturalHeight;
    dirty = true;
    progress.textContent = 'Unsaved changes';
  } catch (error) {
    progress.textContent = error.name === 'Error' ? error.message : 'Could not open that picture. Try exporting it as a JPEG.';
  } finally {
    fields.image.value = '';
    setBusy(false);
  }
});

function restore(entry = {}) {
  form.reset();
  draftID = entry.draftID || crypto.randomUUID();
  dirty = false;
  current = entry.id ? entry : null;
  for (const name of ['title', 'body', 'link', 'linkText', 'section']) {
    if (entry[name]) fields[name].value = entry[name];
  }
  fields.description.value = entry.imageAlt || '';
  displayPicture(entry.upload);
  progress.textContent = '';
}

function draft() {
  return {
    draftID, id: current?.id, photo: current?.photo, upload,
    section: fields.section.value, title: fields.title.value, body: fields.body.value,
    link: fields.link.value, linkText: fields.linkText.value,
    imageAlt: fields.description.value, revision: feed.revision,
  };
}

function showEntries() {
  const list = find('#list');
  list.replaceChildren();
  if (!feed.items.length) list.textContent = 'Your new pictures and news will appear here after you publish.';
  for (const entry of feed.items) {
    const row = document.createElement('div');
    row.className = 'entry';
    row.textContent = destinations[entry.section] + ' · ' + entry.title;
    const edit = document.createElement('button');
    edit.textContent = 'Edit';
    edit.onclick = async () => {
      if (!canLeaveEntry()) return;
      restore(entry);
      fields.title.focus();
    };
    row.append(edit);
    list.append(row);
  }
}

function canLeaveEntry() {
  return !dirty || confirm('Leave this entry? Unsaved changes will be lost.');
}

window.addEventListener('beforeunload', event => {
  if (dirty || pending) {
    event.preventDefault();
    event.returnValue = true;
  }
});

find('#remove').onclick = () => {
  if (current) current = {...current, photo: null};
  displayPicture(null);
  dirty = true;
  progress.textContent = 'Picture removed from this draft.';
};

find('#withdraw').onclick = async () => {
  if (!confirm('Take “' + current.title + '” off the public site? Save a draft first if you want to keep the text.')) return;
  setBusy(true);
  try {
    const data = new FormData();
    data.set('action', 'withdraw');
    data.set('id', current.id);
    data.set('revision', feed.revision);
    const result = await fetch(endpoint, {method: 'POST', body: data});
    const updated = await result.json();
    if (!result.ok) {
      progress.textContent = updated.error;
      return;
    }
    feed = updated;
    restore();
    showEntries();
    progress.textContent = 'Taken off the site.';
  } catch {
    progress.textContent = 'Could not confirm removal. Check the public page.';
  } finally {
    setBusy(false);
  }
};

find('#new').onclick = () => {
  if (canLeaveEntry()) {
    restore();
    fields.title.focus();
  }
};

form.addEventListener('input', () => {
  updatePreview();
  dirty = true;
  progress.textContent = 'Unsaved changes';
});
find('#save').onclick = async () => {
  try {
    const existing = await get(draftKey);
    if (existing && existing.draftID !== draftID && !confirm('Replace the saved draft “' + existing.title + '”?')) return;
    await set(draftKey, draft());
    dirty = false;
    progress.textContent = 'Draft saved in this browser on this device.';
  } catch {
    progress.textContent = 'Could not save on this device. Keep this page open.';
  }
};

form.onsubmit = event => {
  event.preventDefault();
  if (pending) return;
  if (!upload && !current?.photo && fields.section.value !== 'posts') {
    progress.textContent = 'Choose a picture first.';
    fields.image.focus();
    return;
  }
  find('#question').textContent = 'Publish to ' + destinations[fields.section.value] + '?';
  find('#summary').textContent = 'Visitors will see “' + fields.title.value + '” as soon as you publish.';
  dialog.showModal();
};

find('#back').onclick = () => dialog.close();
find('#publish').onclick = async () => {
  dialog.close();
  const data = new FormData(form);
  data.delete('image');
  if (upload) data.set('image', upload, 'picture');
  data.set('revision', feed.revision);
  if (current) data.set('id', current.id);
  if (current && !current.photo) data.set('removePhoto', 'yes');
  const publishedDraft = draftID;
  const title = fields.title.value;
  const section = fields.section.value;
  setBusy(true);
  progress.textContent = 'Publishing…';
  try {
    const response = await fetch(endpoint, {method: 'POST', body: data});
    const result = await response.json();
    if (!response.ok) {
      progress.textContent = result.error + ' Your entry is still here. Save a draft before leaving.';
      return;
    }
    feed = result;
    restore();
    showEntries();
    const link = document.createElement('a');
    link.href = {portfolio: '/', cakes: '/cakes.html', posts: '/announcements.html'}[section];
    link.textContent = 'See it on ' + destinations[section];
    progress.textContent = 'Published “' + title + '”. ';
    progress.append(link);
    try {
      const saved = await get(draftKey);
      if (saved?.draftID === publishedDraft) await del(draftKey);
    } catch {
      progress.append(' Could not check saved drafts on this device.');
    }
  } catch {
    progress.textContent = 'Could not confirm the update. Check the site before trying again. Your entry is still here.';
  } finally {
    setBusy(false);
  }
};

async function openStudio() {
  const response = await fetch(endpoint + '?editor=1');
  if (response.status === 403) {
    status.textContent = 'This account does not have permission to publish.';
    find('#logout').hidden = false;
    loginForm.hidden = true;
    return;
  }
  if (response.status === 401) {
    status.textContent = 'Sign in with your editor account.';
    loginForm.hidden = false;
    return;
  }
  if (!response.ok) throw new Error('Studio unavailable');
  const editor = await response.json();
  draftKey = 'studio-draft-' + editor.id;
  feed = await publications();
  loginForm.hidden = true;
  find('#logout').hidden = false;
  status.textContent = 'Choose a page and add a picture or a note. You have one draft space on this device.';
  const saved = await get(draftKey).catch(() => null);
  restore(saved || {});
  if (saved) progress.textContent = 'Your saved draft is open.';
  if (saved?.id && saved.revision !== feed.revision) {
    const latest = feed.items.find(item => item.id === saved.id);
    current = latest || null;
    progress.textContent = latest
      ? 'This draft edits “' + latest.title + '”. Check the current entry before replacing it.'
      : 'This entry was taken down. Publishing this draft creates a new entry.';
    if (!saved.upload) displayPicture(null);
    updatePreview();
  }
  showEntries();
  find('#workspace').hidden = false;
}

async function start() {
  const callback = await handleAuthCallback();
  const invite = callback?.type === 'invite';
  const reset = callback?.type === 'recovery';
  find('#recover').hidden = invite || reset;
  find('#recover').onclick = async () => {
    if (!loginForm.elements.email.reportValidity()) return;
    try {
      await requestPasswordRecovery(loginForm.elements.email.value);
      status.textContent = 'Check your email for a link to reset your password.';
    } catch {
      status.textContent = 'Could not request a reset. Please wait and try again.';
    }
  };
  loginForm.onsubmit = async event => {
    event.preventDefault();
    const password = loginForm.elements.password.value;
    try {
      if (invite) await acceptInvite(callback.token, password);
      else if (reset) await updateUser({password});
      else await login(loginForm.elements.email.value, password);
      loginForm.reset();
      await openStudio();
    } catch {
      status.textContent = 'Could not sign in. Check your details and try again.';
    }
  };
  if (invite || reset) {
    find('#address').hidden = true;
    loginForm.elements.email.disabled = true;
    find('#passwordLabel').textContent = 'New password';
    loginForm.elements.password.autocomplete = 'new-password';
    find('#login button').textContent = 'Save password';
    status.textContent = 'Choose a password for your studio.';
    loginForm.hidden = false;
  } else await openStudio();
}

find('#logout').onclick = async () => {
  try {
    if (!canLeaveEntry()) return;
    await logout();
    dirty = false;
    location.reload();
  } catch {
    status.textContent = 'Could not sign out. Please try again.';
  }
};
start().catch(() => { status.textContent = 'The studio is unavailable. Try again later.'; });
