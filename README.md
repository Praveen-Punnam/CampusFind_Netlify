# CampusFind — Netlify full-stack edition

Anonymous campus lost-and-found PWA. New database starts empty; no sample posts or contact details. This is a separate implementation from the Flask/SQLite version.

## Stack
- Frontend: HTML, CSS, JavaScript (dark responsive interface).
- Backend: Node.js Netlify Function (netlify/functions/reports.mjs).
- Persistence: Netlify managed PostgreSQL (SQL migrations in netlify/database/migrations/).
- Photo uploads: browser-compressed JPEG, validated and re-encoded by server, with metadata stripped; stored as a bounded binary field in PostgreSQL. Lost photos optional; found photos required.
- PWA: manifest, icons, service worker. Internet needed for current reports and posting. Compatible mobile/desktop browsers can install to the home screen.

## Deploy — GitHub + Netlify (recommended, not a static drag-and-drop upload)
1. Extract CampusFind_Netlify.zip into a new folder. The root must contain package.json, netlify.toml, public/, src/ and netlify/.
2. Create a new private GitHub repository named campusfind-netlify. Upload all source files, preserving the folders. Do not upload node_modules or secrets. You can use GitHub web upload, or in Windows CMD, inside the extracted folder:
   ```cmd
   git init
   git add .
   git commit -m "CampusFind Netlify full-stack app"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/campusfind-netlify.git
   git push -u origin main
   ```
3. Sign into https://app.netlify.com/ with GitHub. Create a free credit-based account/team. Add new project → Import an existing project / Import a Git repository → choose GitHub and the repository.
4. Base directory: repository root (blank). Build command: npm run build. Publish directory: public. Functions directory: netlify/functions (configured by netlify.toml). Node 22 configured.
5. Set an environment variable named STAFF_PIN to a unique long password (at least 12 characters). Enter it privately in Netlify's environment variable UI, with Functions/runtime scope if shown. Do not put it in GitHub or the public directory. The app rejects writes until the password is configured. Staff use it to mark collected or remove posts; normal students never enter it.
6. Deploy the project. The @netlify/database package and versioned migration allow Netlify to provision the managed PostgreSQL database and apply the schema automatically on deploy. In the project dashboard, check Data & Storage → Database. If the platform asks to create a database, choose Create a database for this project, then redeploy. If a database is unavailable on your team's plan or migration fails, check deployment logs before retrying. No separate SQLite file is used.
7. Open the production HTTPS URL (your project's .netlify.app domain). Ensure the production site is public before sharing it. If the deployment is private by default, configure visitor access appropriately.
8. Test with fictional posts: create a found report including a photo and collection point, open the same production URL on another phone/laptop, confirm the item is visible, then mark collected using the staff password. Browse and detail pages check for updates once per minute while visible, and whenever the page becomes visible. The search results cap at the latest 200 matching posts; narrow filters as needed.
9. On compatible Android browsers use Install app/Add to Home Screen; on iPhone, Safari Share → Add to Home Screen; desktop Chrome/Edge may offer Install. The same responsive website works in supported browsers without installation. This is not a native APK or App Store app.
10. Remove any test posts using the staff controls. Share the URL with campus users only after approval and testing.

## Privacy and limits
No personal-name, email, phone or direct-contact fields. Text guards detect common contact patterns; image metadata is stripped, but visible personal information cannot be reliably detected or redacted automatically. Users must check photos before posting; staff must moderate reports and verify ownership. Rate limits restrict anonymous posting and staff password attempts per hashed network address, but this is still a classroom prototype; consider campus authentication, robust moderation, audit logs and stronger anti-abuse controls before broad public rollout. Never store secrets in the repository. Production and deploy previews may use separate database branches; test shared updates on the same production URL.

Netlify free hosting currently uses monthly usage credits with a hard limit, not infinite lifetime hosting. It does not require a monthly manual renewal, but if credits run out projects may pause. Database, network traffic and functions consume credits. Check Usage & billing before sharing widely. Automatic checks happen every 60 seconds while the board is visible; close inactive tabs to save credits. Plan terms may change. Keep backups of real data. The PythonAnywhere version is separate; data will not migrate automatically.

## Local checks
Install Node.js 22 or newer, then:
```
npm ci
npm run build
npm test
```
The test suite uses an isolated local PostgreSQL-compatible PGlite database to apply the same migration and test API behavior without a cloud account. For live local development, consult Netlify Dev / Netlify Database local development docs; link to a Netlify project if required and use your own STAFF_PIN. Do not deploy only public/ because the backend would be missing. Cloud deployment and real-device installation must be verified after account setup.

Official references:
- https://docs.netlify.com/build/data-and-storage/netlify-database/getting-started/
- https://docs.netlify.com/start/quickstarts/deploy-from-repository/
- https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/
