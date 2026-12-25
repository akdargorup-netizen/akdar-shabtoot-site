import { escapeHtml } from './sanitize.js';
export function renderSuggestBox({ text, btnText, action, btnIcon = 'plus-circle', variant = '' }) {
const cls = variant ? ` suggest-box--${escapeHtml(variant)}` : '';
const icon = btnIcon === 'plus-circle' ? 'plus' : btnIcon;
return `
    <button type="button" class="suggest-box${cls}" data-action="${escapeHtml(action)}">
      <span class="suggest-box__text">
        <span class="suggest-box__title">${escapeHtml(btnText)}</span>
        <span class="suggest-box__hint">${escapeHtml(text)}</span>
      </span>
      <span class="suggest-box__go" aria-hidden="true"><span data-icon="${escapeHtml(icon)}"></span></span>
    </button>
  `;
}
