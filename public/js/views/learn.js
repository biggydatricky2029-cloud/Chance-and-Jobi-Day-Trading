import { h } from '../dom.js';
import { getJson } from '../api.js';
import { markdown } from '../md.js';
import { askCoach } from '../chat.js';

export default async function learn(root, [id], signal) {
  const guides = await getJson('playbook', signal);
  if (!id) {
    root.append(
      h('header', { class: 'page' }, h('h1', {}, 'Playbook'), h('p', { class: 'lede' }, 'What the research, the rulebooks and the classic trading books say, with the evidence separated from the folklore. The coach works from these too.')),
      h('ul', { class: 'guides' }, guides.map((g) => h('li', {}, h('a', { href: `#/learn/${g.id}` }, g.title), h('p', {}, g.summary)))));
    return;
  }
  const g = await getJson(`playbook/${encodeURIComponent(id)}`, signal);
  const next = guides[guides.findIndex((x) => x.id === g.id) + 1];
  root.append(
    h('p', { class: 'crumb' }, h('a', { href: '#/learn' }, 'Playbook')),
    markdown(g.body),
    h('div', { class: 'acts' },
      h('button', { type: 'button', class: 'quiet', onclick: () => askCoach(`I just read the guide "${g.title}". Quiz me on it with three questions, one at a time.`) }, 'Have the coach quiz me on this'),
      next ? h('a', { href: `#/learn/${next.id}` }, `Next: ${next.title}`) : null));
}
