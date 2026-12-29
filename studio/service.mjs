// studio/service.mjs — private edits and public reads share one publication list.
import { imageSize } from 'image-size';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200) => Response.json(body, {status, headers});

class InputError extends Error {}

function textField(form, name, max, required = false) {
  const value = form.get(name) || '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new InputError('Please check the ' + name + ' field.');
  }
  return value.trim().replace(/\r\n?/g, '\n');
}

function readEntry(form, previous) {
  const section = textField(form, 'section', 12, true);
  if (!['portfolio', 'cakes', 'posts'].includes(section)) throw new InputError('Choose a page.');
  const entry = {
    id: previous?.id || crypto.randomUUID(),
    section,
    title: textField(form, 'title', 140, true),
    date: previous?.date || new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles'}).format(new Date()),
  };
  if (section === 'posts') {
    entry.body = textField(form, 'body', 12000, true);
    entry.link = textField(form, 'link', 1500);
    if (entry.link) {
      if (!URL.canParse(entry.link) || new URL(entry.link).protocol !== 'https:') {
        throw new InputError('Use a link beginning with https://');
      }
      entry.linkText = textField(form, 'linkText', 140, true);
    }
  }
  if (previous?.photo && !(section === 'posts' && form.get('removePhoto'))) entry.photo = previous.photo;
  if (form.get('image')?.size || entry.photo) {
    entry.imageAlt = textField(form, 'description', 600, true);
  } else if (section !== 'posts') {
    throw new InputError('Choose a picture first.');
  }
  return entry;
}

async function upload(file, store) {
  if (file.size > 4_000_000) throw new InputError('Please choose a picture under 4 MB.');
  const bytes = await file.arrayBuffer();
  let info;
  try {
    info = imageSize(new Uint8Array(bytes));
  } catch {
    throw new InputError('Could not read this picture. Try a JPEG, PNG or WebP.');
  }
  const { width, height, type } = info;
  if (!['jpg', 'png', 'webp'].includes(type) || !width || !height || width * height > 32_000_000) {
    throw new InputError('Please use a JPEG, PNG or WebP under 32 megapixels.');
  }
  const key = crypto.randomUUID();
  await store.set('pictures/' + key, bytes, {onlyIfNew: true});
  return { key, width, height, mime: type === 'jpg' ? 'image/jpeg' : 'image/' + type };
}

async function readFeed(store) {
  const result = await store.getWithMetadata('feed', {type: 'json'});
  return { items: result?.data || [], revision: result?.etag || '' };
}

async function readPicture(key, store, items) {
  const picture = items.find(item => item.photo?.key === key)?.photo;
  if (!picture) return json({error: 'Picture not found.'}, 404);
  const body = await store.get('pictures/' + key, {type: 'arrayBuffer'});
  if (!body) return json({error: 'Picture unavailable.'}, 404);
  return new Response(body, {headers: {...headers, 'Content-Type': picture.mime}});
}

async function publish(request, store, feed) {
  const form = await request.formData();
  const conflict = () => json({error: 'This page changed. Reload to see the latest version before publishing.'}, 409);
  if (form.get('revision') !== feed.revision) return conflict();
  const id = form.get('id');
  const previous = feed.items.find(item => item.id === id);
  if (id && !previous) return conflict();
  let items;
  if (form.get('action') === 'withdraw') {
    if (!previous) return conflict();
    items = feed.items.filter(item => item.id !== id);
  } else {
    const entry = readEntry(form, previous);
    const file = form.get('image');
    if (file?.size) entry.photo = await upload(file, store);
    items = previous ? feed.items.map(item => item === previous ? entry : item) : [entry, ...feed.items];
  }

  // Only this conditional write makes an uploaded picture publicly addressable.
  const condition = feed.revision ? {onlyIfMatch: feed.revision} : {onlyIfNew: true};
  const result = await store.setJSON('feed', items, condition);
  if (!result.modified) return conflict();
  return json({items, revision: result.etag});
}

export async function serveStudio(request, store, getUser) {
  const url = new URL(request.url);
  try {
    if (request.method === 'GET') {
      if (url.searchParams.has('editor')) {
        const user = await getUser();
        if (!user) return json({error: 'Please sign in.'}, 401);
        if (!user.roles?.includes('naz-editor')) return json({error: 'This account cannot publish.'}, 403);
        return json({id: user.id});
      }
      const feed = await readFeed(store);
      const key = url.searchParams.get('picture');
      return key ? await readPicture(key, store, feed.items) : json(feed);
    }
    if (request.method !== 'POST') return json({error: 'Method not allowed.'}, 405);
    if (request.headers.get('origin') !== url.origin) return json({error: 'Wrong site.'}, 403);
    const user = await getUser();
    if (!user?.roles?.includes('naz-editor')) return json({error: 'Sign in as an editor to publish.'}, 403);
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      return json({error: 'Expected form data.'}, 400);
    }
    return await publish(request, store, await readFeed(store));
  } catch (error) {
    if (error instanceof InputError) return json({error: error.message}, 400);
    console.error('Studio request failed', error.name);
    return json({error: 'Could not confirm the update. Check the site before retrying.'}, 503);
  }
}
