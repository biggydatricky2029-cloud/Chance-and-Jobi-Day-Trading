// Three concept websites. The businesses are fictional. Each part is tagged with
// the layer it belongs to (design, words, build) so the hero can pull it apart.

const kite = `
<svg class="art" data-l="design" viewBox="0 0 800 520" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="k-sky" x2="0" y2="1"><stop stop-color="#ffc02e"/><stop offset="1" stop-color="#ffe9a8"/></linearGradient>
    <linearGradient id="k-sea" x2="0" y2="1"><stop stop-color="#15a3a0"/><stop offset="1" stop-color="#06505f"/></linearGradient>
  </defs>
  <path fill="url(#k-sky)" d="M0 0h800v520H0z"/>
  <circle cx="640" cy="318" r="118" fill="#fff6d6"/>
  <path fill="#e8a63a" d="M0 330q90-46 190-22t170 22v20H0z"/>
  <path fill="#c98a2b" d="M120 314q50-14 90 0t60 30H150z"/>
  <path fill="url(#k-sea)" d="M0 338h800v182H0z"/>
  <path fill="#8fe0d2" d="M548 346h186v5H548zM574 362h132v4H574zM596 378h88v4H596zM612 394h54v3H612z"/>
  <path fill="#0b7f86" d="M0 408q100-34 210-6t220 2 190-8 180 4v120H0z"/>
  <path fill="#064552" d="M0 462q130-30 270-6t280-2 250-4v70H0z"/>
  <g stroke="#3b2a18" stroke-width="1.4" fill="none"><path d="M482 150 560 372M694 208 566 370M578 132 562 370"/></g>
  <g transform="translate(30 58)"><path fill="#ff5436" d="M428 120Q452 34 560 38t126 124q-44-70-124-74t-134 32z"/>
  <path fill="#d53a22" d="M560 38q102 6 126 124-44-70-124-74z"/>
  <path fill="#fff6d6" d="M492 58q28-18 68-20l2 50q-32-2-62 8z"/></g>
  <path fill="#0b3b4a" d="M560 372l14 6-6 22 14 18-9 5-19-21-16 20-9-6 18-26z"/>
  <circle cx="570" cy="364" r="8" fill="#0b3b4a"/>
  <path fill="#ff5436" d="M516 424q46 12 88-6l4 7q-46 22-94 8z"/>
  <path fill="#e6fbf6" d="M418 440q44-34 100-10-44 2-60 20-20-10-40-10z"/>
</svg>
<header><b data-l="words">Kitewind</b><i data-l="words">Lessons</i><i data-l="words">Rentals</i><i data-l="words">Forecast</i><u data-l="build">Book</u></header>
<div class="ttl" data-l="words">Learn to ride the wind</div>
<p data-l="words">Small-group kitesurfing lessons on a wide, shallow beach. Boards included.</p>
<div class="card" data-l="build"><span>Next beginner lesson</span><strong>Saturday, 9:00 am</strong><em>3 of 6 places left</em><u>Save my place</u></div>`;

const noodle = `
<svg class="art" data-l="design" viewBox="0 0 520 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <radialGradient id="n-glow"><stop stop-color="#ff8a4c"/><stop offset="1" stop-color="#7a1230" stop-opacity="0"/></radialGradient>
    <linearGradient id="n-bowl" x2="1"><stop stop-color="#ff5a45"/><stop offset="1" stop-color="#b3182c"/></linearGradient>
  </defs>
  <path fill="#5c0f2a" d="M0 0h520v520H0z"/>
  <circle cx="250" cy="190" r="260" fill="url(#n-glow)"/>
  <path fill="#3a081b" d="M0 408h520v112H0z"/>
  <path fill="#25040f" d="M118 440h330l-60 20H160z"/>
  <path fill="url(#n-bowl)" d="M60 262h400q-6 138-128 176H188Q66 400 60 262z"/>
  <path fill="#8f1024" d="M320 438h12q122-38 128-176h-46q-8 128-94 176z"/>
  <ellipse cx="260" cy="262" rx="200" ry="52" fill="#ffd9c2"/>
  <ellipse cx="260" cy="266" rx="180" ry="42" fill="#c8551d"/>
  <g fill="none" stroke="#ffe0a1" stroke-width="9" stroke-linecap="round"><path d="M112 262q50-30 104-6t96-8M128 278q56-22 110 0t92-4M160 292q48-14 92 0t76-6"/></g>
  <ellipse cx="352" cy="256" rx="46" ry="21" fill="#fff8ec"/><ellipse cx="354" cy="256" rx="22" ry="11" fill="#ff9a1f"/>
  <g fill="#7cc46a"><ellipse cx="210" cy="244" rx="12" ry="5"/><ellipse cx="238" cy="252" rx="11" ry="5"/><ellipse cx="190" cy="258" rx="10" ry="4"/></g>
  <path fill="#f3b66b" d="M286 250 470 40l12 8-180 210zM310 254 498 62l11 9-184 190z"/>
  <g fill="none" stroke="#ffe7dc" stroke-width="10" stroke-linecap="round" opacity=".55"><path d="M150 196q-26-34 0-66t0-70M214 180q-26-34 0-66t0-70"/></g>
</svg>
<header><b data-l="words">Small Hours</b><i data-l="words">Menu</i><i data-l="words">Find us</i><u data-l="build">Order</u></header>
<div class="say"><span class="open" data-l="build">Kitchen open until 3 am</span>
<div class="ttl" data-l="words">Noodles, long after dinner</div>
<ul data-l="words"><li>Chili beef broth<s>$16</s></li><li>Miso corn butter<s>$14</s></li><li>Cold sesame<s>$13</s></li></ul></div>`;

