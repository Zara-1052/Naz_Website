// src/js/publications.js
export const endpoint = '/.netlify/functions/studio';
export const pictureURL = photo => endpoint + '?picture=' + encodeURIComponent(photo.key);

export async function publications() {
  const response = await fetch(endpoint, {cache: 'no-store'});
  if (!response.ok) throw new Error('Could not load recent additions.');
  return response.json();
}

export function showWarning(container) {
  const note = document.createElement('p');
  note.className = 'posts-status';
  note.textContent = 'Recent additions are unavailable. Showing the original collection.';
  container.before(note);
}
