// studio/service.mjs — private edits and public reads share one publication list.
import { imageSize } from 'image-size';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const json = (body, status = 200) => Response.json(body, {status, headers});

class InputError extends Error {}

function textField(form, name, max, required = false) {
  const field = form.get(name) || '';
  const value = typeof field === 'string' ? field.replace(/\r\n?/g, '\n') : field;
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new InputError('Please check the ' + name + ' field.');
  }
  return value.trim();
}

function readEntry(form, previous) {
  const section = textField(form, 'section', 12, true);
  if (!['portfolio', 'cakes', 'posts'].includes(section)) throw new InputError('Choose a page.');
  const entry = {
    id: previous?.id || crypto.randomUUID(),
    section,
    title: textField(form, 'title', 140, section !== 'portfolio'),
    date: previous?.date || new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Los_Angeles'}).format(new Date()),
  };
  if (section === 'portfolio') {
    entry.showTitle = Boolean(entry.title) && form.get('showTitle') === 'yes';
  }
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

async function upload(file) {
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
  return { key, bytes: new Uint8Array(bytes), photo: {key, width, height, mime: type === 'jpg' ? 'image/jpeg' : 'image/' + type} };
}

function readPicture(key, library, items) {
  const picture = items.find(item => item.photo?.key === key)?.photo;
  if (!picture) return json({error: 'Picture not found.'}, 404);
  const body = library.picture(key);
  if (!body) return json({error: 'Picture unavailable.'}, 404);
  return new Response(body, {headers: {...headers, 'Content-Type': picture.mime}});
}

function updateHome(form, feed) {
  const intro = textField(form, 'introduction', 420, true);
  const order = form.getAll('order');
  const expected = new Set(feed.order);
  if (order.length !== expected.size || !order.every(key => expected.delete(key))) {
    throw new InputError('The pictures changed. Reload to see the current portfolio.');
  }
  // Older tabs only submit the introduction and order. Preserve the saved titles.
  if (!form.has('editIllustrations')) return {intro, order};

  function editIllustration(item) {
    const title = textField(form, 'title-' + item.id, 140);
    const imageAlt = textField(form, 'description-' + item.id, 600, true);
    const showTitle = Boolean(title) && form.get('showTitle-' + item.id) === 'yes';
    return {...item, title, showTitle, imageAlt};
  }
  return {
    intro, order,
    originalArt: feed.originalArt.map(editIllustration),
    items: feed.items.map(item => item.section === 'portfolio' ? editIllustration(item) : item),
  };
}

async function publish(request, library) {
  const form = await request.formData();
  const feed = library.read();
  const conflict = () => json({error: 'This page changed. Reload to see the latest version before publishing.'}, 409);
  if (form.get('revision') !== feed.revision) return conflict();
  // Store a complete snapshot so editing any one page preserves every other page.
  const {revision, ...published} = feed;
  const action = form.get('action');
  if (action === 'home' || action === 'about') {
    const changes = action === 'home'
      ? updateHome(form, feed)
      : {bio: textField(form, 'bio', 12000, true)};
    const saved = library.commit(revision, {...published, ...changes});
    return saved ? json(saved) : conflict();
  }
  const id = form.get('id');
  const original = feed.originalPosts.find(item => item.id === id);
  if (original && (form.get('action') === 'withdraw' || form.get('section') !== 'posts')) {
    throw new InputError('The two original announcements stay on What’s New.');
  }
  const previous = original || feed.items.find(item => item.id === id);
  if (id && !previous) return conflict();
  let {items, originalPosts} = feed;
  let picture;
  if (form.get('action') === 'withdraw') {
    if (!previous) return conflict();
    items = feed.items.filter(item => item.id !== id);
  } else {
    const entry = readEntry(form, previous);
    const file = form.get('image');
    if (file?.size) {
      picture = await upload(file);
      entry.photo = picture.photo;
    }
    if (original) {
      originalPosts = originalPosts.map(item => item === previous ? entry : item);
    } else {
      items = previous ? items.map(item => item === previous ? entry : item) : [entry, ...items];
    }
  }
  const available = new Set([...library.originals, ...items.filter(i => i.section === 'portfolio').map(i => i.id)]);
  const order = feed.order.filter(key => available.delete(key));
  order.push(...available);
  const saved = library.commit(revision, {...published, items, order, originalPosts}, picture);
  return saved ? json(saved) : conflict();
}

export async function serveStudio(request, library, authorized) {
  const url = new URL(request.url);
  try {
    if (url.pathname === '/about' || url.pathname === '/about.html') {
      if (!['GET', 'HEAD'].includes(request.method)) return json({error: 'Method not allowed.'}, 405);
      return new Response(request.method === 'HEAD' ? null : library.aboutPage(), {
        headers: {...headers, 'Content-Type': 'text/html; charset=utf-8'},
      });
    }
    if (request.method === 'GET') {
      const feed = library.read();
      const key = url.searchParams.get('picture');
      return key ? readPicture(key, library, [...feed.items, ...feed.originalPosts]) : json(feed);
    }
    if (request.method !== 'POST') return json({error: 'Method not allowed.'}, 405);
    if (!authorized || request.headers.get('origin') !== url.origin) return json({error: 'Sign in to publish.'}, 403);
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      return json({error: 'Expected form data.'}, 400);
    }
    return await publish(request, library);
  } catch (error) {
    if (error instanceof InputError) return json({error: error.message}, 400);
    console.error('Studio request failed', error.name);
    return json({error: 'Could not confirm the update. Check the site before retrying.'}, 503);
  }
}
