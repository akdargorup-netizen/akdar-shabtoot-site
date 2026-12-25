import { escapeHtml } from './sanitize.js';
const HUES = [130, 200, 265, 325, 5, 28, 48, 175];
export function personTile(item, className) {
const name = String(item.authorName || '').trim();
const key = String(item.authorUid || name);
const hash = [...key].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
return `<span class="${className} person-tile" style="--person-h:${HUES[hash % HUES.length]}" aria-hidden="true">${escapeHtml(Array.from(name)[0] || '؟')}</span>`;
}
