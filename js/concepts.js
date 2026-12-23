// Five concept websites. The businesses are fictional. Each part is tagged with
// the layer it belongs to (design, words, build) so the hero can pull it apart.

// Photos load from Unsplash, which allows free commercial use. To use your own,
// put the file in a photos/ folder and return its path here instead.
const photo = (id) => `<div class="art" data-l="design"><img src="https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1400&q=75" alt="" draggable="false" decoding="async"></div>`;

const pizza = `
${photo('1579751626657-72bc17010498')}
<header><b data-l="words">Nonna Volta</b><i data-l="words">Menu</i><i data-l="words">Hours</i><i data-l="words">Find us</i><u data-l="build">Order</u></header>
<div class="ttl" data-l="words">Ninety seconds in the fire</div>
<p data-l="words">Wood-fired pizza, dough rested two days, and a table by the oven if you're quick.</p>
<div class="card" data-l="build"><span>Tables for two</span><strong>Tonight, Friday</strong><div><u>6:15</u><u>7:30</u><u>8:45</u><u>Later</u></div></div>`;

const noodle = `
${photo('1638866281450-3933540af86a')}
<header><b data-l="words">Small Hours</b><i data-l="words">Menu</i><i data-l="words">Find us</i><u data-l="build">Order</u></header>
<div class="say"><span class="open" data-l="build">Kitchen open until 3 am</span>
<div class="ttl" data-l="words">Noodles, long after dinner</div>
<ul data-l="words"><li>Pork belly ramen<s>$16</s></li><li>Miso corn butter<s>$14</s></li><li>Cold sesame<s>$13</s></li></ul></div>`;

const bbq = `
${photo('1623174025518-b49000fb653d')}
<header><b data-l="words">Slow Acre</b><i data-l="words">Menu</i><i data-l="words">Catering</i><i data-l="words">Hours</i><u data-l="build">Order ahead</u></header>
<div class="ttl" data-l="words">Smoked all night, gone by two</div>
<p data-l="words">Oak-smoked brisket, ribs and sausage by the half pound. Doors open at 11, Wednesday to Sunday.</p>
<div class="bar" data-l="build"><span>Brisket, 12 lb left</span><span>Ribs, 9 racks left</span><span class="out">Sausage, sold out</span><u>Hold mine</u></div>`;

const house = `
<header><b data-l="words">Plumb &amp; Level</b><i data-l="words">Projects</i><i data-l="words">How we work</i><i data-l="words">Costs</i><u data-l="build">Get a price</u></header>
<div class="ttl" data-l="words">The house you have, made right</div>
<p data-l="words">Kitchens, extensions and whole-home renovations, by one crew from drawings to final paint.</p>
${photo('1649083048428-3d8ed23a3ce0')}
<div class="bar" data-l="build"><span>Kitchen</span><span>Extension</span><span>Whole home</span><u>See typical costs</u></div>`;

const barber = `
${photo('1792523227995-9ac04cf1d94d')}
<header><b data-l="words">Ninth Chair</b><i data-l="words">Services</i><i data-l="words">Barbers</i><i data-l="words">Visit</i><u data-l="build">Book</u></header>
<div class="say"><div class="ttl" data-l="words">A sharper cut, on your schedule</div>
<p data-l="words">Cuts, fades and hot-towel shaves. Walk in, or save your chair in a few taps.</p>
<div class="card" data-l="build"><span>Next open chair</span><strong>Today, 2:40 pm</strong><u>Reserve it</u></div></div>`;

export const concepts = {
  pizza: { name: 'Nonna Volta', what: 'a wood-fired pizzeria', html: pizza, note: 'Friday tables fill up fast, so tonight\'s open times are on the first screen, one tap from booked.' },
  house: { name: 'Plumb & Level', what: 'a home renovation company', html: house, note: 'Renovating is a big decision. The page leads with a finished room and a direct way to look up costs.' },
  noodle: { name: 'Small Hours', what: 'a late-night noodle bar', html: noodle, note: 'People look this up late, on a phone, hungry. It opens with what\'s cooking and how long the kitchen is on.' },
  barber: { name: 'Ninth Chair', what: 'a barbershop', html: barber, note: 'Most visitors want one thing: the next open slot. It is the first thing they see, with one button to take it.' },
  bbq: { name: 'Slow Acre', what: 'a barbecue smokehouse', html: bbq, note: 'When the brisket is gone, it\'s gone. The page shows what is left in the pit, so nobody drives over for nothing.' },
};

export const site = (id) => `<div class="site ${id}"><div class="pg">${concepts[id].html}</div></div>`;
