# MemoryNest

React + Vite, Express, Prisma SQLite, PDFKit, Sharp and Cloudinary. Node 24 on Linux is the reference runtime. Serve the compiled frontend and the API from the same origin. The app uses one persistent writer. Avoid horizontally scaled replicas, ephemeral filesystems and network-mounted SQLite files.

## Protecting responses

Deploy both frontend and API together with the additive database migration. Existing invitations pause until the owner selects **Set up encryption** on the dashboard. Save the recovery code in a password manager. Losing it can permanently prevent access even after a password reset. Use **Lock this tab** before leaving a shared device and close any other open tabs. The code is cached in session storage, which browsers may restore.

Open each scrapbook and select **Encrypt older responses**. The browser checks that each encrypted response can be opened before uploading. Each entry is replaced separately, so retry after interruptions. Check storage cleanup logs for failed deletions. Backups and exported PDFs may retain plaintext. Share fresh links to include the public key fingerprint. Older links rely on the server for the correct key.

Web Crypto uses ephemeral P-256 ECDH per response, HKDF-SHA256 and AES-256-GCM with random IVs and field labels. A random 256-bit recovery code wraps the owner’s private key. The database alone cannot decrypt new answers, personal notes or response photos. Names, book details, covers, prompts, counts and timestamps remain visible. Anyone controlling delivered JavaScript or the browser could capture secrets. Require HTTPS and review production changes. No server-side recovery key is required.

## Local development

Copy .env.example to .env and run the following from the project root.

    npm ci
    npm run generate
    touch prisma/dev.db
    npm run migrate
    npm run build
    npm start

Visit http://localhost:3000. Rebuild after frontend changes. The separate build commands are npm run build:frontend and npm run build:backend. Without SMTP, development signs users in directly without verifying email and disables email resets. Production requires SMTP, verified accounts and a separate production database. Local photos live under media/. Use synthetic data only in this mode. After registering, run SEED_EMAIL=your_registered_email npm run seed to create a sample book.

Run npm test after building with Chromium and poppler-utils installed. Set CHROMIUM if the binary is outside /usr/bin/chromium. Tests create a disposable SQLite database under /tmp and listen on port 3217. They use local images and test-mode emails. Tests check photo inclusion by inspecting distinctive image widths in the downloaded PDF, compare preview bytes, extract text and verify database results. No real messages are sent.

## Production checklist

1. Provision a Linux host with Docker Compose v2, persistent encrypted disk and at least 2 GB available to the app plus OS headroom. Set DNS A and, if available, AAAA records for DOMAIN to that host. Allow inbound 80 and 443. Keep 3000 private. Check regional requirements for data transfers, age limits, consent and retention with counsel before launch. Customize contact, privacy and terms in main.jsx.
2. Set DOMAIN to the bare hostname. Supply CLOUDINARY_URL, SMTP_URL, FROM, CONTACT and optional ALERT_URL through your hosting provider's secret manager or protected runtime environment. Never put credentials in Git, build arguments or VITE_ variables. Use a dedicated Cloudinary product environment with authenticated uploads, restricted originals and unsigned upload presets disabled. Use an SMTP provider with TLS, a verified sender and SPF/DKIM/DMARC. Use the provider's URL format with percent-encoded credentials. The alert endpoint accepts plain text POST.
3. Run docker compose up -d --build. Caddy obtains and renews HTTPS certificates. Express trusts one proxy in this configuration. For another host set ORIGIN to the exact HTTPS origin without a trailing slash, PROXY_HOPS to the exact trusted count and DATABASE_URL to file:/data/nest.db. Mount /data writable by the node user. Keep the app behind the proxy. The container runs prisma migrate deploy before listening. Back up first on upgrades. Generate versioned migrations with npx prisma migrate dev --name change_name in development only.
4. Verify /health, logs, HTTPS redirects, new registrations, real verification and reset delivery, an authenticated image upload and deletion, WhatsApp link metadata and an actual PDF on staging. Test from separate networks and mobile browsers. Confirm a signed photo link fails without its owner's session. Recheck after release. Configure uptime checks against /health, disk alerts, container restarts, Cloudinary quota and email delivery alerts. Investigate media cleanup errors using the logged asset ID. Avoid logging request bodies, cookies and URLs with signatures. Gate launch on a security review and load test.
5. The backup service takes daily consistency-checked SQLite snapshots in the snapshots volume with a rolling 30-day window. Replicate them encrypted off host. Enable matching Cloudinary asset backups and deletion retention separately. Test restoration on an isolated host by stopping app and backup, replacing nest.db with a verified snapshot, removing stale WAL and SHM files from the restored copy, setting node ownership, restoring corresponding Cloudinary assets and checking counts and image access. Invalidate old sessions and apply deletion requests since the snapshot before resuming. Database deletion cascades immediately. Storage deletion is best effort and requires manual cleanup after provider errors or interrupted uploads. Exports are streamed from memory. Only job selections persist for roughly a day. Owner downloads remain outside the service.
6. Verify a domain property in Google Search Console with the supplied DNS TXT record. Submit https://your-domain/sitemap.xml and inspect the homepage. Only the homepage is listed. Application routes and photos send noindex headers. robots.txt keeps crawlers out of the API. Indexing and ranking are up to search engines.

