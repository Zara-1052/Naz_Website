// src/js/rows.js
// Equal heights within each row, with widths proportional to the originals.
// Avoid leaving a lone image to fill a wide final row.
export function rowLengths(count, columns) {
  const lengths = [];
  while (count > 0) {
    const size = columns === 3 && count === 4 ? 2 : Math.min(count, columns);
    lengths.push(size);
    count -= size;
  }
  return lengths;
}
