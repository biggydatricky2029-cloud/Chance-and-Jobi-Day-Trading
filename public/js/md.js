import { marked } from '/vendor/marked.js';
import DOMPurify from '/vendor/purify.js';

DOMPurify.addHook('afterSanitizeAttributes', (el) => {
  if (el.tagName === 'A' && /^https?:/i.test(el.getAttribute('href') ?? '')) {
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  }
});

const RULES = {
  // No images: an address inside one could carry chat text to another website.
  FORBID_TAGS: ['img', 'picture', 'style', 'form', 'input', 'button', 'video', 'audio', 'svg', 'math', 'iframe'],
  FORBID_ATTR: ['style', 'class', 'id'],
};

/** Markdown to a safe element. */
export function markdown(text) {
  const el = document.createElement('div');
  el.className = 'prose';
  el.innerHTML = DOMPurify.sanitize(marked.parse(text, { gfm: true }), RULES);
  for (const t of el.querySelectorAll('table')) {
    const wrap = document.createElement('div');
    wrap.className = 'scroll';
    t.replaceWith(wrap);
    wrap.append(t);
  }
  return el;
}
