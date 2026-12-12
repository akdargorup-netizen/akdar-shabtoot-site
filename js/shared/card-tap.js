const INTERACTIVE = 'a, button, input, select, textarea, label, summary, video, audio, [data-action], [data-item-menu], [role="button"], [contenteditable="true"]';
const _bound = new WeakSet();
export function bindCardTap(root, cardSel, primarySel) {
if (!root || _bound.has(root)) return;
_bound.add(root);
root.addEventListener('click', (e) => {
if (e.defaultPrevented) return;
if (e.target.closest(INTERACTIVE)) return;
const card = e.target.closest(cardSel);
if (!card || !root.contains(card)) return;
if (card.classList.contains('event-card--skeleton') || card.getAttribute('aria-hidden') === 'true') return;
if (String(window.getSelection?.() || '').length > 0) return;
const primary = card.querySelector(primarySel);
if (!primary || primary.disabled) return;
if (primary.tagName === 'A' && !primary.getAttribute('href')) return;
primary.click();
});
}
