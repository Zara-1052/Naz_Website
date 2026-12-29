// src/js/posts.js — studio news comes first, followed by the two original posts.
// All manifest-derived strings go through textContent — never innerHTML.
import { publications, pictureURL, showWarning } from './publications.js';

(() => {
  const mount = document.getElementById('posts');
  if (!mount) return;

  function showStatus(text) {
    mount.replaceChildren();
    const p = document.createElement('p');
    p.className = 'posts-status';
    p.textContent = text;
    mount.appendChild(p);
  }

  function renderPost(item) {
    const article = document.createElement('article');
    article.className = 'post';

    const copy = document.createElement('div');
    article.appendChild(copy);
    const title = document.createElement('h3');
    title.className = 'post-title';
    title.textContent = item.title;
    copy.appendChild(title);

    const time = document.createElement('time');
    time.className = 'post-date';
    time.dateTime = item.date;
    time.textContent = new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
    });
    copy.appendChild(time);

    for (const para of String(item.body || '').split(/\n{2,}/)) {
      if (!para.trim()) continue;
      const p = document.createElement('p');
      p.className = 'post-paragraph';
      p.textContent = para.trim();
      copy.appendChild(p);
    }

    if (item.link && /^https:\/\//i.test(item.link)) {
      const link = document.createElement('a');
      link.href = item.link;
      link.className = 'post-link';
      link.textContent = item.linkText || 'Read more';
      copy.appendChild(link);
    }

    if (item.photo || item.image) {
      const img = document.createElement('img');
      img.className = 'post-image';
      img.src = item.photo ? pictureURL(item.photo) : item.image;
      img.alt = item.imageAlt || '';
      img.loading = 'lazy';
      article.appendChild(img);
    }

    return article;
  }

  async function init() {
    async function staticPosts() {
      const response = await fetch(mount.dataset.manifest);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return (await response.json()).items;
    }
    let items;
    try {
      const feed = await publications();
      // Inserts are prepended. Preserve that order even for two posts on the same day.
      const news = feed.items.filter(item => item.section === 'posts');
      const originals = feed.originalPosts ?? await staticPosts();
      items = [...news, ...originals];
    } catch {
      try {
        items = await staticPosts();
        showWarning(mount);
      } catch {
        showStatus('Updates could not be loaded right now.');
        return;
      }
    }
    if (!items || items.length === 0) {
      showStatus('No updates yet — check back soon!');
      return;
    }
    mount.replaceChildren(...items.map(renderPost));
  }

  init();
})();
