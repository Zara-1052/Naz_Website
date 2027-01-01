// studio/database.mjs
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import about from '../content/about.json' with {type: 'json'};
import { renderAbout } from './biography.mjs';

export function openLibrary(filename, publicDir) {
  const content = name => JSON.parse(readFileSync(path.join(publicDir, 'content', name + '.json'), 'utf8'));
  const originalArt = content('portfolio').items.map(({src, alt, caption, w, h}) => ({
    id: src, title: caption || '', showTitle: false, imageAlt: alt,
    photo: {src, width: w, height: h},
  }));
  const originals = originalArt.map(item => item.id);
  const defaultIntro = content('home').intro;
  const aboutTemplate = readFileSync(path.join(publicDir, 'about.html'), 'utf8');
  const initialPosts = content('posts').items.map(({image, ...item}) => ({
    ...item, section: 'posts', photo: {src: image},
  }));
  const db = new DatabaseSync(filename);
  db.exec(`
    CREATE TABLE IF NOT EXISTS versions (
      revision INTEGER PRIMARY KEY, published TEXT DEFAULT CURRENT_TIMESTAMP, feed TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pictures (id TEXT PRIMARY KEY, bytes BLOB NOT NULL);
  `);
  const latest = db.prepare('SELECT revision, feed FROM versions ORDER BY revision DESC LIMIT 1');
  const write = db.prepare('INSERT INTO versions (feed) VALUES (?)');
  const savePicture = db.prepare('INSERT INTO pictures (id, bytes) VALUES (?, ?)');
  const readPicture = db.prepare('SELECT bytes FROM pictures WHERE id = ?');

  function read() {
    const row = latest.get();
    const feed = row ? JSON.parse(row.feed) : {items: [], intro: defaultIntro, order: originals};
    // Existing databases need no migration. The first save includes the originals.
    return {bio: about.bio, originalPosts: initialPosts, originalArt, ...feed, revision: String(row?.revision || '')};
  }

  // Revision check, image and public list commit together, including across restarts.
  function commit(previous, next, photo) {
    db.exec('BEGIN IMMEDIATE');
    try {
      if (String(latest.get()?.revision || '') !== previous) {
        db.exec('ROLLBACK');
        return null;
      }
      if (photo) savePicture.run(photo.key, photo.bytes);
      const result = write.run(JSON.stringify(next));
      db.exec('COMMIT');
      return {...next, revision: String(result.lastInsertRowid)};
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const aboutPage = () => renderAbout(aboutTemplate, read().bio);
  return {read, commit, originals, aboutPage, picture: key => readPicture.get(key)?.bytes};
}
