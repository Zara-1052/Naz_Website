# All Things Snazzy…

Naz Alibhai’s portfolio runs on Oracle with Nginx and a small Node 24 service. [Operator notes](docs/studio.md) describe the installation and DNS handoff. [Naz’s walkthrough](docs/naz-walkthrough.md) explains how to practice and publish. The experiments described in PLAN.md, NAZ-GUIDE.md and docs/portfolio-plan.md predate the Oracle deployment. The Netlify and Sveltia files are historical and do not ship to Oracle.

## Run locally

Use Node 24. Install with `npm ci`, build with `npm run build`, then run `npm run studio`. Open http://127.0.0.1:8164/ for the site, /practice/ for the tutorial, /admin/ for the home editor, and /admin/write.html to add work. The local simulator starts with an empty SQLite database each time and simulates sign-in on loopback. Keep it local. Production authenticates through Nginx.

With Python Playwright and Chrome, run these against a fresh simulator from the root. Give each repeat its own output directory.

```sh
python3 scripts/check_layout.py scripts/verify/layout-check
python3 scripts/check_site.py scripts/verify/site-check
python3 scripts/check_bio.py scripts/verify/bio-check
python3 scripts/check_home_editor.py scripts/verify/home-check
python3 scripts/check_studio.py scripts/verify/editor-check
```

## Change the site

The build appends a content version to local CSS, scripts and manifests linked in HTML. Browser scripts bundle their imports, so changing a shared module also changes the URLs of its callers. Deploy the generated HTML and assets together. This keeps a cached stylesheet from an earlier layout from arranging all nine books in a single row.

- Edit pages in `src/pages`, shared header and footer in `src/partials`, and colors in `src/css/tokens.css`.
- Use [Edit my About page](https://www.nazalibhai.com/admin/about.html) to change the biography. Blank lines separate paragraphs. The home introduction, classroom photo and logos are independent of the biography.
- The default home introduction lives in content/home.json. Keep the five original file paths in content/portfolio.json stable. The editor saves their order by path alongside the IDs of new illustrations. The old tutorial images remain in the repository and are excluded from the build. Cakes use content/cakes.json.
- The build reads image dimensions and writes full-size links, width and height attributes and smaller WebP candidates. The gallery uses the width divided by the height to give each image its share of the row. The desktop rows have three pictures, with two pairs at the end if four are left. A phone shows the portfolio one picture at a time. The viewer loads the supplied full-resolution files.
- When changing the turtle or lettering, check the white margins in `scripts/gallery.mjs`. The crop coordinates belong to those particular exports.
- Use [the writing editor](https://www.nazalibhai.com/admin/write.html) for news. Each new announcement appears above all previous announcements. To correct an existing announcement, use Edit under “On my website”. The two original posts in `content/posts.json` provide initial and fallback content. Preserve their IDs. The existing contact form goes to Formspree.