## Capacity and costs

Budget estimates in USD, not provider quotes. A small persistent VM can cost $10–30/month, backups $1–10/month and a domain $10–30/year. SMTP may be free at low volume or around $10–25/month. Cloudinary plans meter storage, delivery and transformations. Check authenticated delivery access, quotas, overage policies and current pricing before launch. 1,000 books with 20 submissions and three 500 KB photos per submission use about 30 GB before backups. Downloading all of them once consumes another 30 GB plus PDF overhead. Free hosts often sleep, erase local databases on deploy or limit CPU and response duration. PDF generation runs on the host and consumes CPU, memory and image delivery bandwidth with each new selection. No per-PDF service is required.

Responses allow up to 16 photos sharing 4 MiB before encryption. The browser checks image type and a 40 megapixel limit. Server-side validation of image contents is unavailable for encrypted files. Browser PDF exports use up to 150 entries, 120 photos resized to 1800 px, 80 MB of compressed images, two million serialized characters and a 90 second rendering budget. Split large books into volumes. Fonts target Latin, Tamil and common emoji.

## HTTP API

Calls use the same origin. Send X-Nest with value 1 on mutations and include the HTTP-only sid cookie for owner endpoints. JSON by default. Multipart calls carry a JSON string in data plus binary fields. Errors return an error string with 400 for validation, 401 for missing login, 403 for forbidden access, 404 for missing or unowned objects, 409 for conflicts, 429 for throttling or 5xx for server failures. Page numbers start at 1 with 12 results. See test.js for executable request examples.

| Method and route | Input or result |
|---|---|
| POST /api/auth/signup, /api/auth/login | email and password, plus name on signup |
| POST /api/auth/verify, /api/auth/forgot, /api/auth/reset | token, email, or token and new password respectively |
| POST /api/auth/logout | Empty object |
| GET /api/config | Public limits and contact |
| GET /api/me?page=1 | Profile, counts, books and latest entries. Friends counted by distinct display name |
| POST /api/me, DELETE /api/me | Multipart name and optional avatar, or JSON password to delete |
| POST /api/books, POST /api/books/:id | Multipart title, display, description, theme index, closed flag, ordered questions with text, required and long. Optional cover. Pass current version for updates |
| GET /api/books/:id?page=1, DELETE /api/books/:id | Owner book and entry summaries, or delete |
| GET /api/s/:id | Public prompts and introduction |
| POST /api/s/:id | Multipart UUID nonce, version, name, consent, public and ephemeral keys, encrypted message and answers keyed by question ID, encrypted photos |
| GET /api/books/:id/entries/:sid | Individual owner-only entry |
| GET /api/image/:ref | Short-lived signed reference. Private images also require session |
| GET /api/books/:id/selection | All selectable entry summaries |
| GET and POST /api/keys | Owner public key and wrapped private key. Initial setup only |
| POST /api/books/:id/entries/:sid/encrypt | Owner replaces one older response with its encrypted version |
| POST /api/books/:id/pdf | Retired (410). The browser generates the PDF locally |

## Files and attribution

Brand wording is in index.html, home.jsx, main.jsx, server.js and pdf.js. Themes and prompts live in shared.js. The example text is fictional. Landing imagery uses Pexels photo 708392 and Unsplash images photo-1529333166437-7750a6dd5a70 and photo-1511632765486-a01980e01a18. Check license and model permissions for the planned launch. Fontsource packages supply locally bundled fonts.

## Illustrated albums

Use /#sample to open the six-page demo. Select an illustrated theme under Settings & questions. Existing theme IDs 0–4 retain their order. Golden Sunshine and Spooky Nights use IDs 5 and 6. Theme artwork is drawn in art.js and used as inline vectors in the browser and PDF. The sample uses fictional stories and additional photography from Pexels 1438072 and Unsplash photo-1506869640319-fe1a24fd76dc and photo-1529156069898-49953e39b3ac. Photo shapes in the demo may crop the example pictures. PDFKit fits originals inside the printed page and adapts pagination to real answers. The Read album control appears once a response arrives.

## Vercel with Prisma Postgres

Use the repository root and Vite preset. Leave the build command and output directory overrides off so vercel.json applies. The Node function receives API and share requests. Browser routes fall back to index.html. Production builds run the PostgreSQL migrations in prisma/pg only. Keep both model definitions aligned when changing schemas. SQLite development data is separate.

In Vercel Project Settings → Environment Variables, connect a dedicated empty Prisma Postgres database (DATABASE_URL, POSTGRES_URL or PRISMA_DATABASE_URL), and set SMTP_URL and FROM for verification mail, CLOUDINARY_URL for images and optionally CONTACT and IMAGE_SIGNING_KEY. Use a verified sender. If setting ORIGIN, use the public HTTPS origin without a path. Use a separate initialized database for previews. Redeploy after changing settings. Never commit secrets.

Check /signup, /api/config and /health. Verify email delivery and authenticated Cloudinary raw file upload, retrieval and removal on staging. Serverless request limits include multipart framing and encrypted text. Enable provider backups and plan session cleanup.
