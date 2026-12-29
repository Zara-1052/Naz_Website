# Oracle deployment and studio

The approved version is on naz-home. It uses main’s layout with the Favorite Things grid from naz-polish. The named Netlify preview and the previous public release are unchanged. Do not deploy the Oracle branch through Netlify. Historical experiments and their credentials are not used.

## Handoff

Oracle release `2785ea140c18` is running at `/opt/naz-website/current`. The SSH alias is `oracle`. The Nginx vhost is `/etc/nginx/sites-available/zz-naz-website`. It shares the existing Cloudflare Origin CA certificate for nazalibhai.com and *.nazalibhai.com. HTTP and the bare domain redirect to the HTTPS www hostname. The first installation created one Nginx Basic Auth user, naz. Retrieve its random password privately with `ssh oracle 'sudo -n cat /root/naz-website/editor-password'`. Keep the password out of the repository, screenshots and logs. Only use the editor on trusted devices. The browser can remember the login.

DNS remained with the user. Before changing the records, set a Cloudflare Configuration Rule for `http.host in {"nazalibhai.com" "www.nazalibhai.com"}` with SSL set to Strict. The default zone mode was Flexible. It would cause a redirect loop on this origin. Keep the proxy on for both names. Change the two existing CNAME records for @ and www from nazalibhai.netlify.app to A records for 146.235.203.57. Keep other records intact. Verify the public URL, practice page, redirects and login after cutover.

## Data flow

The static build contains the original pages and pictures. A public GET to /api/site returns the introduction, order and studio entries. The browser applies the saved text and order. The HTML and metadata seen by clients that skip JavaScript retain the build-time copy. New illustrations append to the end until moved. The private home editor shares its controls with the public practice page. Practice only changes browser state. The separate writing page offers a single saved draft on the current device and can change or withdraw studio entries. The static originals can be rearranged, not withdrawn through the editor.

Nginx authenticates /admin/ and forwards /admin/publish to a systemd-managed Unix socket. Node verifies the origin and authenticated name. SQLite stores each accepted revision and its uploaded picture together. Stale updates return 409. The last editor revision is authoritative after the first save. Withdrawal removes the public reference, while historical versions and bytes remain in SQLite. Uploads are web copies capped at 4 MB, with a 4096-pixel longest edge limit. Keep originals separately.

The durable file is `/var/lib/naz-website/library.sqlite`, outside releases. A machine failure could lose all live edits. Arrange a consistent off-host SQLite backup before relying on the site as an archive. No off-host transfer or scheduled backup was configured.

## Operations and evidence

- Run `ssh oracle 'sudo -n systemctl status naz-website --no-pager'` to inspect service health. The Node service has no public TCP listener.
- Build from a clean, committed revision with `npm run build`. The [staging script](../deploy/stage.sh) transfers only dist/public, the bundled server and configuration, then checks SHA-256 hashes. [install.sh](../deploy/install.sh) is for first installation only. For later releases, stage separately, check the configuration diff, update the current symlink atomically and restart the service. Test Nginx before any configuration reload.
- Local evidence in scripts/verify includes oracle-stage.log, oracle-install.log, oracle-before.log, oracle-after.log, oracle-check.sh, oracle-check.log, oracle-browser.log, oracle-origin/ and oracle-social.log. The network test checked the Cloudflare CA chain and the Oracle IP directly. The browser script pins the verified origin key for the direct test. No DNS override was applied outside that browser.
- The live editor login and a deliberately stale write were checked without publishing test content. Successful publishing, undo, reordering, conflict handling and upload behavior were exercised locally with a separate SQLite database. Physical iPad and end-to-end Cloudflare checks are pending.
