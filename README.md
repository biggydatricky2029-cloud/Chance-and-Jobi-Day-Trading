# JC Vantage

The website for JC Vantage, a web design agency. Plain HTML, CSS and JavaScript: nothing to install, nothing to build.

## Look at it on your computer

Browsers block some features when you open the file directly, so start a small local server in this folder:

```bash
npx serve .
```

Then open the address it prints.

## Connect the contact form

Until you do this, the form tells visitors that nothing was sent. Open `index.html`, find `<form id="brief"`, and fill in **one** of these:

- `data-email="you@yourdomain.com"` opens the visitor's own email app with the message filled in. It is the quickest to set up, but the address is visible to everyone, including spammers.
- `data-endpoint="https://..."` sends the message straight from the page. Use the address a form service such as Formspree gives you. Better for a live site.

## Before you launch

These lines are sensible starting points, not facts about your business. Change any that are not true:

- **Services:** structure, design, words and build, including online stores
- **Process:** about six weeks, and which week each step happens
- **Questions:** a written price before work starts, who owns the site, and help after launch

The three concept sites (Kitewind, Small Hours, Plumb & Level) are made-up businesses and the page says so. Swap in real projects as you finish them.

## Where things are

| File | What is in it |
| --- | --- |
| `index.html` | All the text on the page |
| `css/style.css` | Colors, type and layout. The main colors are at the top |
| `js/concepts.js` | The three concept sites |
| `js/main.js` | The 3D page, the resizable viewer, the form |
| `favicon.svg` | The logo mark |
| `fonts/` | Mona Sans, free to use under the SIL Open Font License |

## Put it online

Upload the folder to any web host, or use GitHub Pages: in the repository's Settings, open Pages and choose the branch to publish.
