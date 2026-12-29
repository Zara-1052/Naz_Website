# All Things Snazzy…

Naz Alibhai’s illustrations, cakes, favorite books and classroom activities, news and contact form. [Portfolio plan](docs/portfolio-plan.md) describes the three branches. PLAN.md and NAZ-GUIDE.md document the older upgrade experiment. Its Sveltia bundle and login were never configured. The public build deliberately omits that admin folder.

## Studio branch

[Studio design and test instructions](docs/studio.md) cover the private editor prototype on this branch. This build serves the new login at /admin/ and leaves the older Sveltia files in the repository only. The existing public pages still use the static build. A Netlify Function supplies new additions.

For the studio, run `npm run build` then `npm run studio` and open http://127.0.0.1:8164/admin/. This simulator signs you in as a test editor and uses a new local data directory every time. No live credentials are needed. On this branch use this server for the public checks too, with `--base http://127.0.0.1:8164` on a fresh simulator, before adding any test entries.

## Run locally

Use Node 24 and npm. Run `npm ci`, then `npm run build`. Serve only the generated site with `python3 -m http.server 8163 --bind 127.0.0.1 --directory dist/public`. Netlify builds from Git and publishes the same directory. The redirects in netlify.toml send old Art links to Home.

For a browser check with Python Playwright and installed Chrome, run `python3 scripts/check_site.py scripts/verify/check` against that server. Give each run its own output folder. It blocks the external form submission and checks all seven pages, the menu, gallery order, keyboard controls, overflow and the news post.

## Change the site

- Edit pages in `src/pages`, shared header and footer in `src/partials`, and colors in `src/css/tokens.css`.
- Put original illustrations in `photos/originals` and list them in reading order in `content/portfolio.json`. Use a plain filename with letters, numbers, hyphens or underscores. Include a description and an optional caption. Tutorial work has its own file, `content/art.json`, and cakes use `content/cakes.json`.
- The build reads image dimensions and writes full-size links, width and height attributes and smaller WebP candidates. The gallery uses the width divided by the height to give each image its share of the row. The desktop rows have three pictures, with two pairs at the end if four are left. A phone shows the portfolio one picture at a time. The viewer loads the supplied full-resolution files.
- When changing the turtle or lettering, check the white margins in `scripts/gallery.mjs`. The crop coordinates belong to those particular exports.
- Add news to `content/posts.json`. The date is the post date. Optional fields are image, imageAlt, link (HTTPS) and linkText. The browser renders plain text, newest first. The existing contact form goes to Formspree.
