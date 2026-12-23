# JC VantageX

The website for JC VantageX, which designs and builds websites for any business in 2 weeks. Plain HTML, CSS and JavaScript: nothing to install, nothing to build.

## Look at it on your computer

Browsers block some features when you open the file directly, so start a small local server in this folder:

```bash
npx serve .
```

Then open the address it prints.

## The contact form

The form opens the visitor's own email app with a message to JCvantagex@gmail.com filled in. The visitor still has to press send there.

To send straight from the page instead, sign up with a form service such as Formspree, then open `index.html`, find `<form id="brief"` and paste the address it gives you into `data-endpoint="..."`. That also reaches people who have no email app set up.

To change the email address, search `index.html` for `JCvantagex@gmail.com`. It appears in the form and in the link beside it.

## Before you launch

These lines are sensible starting points, not facts about your business. Change any that are not true:

- **Services:** architecture, visual design, content strategy and engineering, including online stores and bookings
- **Process:** 2 weeks from first call to launch, and which day each step happens. The 2-week promise is also in the headline, the questions and the contact section
- **Questions:** a written price before work starts, who owns the site, and help after launch

The five concept sites (Nonna Volta, Plumb & Level, Small Hours, Ninth Chair, Slow Acre) are made-up businesses and the page says so. Their photos load from Unsplash, which allows free commercial use; `js/concepts.js` says how to use your own instead. Swap in real projects as you finish them.

## Where things are

| File | What is in it |
| --- | --- |
| `index.html` | All the text on the page |
| `css/style.css` | Colors, type and layout. The main colors are at the top |
| `js/concepts.js` | The five concept sites and their photos |
| `js/main.js` | The 3D page, the resizable viewer, the form |
| `favicon.svg` | The logo mark |
| `fonts/` | Mona Sans, free to use under the SIL Open Font License |

## How it goes online

Vercel is connected to this repository and publishes every push to the main branch. The page, `robots.txt` and `sitemap.xml` name https://jcvantagex.com as the site's address, so change it in all three if the domain changes.

`share.png` is the picture people see when the link is posted or texted. `404.html` is shown for links that do not exist.
