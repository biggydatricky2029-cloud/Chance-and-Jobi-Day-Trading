import { concepts, site } from './concepts.js';

const $ = (sel, root = document) => root.querySelector(sel);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------- hero: a page you can turn and pull apart
if ($('#stage')) {
  const stage = $('#stage');
  const stack = $('#stack');
  const pull = $('#pull');
  const leads = $('#leads');
  const LAYERS = ['structure', 'design', 'words', 'build'];
  const tags = [...stage.querySelectorAll('.tag')];
  // The architecture layer is drawn as a blueprint: rulers, the photo's place, and the path a guest takes.
  const ticks = (n, at) => Array.from({ length: n }, (_, i) => at((i + 1) * 20, (i + 1) % 5 ? 12 : 26)).join('');
  const PATH = ['Home', 'Menu', 'Book', 'Booked'];
  const plan = `<svg class="plan-art" viewBox="0 0 1600 1040" aria-hidden="true">
    <path class="rule" d="${ticks(79, (x, l) => `M${x} 1040v-${l}`)}${ticks(51, (y, l) => `M0 ${y}h${l}M1600 ${y}h-${l}`)}"/>
    <path class="ghost" d="M800 150H1536V690H800ZM800 150L1536 690M1536 150L800 690"/>
    <rect class="chip" x="1078" y="388" width="180" height="64" rx="10"/><text x="1168" y="433">Photo</text>
    <path class="flow" d="${[0, 1, 2].map((i) => `M${836 + i * 238} 870h44`).join('')}"/>
    ${PATH.map((t, i) => `<g class="${i === 3 ? 'end' : ''}" transform="translate(${640 + i * 238} 770)"><rect class="node" width="186" height="200" rx="14"/><text x="93" y="172">${t}</text>${i === 3 ? '<path class="tick" d="M62 74l24 24 42-46"/>' : ['<path class="bar" d="M26 38h134M26 72h90M26 106h54"/>', '<path class="bar" d="M26 38h134M26 72h134M26 106h134"/>', '<path class="bar" d="M26 44h36M75 44h36M124 44h36M26 98h134"/>'][i]}</g>`).join('')}
  </svg>`;
  stack.innerHTML = LAYERS.map((l) => `<div class="layer ${l}">${l === 'structure' ? plan : ''}${site('pizza')}</div>`).join('');
  const layers = [...stack.children];

  const REST = { rx: 56, rz: -34 };
  const now = { rx: 0, rz: 0, sep: 0 };
  const goal = { ...REST, sep: +pull.value };
  const lean = { x: 0, y: 0 };
  let frame = 0;
  let seen = true;

  function paint() {
    // Pulled fully together, the page also turns to face you.
    const facing = clamp(now.sep / 35, 0, 1);
    stack.style.setProperty('--rx', `${now.rx * facing}deg`);
    stack.style.setProperty('--rz', `${now.rz * facing}deg`);
    stack.style.setProperty('--sep', now.sep / 100);
    stage.style.setProperty('--apart', facing);
    label(facing);
  }

  /** Puts each layer's name beside its rightmost corner, joined by a line. */
  function label(facing) {
    const box = stage.getBoundingClientRect();
    let d = '';
    layers.forEach((layer, i) => {
      const r = layer.getBoundingClientRect();
      const a = ((now.rz * facing) * Math.PI) / 180;
      const w = layer.offsetWidth;
      const h = layer.offsetHeight;
      // How far down its box the rightmost corner sits, for this rotation.
      const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
      const ys = corners.map((c) => c[1]);
      const right = corners.reduce((m, c) => (c[0] > m[0] ? c : m));
      const y = r.top - box.top + ((right[1] - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))) * r.height;
      const x = r.right - box.left;
      const tag = tags[i];
      const tx = Math.min(x + 44, box.width - tag.offsetWidth - 12);
      tag.style.transform = `translate(${tx}px, ${y - tag.offsetHeight / 2}px)`;
      if (tx - 8 > x + 4) d += `M${x + 4} ${y}H${tx - 8}`;
    });
    leads.setAttribute('d', d);
  }

  function step() {
    frame = 0;
    const k = calm.matches ? 1 : 0.09;
    const want = { rx: goal.rx + lean.y, rz: goal.rz + lean.x, sep: goal.sep };
    let moving = false;
    for (const key in now) {
      const gap = want[key] - now[key];
      if (Math.abs(gap) > 0.02) { now[key] += gap * k; moving = true; } else now[key] = want[key];
    }
    paint();
    if (moving) wake();
  }
  const wake = () => { if (!frame && seen) frame = requestAnimationFrame(step); };

  pull.addEventListener('input', () => { goal.sep = +pull.value; wake(); });
  $('#reset').addEventListener('click', () => { Object.assign(goal, REST, { sep: 70 }); pull.value = 70; wake(); });

  let grab = null;
  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.panel') || e.button) return;
    grab = { x: e.clientX, y: e.clientY, rx: goal.rx, rz: goal.rz };
    lean.x = lean.y = 0;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('held');
  });
  stage.addEventListener('pointermove', (e) => {
    if (grab) {
      goal.rz = clamp(grab.rz + (e.clientX - grab.x) * 0.25, -80, 40);
      if (e.pointerType === 'mouse') goal.rx = clamp(grab.rx - (e.clientY - grab.y) * 0.2, 8, 72);
    } else if (e.pointerType === 'mouse' && !calm.matches) {
      const b = stage.getBoundingClientRect();
      lean.x = ((e.clientX - b.left) / b.width - 0.5) * 8;
      lean.y = -((e.clientY - b.top) / b.height - 0.5) * 6;
    }
    wake();
  });
  for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, () => { grab = null; stage.classList.remove('held'); });
  stack.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
    if (!turn) return;
    e.preventDefault();
    goal.rz = clamp(goal.rz + turn[0], -80, 40);
    goal.rx = clamp(goal.rx + turn[1], 8, 72);
    wake();
  });

  new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }).observe(stage);
  new ResizeObserver(() => paint()).observe(stage);
  if (calm.matches) Object.assign(now, goal);
  paint();
  // Let the finished page register for a moment before it comes apart.
  setTimeout(wake, calm.matches ? 0 : 700);
  document.fonts?.ready.then(paint);
}

