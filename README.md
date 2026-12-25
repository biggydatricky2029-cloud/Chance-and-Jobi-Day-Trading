# JC VantageX

The website for JC VantageX, which designs and builds websites for any business. Plain HTML, CSS and JavaScript: nothing to install, nothing to build.

## Look at it on your computer

Browsers block some features when you open the file directly, so start a small local server in this folder:

```bash
npx serve .
```

Then open the address it prints.

## The contact form

The form on the contact page sends through Formspree, which emails each inquiry to JCvantagex@gmail.com. Sign in at formspree.io to see past inquiries or change where they go.

To use a different form, open `contact/index.html`, find `<form id="brief"` and change the link in `data-endpoint="..."`. If you empty it, the form opens the visitor's own email app instead.

The address also appears as a link beside the form. To change it, search `contact/index.html` for `JCvantagex@gmail.com`.

## Before you launch

These lines are sensible starting points, not facts about your business. Change any that are not true:

- **Services:** architecture, visual design, content strategy and engineering, including online stores and bookings
- **Prices:** the plans and monthly fees are on the contact page, and again in the cost and ownership answers on the questions page. Change them in both places
- **Questions:** written dates before work starts, who owns the site, and help after launch

The five concept sites (Nonna Volta, Plumb & Level, Small Hours, Ninth Chair, Slow Acre) are made-up businesses and the page says so. Their photos load from Unsplash, which allows free commercial use; `js/concepts.js` says how to use your own instead. Swap in real projects as you finish them.

## Where things are

| File | What is in it |
| --- | --- |
| `index.html` | The home page |
| `services/index.html` | Services |
| `concepts/index.html` | The sample sites |
| `questions/index.html` | Questions. To add one, copy a `<details>` line and change the words |
| `contact/index.html` | The contact form |
| `css/style.css` | Colors, type and layout. The main colors are at the top |
| `js/concepts.js` | The five concept sites and their photos |
| `js/main.js` | The 3D page, the resizable viewer, the form |
| `favicon.svg` | The logo mark |
| `fonts/` | Mona Sans, free to use under the SIL Open Font License |

The header and footer are repeated in every page, so change a menu link in all five.

## How it goes online

Vercel is connected to this repository and publishes every push to the main branch. The pages, `robots.txt` and `sitemap.xml` name https://jcvantagex.com as the site's address, so change it in all of them if the domain changes.

`share.png` is the picture people see when the link is posted or texted. `404.html` is shown for links that do not exist.
