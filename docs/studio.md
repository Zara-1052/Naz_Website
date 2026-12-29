# Publishing from Naz’s studio

This is an isolated prototype on naz-studio. The public release and design preview contain no editor. There is no live account or invitation.

## Try it on this Mac

With Node 24, run `npm ci` once if dependencies have changed. From the project root run `npm run build && npm run studio`. Open [the local editor](http://127.0.0.1:8164/admin/). Stop it with Control-C.

The simulator binds to loopback, supplies a test editor and runs the Netlify Blobs emulator in a fresh folder under scripts/verify. A new session starts with no publications. A draft lives in the same browser profile between sessions. This simulation cannot verify actual Netlify login, email or production storage. Use only test content here.

On a fresh simulator, run `python3 scripts/check_studio.py scripts/verify/studio-demo` with Python Playwright and Chrome. Choose a fresh output folder on subsequent runs. The script confirms that drafts survive reload, cancel leaves the site alone, the full picture opens, edits can move an entry between galleries, and a mobile news post retains paragraphs and literal markup. It checks invalid requests and a stale save too.

## What changes when Naz publishes

The existing [CMS comparison](cms-research.md) describes Sveltia, hosted editors and a custom dashboard. The Waffles portfolio separates page configuration from rendering. Here the studio handles the three tasks that otherwise involve editing JSON. It needs neither a GitHub account for Naz nor a new server. Public visitors still get the original static collection if the service fails, plus a notice that recent additions are unavailable.

1. Choose Illustrations, Cakes or What’s New. A picture gets a title and a description for screen readers. A post can have paragraphs, a picture and an HTTPS link. The preview shows what will be submitted.
2. Save a draft on the current device or review and confirm publication. The browser prepares a web copy with a 4,096-pixel longest edge limit and a 4 MB upload limit. Keep original files separately. Browsers without WebP encoding may return a larger PNG. A JPEG input can fall back to JPEG. Oversized web copies are resized from the original in steps, retaining transparency for PNG files. The editor reports the smaller copy before publication. A failed upload stays in the editor.
3. The function checks the host, origin and server-side Identity role. It accepts only the three destinations. The editor never receives a storage credential. A new picture gets a unique key, then a conditional write updates the public list. If someone else published first, the second write fails and the editor keeps the entry. Orphaned files are unreachable through the picture endpoint and may still occupy storage.
4. Reloading Home or Cakes places new entries before the original collection. The same row calculation and viewer apply. News runs newest first. The edit list covers studio publications. The existing five pictures, cakes, studies and news remain in Git. A studio entry can be taken off the public site. Its picture is then unavailable through the site, but the stored bytes are retained. There is no drag-to-reorder action.

## Before a live trial

Use a separate test site for the first hosted exercise. Set NAZ_STUDIO_HOST in the function environment to exactly the intended hostname without a scheme or slash. Enable invite-only Netlify Identity, invite the editor, assign the naz-editor role in app metadata and sign in again. The home page forwards invitation and recovery fragments to /admin/. The login shell is public and unlinked. Only role-checked writes can publish. An unset or mismatched host returns an empty list to the public site and rejects studio access with 503. The simulator has no place in a deployment.

Check an actual invitation, password setup, expiry, sign-out, a non-editor account, an iPad file picker, failed upload and concurrent saves. Verify the original artwork and text on the public side after a reload. Review the web copy with Naz, especially high-resolution or transparent artwork. Confirm who will back up published Blobs and which editorial controls she wants before enabling a real site. The Git history covers the built-in collection only.
