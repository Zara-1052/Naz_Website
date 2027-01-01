# Oracle deployment and studio

The approved version is on naz-home. It uses main’s layout with the Favorite Things grid from naz-polish. The named Netlify preview and the previous public release are unchanged. Do not deploy the Oracle branch through Netlify. Historical experiments and their credentials are not used.

## Handoff

The active release is the target of `/opt/naz-website/current` on SSH host `oracle`. The Nginx vhost is `/etc/nginx/sites-available/zz-naz-website`. It shares the existing Cloudflare Origin CA certificate for nazalibhai.com and *.nazalibhai.com. Both hosts now use proxied A records and a host-specific Strict SSL rule.

To change the editor password from your Mac, run `ssh -t oracle 'sudo htpasswd -B -C 11 /etc/nginx/naz-website.htpasswd naz'` and enter the new password twice. This updates the existing user. The root-only editor-password file contains only the initial password and becomes obsolete after a change. Test the new login in a private browser window. Keep the password out of the repository and logs.

## Data flow

The About editor at /admin/about.html loads the current biography from /api/site. The default is in content/about.json. A save replaces only the bio field in a complete SQLite revision. Both /about and /about.html go through the Node service so the saved text is present in the response before any browser scripts run. The service reads the built About template at startup, so restart it when the template or its asset URLs change. The preview and public page share the plain-text formatter in studio/biography.mjs. The first “cooking camp for kids” links to the Dubai article. If those words are gone, the article link follows the biography.

The two original announcements have stable IDs in content/posts.json. When a saved revision predates this feature, the service supplies the originals from that file on read. Subsequent writes preserve them in the revision as originalPosts. They are editable, but cannot be withdrawn or moved to a gallery. The public page lists news from items in insertion order (newest first), followed by originalPosts. Edits replace a single entry in place. If the service is unreachable, the page shows the original static announcements with a warning. This fallback may predate corrections.

The static build contains the original pages and pictures. A public GET to /api/site returns the introduction, order and studio entries. The browser applies the saved text and order. The HTML and metadata seen by clients that skip JavaScript retain the build-time copy. New illustrations append to the end until moved. The private home editor shares its controls with the public practice page. Practice only changes browser state. The separate writing page offers a single saved draft on the current device and can change or withdraw studio entries. The static originals can be rearranged, not withdrawn through the editor.

The home editor saves title, showTitle and imageAlt by picture ID. The five original IDs are image paths in originalArt, initialized from content/portfolio.json for older revisions. Uploaded illustrations use the same fields on items. The viewer only displays a title when showTitle is true. The static gallery also starts with empty illustration captions. Hidden titles remain in the public feed, so they should never contain private notes.

Nginx authenticates /admin/ and forwards /admin/publish to a systemd-managed Unix socket. Node verifies the origin and authenticated name. SQLite stores each accepted revision and its uploaded picture together. Stale updates return 409. The last editor revision is authoritative after the first save. Withdrawal removes the public reference, while historical versions and bytes remain in SQLite. Uploads are web copies capped at 4 MB, with a 4096-pixel longest edge limit. Keep originals separately.

The durable file is `/var/lib/naz-website/library.sqlite`, outside releases. A machine failure could lose all live edits. Arrange a consistent off-host SQLite backup before relying on the site as an archive. No off-host transfer or scheduled backup was configured.

## Operations and evidence

- Run `python3 scripts/check_layout.py scripts/verify/live-layout --live` to check the public site through Cloudflare. It loads the seven pages and the practice editor at 19 widths, including both sides of the gallery and navigation breakpoints. Without `--live`, it uses the local simulator and checks both private editor screens too.

- Run `ssh oracle 'sudo -n systemctl status naz-website --no-pager'` to inspect service health. The Node service has no public TCP listener.
- Build from a clean, committed revision with `npm run build`. The [staging script](../deploy/stage.sh) transfers only dist/public, the bundled server and configuration, then checks SHA-256 hashes. [install.sh](../deploy/install.sh) is for first installation only. For later releases, stage separately, check the configuration diff, update the current symlink atomically and restart the service. Test Nginx before any configuration reload.
- Local evidence in scripts/verify includes oracle-stage.log, oracle-install.log, oracle-before.log, oracle-after.log, oracle-check.sh, oracle-check.log, oracle-browser.log, oracle-origin/ and oracle-social.log. The network test checked the Cloudflare CA chain and the Oracle IP directly. The browser script pins the verified origin key for the direct test. No DNS override was applied outside that browser.
- The public editor login was checked through Cloudflare without publishing test content. Successful publishing, undo, reordering, conflict handling and upload behavior were exercised locally with a separate SQLite database. Physical iPad testing remains open.