const house = `
<header><b data-l="words">Plumb &amp; Level</b><i data-l="words">Projects</i><i data-l="words">How we work</i><i data-l="words">Costs</i><u data-l="build">Get a price</u></header>
<div class="ttl" data-l="words">The house you have, made right</div>
<p data-l="words">Kitchens, extensions and whole-home renovations, by one crew from drawings to final paint.</p>
<svg class="art" data-l="design" viewBox="-150 36 1200 364" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs><linearGradient id="h-win" x2="1" y2="1"><stop stop-color="#ffe3a3"/><stop offset="1" stop-color="#ffb25e"/></linearGradient></defs>
  <path fill="#f3a99f" d="M-150 0h1200v400H-150z"/>
  <circle cx="742" cy="92" r="54" fill="#ffe9e2"/>
  <path fill="#e58d84" d="M-150 250q150-30 300-42t240 6 300-12 360 14v140H-150z"/>
  <path fill="#fff7f3" d="M250 150h300v150H250z"/><path fill="#d9c6cf" d="M470 150h80v150h-80z"/>
  <path fill="#43183a" d="M226 156 392 52l184 104z"/><path fill="#2c0d27" d="m392 52 184 104H470z"/>
  <path fill="#7a2f5f" d="M550 192h190v108H550z"/><path fill="#5d2048" d="M668 192h72v108h-72z"/><path fill="#2c0d27" d="M538 180h214v14H538z"/>
  <g fill="url(#h-win)"><path d="M282 184h66v66h-66zM366 184h66v66h-66zM574 212h132v66H574z"/></g>
  <g stroke="#43183a" stroke-width="4" fill="none"><path d="M282 184h66v66h-66zM366 184h66v66h-66zM574 212h132v66H574zM315 184v66M399 184v66M618 212v66M662 212v66"/></g>
  <path fill="#43183a" d="M488 210h42v90h-42z"/><circle cx="522" cy="258" r="3" fill="#ffe3a3"/>
  <path fill="#c56f69" d="M-150 300h1200v100H-150z"/><path fill="#a95754" d="M250 300h502l80 40H330z"/>
  <path fill="#43183a" d="M150 212h9v90h-9z"/><circle cx="154" cy="178" r="48" fill="#7b9a5b"/><path fill="#5d7b41" d="M154 130a48 48 0 0 1 0 96q30-46 0-96z"/>
</svg>
<div class="bar" data-l="build"><span>Kitchen</span><span>Extension</span><span>Whole home</span><u>See typical costs</u></div>`;

export const concepts = {
  kite: { name: 'Kitewind', what: 'a kitesurfing school', tint: '#ffd566', html: kite, note: 'A school lives on bookings, so the next open lesson and the places left are on the first screen.' },
  noodle: { name: 'Small Hours', what: 'a late-night noodle bar', tint: '#ffb3a0', html: noodle, note: 'People look this up late, on a phone, hungry. It opens with what\'s cooking and how long the kitchen is on.' },
  house: { name: 'Plumb & Level', what: 'a home renovation crew', tint: '#f7c4bc', html: house, note: 'Renovating is a big decision. The page leads with a finished house and a plain way to look up costs.' },
};

export const site = (id) => `<div class="site ${id}"><div class="pg">${concepts[id].html}</div></div>`;