// ---------------------------------------------------------------- concept viewer: real pages at any width
if ($('#bench')) {
  const bench = $('#bench');
  const frame = $('#frame');
  const view = $('#view');
  const width = $('#width');
  const read = $('#read');
  const grip = $('#grip');
  const PRESET = { phone: 390, tablet: 760, desktop: 1160 };
  let scale = 1;

  const room = () => bench.clientWidth;
  function size() {
    const w = +width.value;
    // Phone pages are tall and desktop pages are wide.
    const h = Math.round(700 - ((w - 340) / (1160 - 340)) * 60);
    scale = Math.min(1, room() / w);
    view.style.width = `${w}px`;
    view.style.height = `${h}px`;
    view.style.transform = `scale(${scale})`;
    frame.style.width = `${w * scale}px`;
    frame.style.height = `${h * scale}px`;
    const kind = w < 560 ? 'phone' : w < 960 ? 'tablet' : 'desktop';
    read.textContent = `${w} pixels wide, ${kind} layout`;
    for (const b of document.querySelectorAll('[data-size]')) b.setAttribute('aria-pressed', String(PRESET[b.dataset.size] === w));
  }
  function show(id) {
    const c = concepts[id];
    view.innerHTML = site(id);
    $('#c-name').textContent = c.name;
    $('#c-what').textContent = c.what;
    $('#c-note').textContent = c.note;
    for (const b of document.querySelectorAll('[data-concept]')) b.setAttribute('aria-pressed', String(b.dataset.concept === id));
  }

  let glide = 0;
  function glideTo(target) {
    cancelAnimationFrame(glide);
    if (calm.matches) { width.value = target; return size(); }
    const from = +width.value;
    const t0 = performance.now();
    const tick = (t) => {
      const p = clamp((t - t0) / 520, 0, 1);
      width.value = Math.round(from + (target - from) * (1 - (1 - p) ** 3));
      size();
      if (p < 1) glide = requestAnimationFrame(tick);
    };
    glide = requestAnimationFrame(tick);
  }

  for (const b of document.querySelectorAll('[data-concept]')) b.addEventListener('click', () => show(b.dataset.concept));
  for (const b of document.querySelectorAll('[data-size]')) b.addEventListener('click', () => glideTo(PRESET[b.dataset.size]));
  width.addEventListener('input', () => { cancelAnimationFrame(glide); size(); });

  let from = null;
  grip.addEventListener('pointerdown', (e) => { cancelAnimationFrame(glide); from = { x: e.clientX, w: +width.value }; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => {
    if (!from) return;
    // The frame is centered, so its edge moves half as far as its width grows.
    width.value = clamp(from.w + ((e.clientX - from.x) * 2) / scale, 340, 1160);
    size();
  });
  for (const type of ['pointerup', 'pointercancel']) grip.addEventListener(type, () => { from = null; });

  if (innerWidth < 700) width.value = PRESET.phone;
  show('pizza');
  new ResizeObserver(size).observe(bench);
}

// ---------------------------------------------------------------- this page, measured
if ($('#proof')) addEventListener('load', () => setTimeout(async () => {
  const nav = performance.getEntriesByType('navigation')[0];
  if (!nav) return;
  const own = performance.getEntriesByType('resource').filter((r) => new URL(r.name).origin === location.origin);
  // Safari reports 0 for files it already has saved, so measure the saved copy instead.
  const size = async (r) => r.encodedBodySize || (await (await fetch(r.name, { cache: 'force-cache' })).arrayBuffer()).byteLength;
  const sizes = await Promise.all([nav, ...own].map(size)).catch(() => []);
  const bytes = sizes.reduce((sum, n) => sum + n, 0);
  const ready = nav.loadEventEnd - nav.startTime;
  if (!(ready > 0) || !bytes) return;
  $('#m-ready').textContent = `${(ready / 1000).toFixed(ready < 1000 ? 2 : 1)} s`;
  $('#m-size').textContent = `${Math.round(bytes / 1024)} KB`;
  $('#m-files').textContent = String(own.length + 1);
  $('#proof').hidden = false;
}, 0));

// ---------------------------------------------------------------- contact form
if ($('#brief')) {
  const form = $('#brief');
  const done = $('#done');
  // Set one of these on the <form> in contact/index.html. See README.md.
  const { endpoint, email } = form.dataset;
  if (email && !endpoint) $('[type=submit]', form).textContent = 'Continue in email';

  const compose = () => {
    const f = new FormData(form);
    const line = (label, value) => `${label}: ${value || 'Not given'}`;
    return [
      line('Business name', f.get('business')), line("Owner's name", f.get('name')), line('Email', f.get('email')), line('Phone', f.get('phone')), '',
      line('Plan', f.get('plan')), 'Website care: Included, $30 per month', line('Monthly SEO', f.get('seo') || 'No'), '',
      line('Type of business', f.get('type')), line('Current website', f.get('website')), line('Features', f.getAll('features').join(', ')), '',
      line('Additional details', f.get('message')),
    ].join('\n');
  };
  function say(title, text, copy) {
    $('h3', done).textContent = title;
    $('p', done).textContent = text;
    $('pre', done).textContent = copy ?? '';
    $('pre', done).hidden = $('button', done).hidden = !copy;
    done.hidden = false;
    done.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = compose();
    if (endpoint) {
      const send = $('[type=submit]', form);
      send.disabled = true;
      const body = new FormData(form);
      body.set('features', body.getAll('features').join(', '));
      if (!body.has('plan')) body.set('plan', 'Not given');
      if (!body.has('seo')) body.set('seo', 'No');
      body.set('_subject', `Project inquiry from ${body.get('business')}`);
      try {
        const res = await fetch(endpoint, { method: 'POST', headers: { Accept: 'application/json' }, body });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        say('Your message is sent', 'Thanks. We read every message and will reply by email.');
      } catch {
        say('That did not send', `Check your connection and try again, or copy this and email it to ${email}.`, text);
      }
      send.disabled = false;
    } else if (email) {
      location.href = `mailto:${email}?subject=${encodeURIComponent(`Website for ${form.elements.business.value}`)}&body=${encodeURIComponent(text)}`;
      say('One more step: press send in your email app', `Your message is filled in and ready. If no email app opened, copy this and send it to ${email}.`, text);
    } else {
      say('This form is not connected yet', 'Nothing was sent. The site owner still needs to add a contact address. This is the message you would send:', text);
    }
  });
  $('button', done).addEventListener('click', async (e) => {
    try {
      await navigator.clipboard.writeText($('pre', done).textContent);
      e.target.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren($('pre', done));
      e.target.textContent = 'Selected. Now copy it';
    }
    setTimeout(() => { e.target.textContent = 'Copy message'; }, 2500);
  });
}

// ---------------------------------------------------------------- header
{
  const bar = $('#top');
  new IntersectionObserver(([e]) => bar.classList.toggle('solid', !e.isIntersecting)).observe($('#sentinel'));
  const menu = $('#menu');
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.hidePopover?.(); });
  // Safari before 17 and Firefox before 125 have no popovers, so open and close the menu by hand.
  if (!('popover' in HTMLElement.prototype)) {
    const burger = $('.burger');
    const set = (open) => { menu.hidden = !open; burger.setAttribute('aria-expanded', String(open)); };
    set(false);
    burger.addEventListener('click', () => set(menu.hidden));
    document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('#menu, .burger')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { set(false); burger.focus(); } });
  }
  $('#year').textContent = new Date().getFullYear();
}
