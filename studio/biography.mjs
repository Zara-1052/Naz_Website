// studio/biography.mjs — the private preview and public HTML use the same formatting.
const article = '/dubai.html';

export function biographyMarkup(bio) {
  // Only our paragraph and article tags may become HTML. User input is text.
  const escaped = bio.trim().replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  let linked = false;
  const text = escaped.replace(/\bcooking camp for kids\b/i, phrase => {
    linked = true;
    return `<a href="${article}">${phrase}</a>`;
  });
  const paragraphs = text.split(/\n(?:[ \t]*\n)+/);
  if (!linked) {
    paragraphs.push(`<a href="${article}">Read about my cooking camp in Time Out Dubai Kids</a>`);
  }
  return paragraphs.map(p => `<p class="about-paragraph">${p.trim()}</p>`).join('\n');
}

export function renderAbout(template, bio) {
  return template.replace(/<!-- biography -->[\s\S]*?<!-- end biography -->/, () =>
    '<!-- biography -->' + biographyMarkup(bio) + '<!-- end biography -->');
}
