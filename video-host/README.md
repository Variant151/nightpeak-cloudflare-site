# Nightpeak backend

One Worker (`nightpeak-video-host`) runs the control center, the video studio, the blog and the public site's content.

| File | What it does |
|---|---|
| `src/index.js` | Sends each address to the right part. Nothing of the backend is sent before the password. |
| `src/fields.js` | Every editable field. The forms, checks and starting values come from this list. |
| `src/content.js` | Draft, live copy, versions and checks. Stored in the private `nightpeak-blog` bucket under `_site/`. |
| `src/site.js` | Fills the site's pages with what was published, and draws previews. |
| `src/control.js`, `src/control.html` | The control center and its requests. |
| `src/auth.js`, `src/gate.html`, `src/activity.js` | The password, sign-ins and the activity record. |
| `src/business.js`, `src/business.client.js` | Requests from the Business page, prospects, follow-ups and the company checklist. |
| `src/sitecheck.js` | The website check in the Business tab. |

Prospects, requests and the checklist live only in the private `nightpeak-business` database (`business.sql`). Never add them to this repository, which is public.

`../gateway` is the Worker in front of nightpeakstudio.com. It shows the upgrades page while the site is closed, and sends pages here when it is open. If this Worker fails, it serves the site from its files.

A push to `main` publishes neither Worker. Deploy the backend first, then the gateway: `npx wrangler deploy` in each folder.

# Video host

Stores the site's videos in Cloudflare R2 and serves them from `media.nightpeakstudio.com`.
Upload at `/studio`, section by section. The site reads `/library.json`, so videos appear without editing `config.js`.

## Setup (once)

Run these in this folder. You need Node.js, and R2 turned on in the Cloudflare dashboard.

1. `npx wrangler login`
2. `npx wrangler r2 bucket create nightpeak-videos`
3. `npx wrangler deploy`
4. `npx wrangler secret put ADMIN_PASSWORD` and type a password of at least 16 characters.
   Then open the workers.dev address that step 3 printed, sign in, and upload a test video.
5. The `routes` line in `wrangler.jsonc` sends `media.nightpeakstudio.com` to this Worker. That domain is also
   connected to the older `nightpeak-media` bucket. The route takes priority, so leave the connection in place.
6. Push the site to GitHub `main`. Cloudflare publishes it automatically. This folder is not published with it.

## Video studio

- `src/studio.html` is the page, `src/upload.client.js` checks and sends files (shared with `/write`), `src/library.js` keeps the list, `src/auth.js` is the one sign-in for both pages.
- The list is `_library.json` in the `nightpeak-videos` bucket: every video, plus which section shows it and in what order. A video can be in several sections or none.
- To add a section to the site, add it to `PAGES` in `studio.html`, to `SINGLE` or `MANY` and `publicView` in `library.js`, and draw it in `assets/js/aurora-arcade.js`. Extra sections on the Video page can be made in the studio itself.
- Play counts are daily totals in the `plays` table (`stats.sql`).

## Blog

The same Worker runs the blog: `/write` is the private writing page and `/blog` is the public side.

- Stories, photos and versions are in the private `nightpeak-blog` bucket. View counts are in the `nightpeak-blog-stats` database (`stats.sql`).
- `/blog` on media.nightpeakstudio.com redirects to nightpeakstudio.com/blog, which has to be sent to this Worker.
- Topics (Personal, Mental health, Romance and what is inside each) are listed in `src/topics.js`. Each has a page at `/blog/topic/<name>`.
- Drafts save by themselves. A version is kept on every publish and every ten minutes while writing (the latest 60).

## Good to know

- Export videos as MP4 (H.264). Aim for a background video under 15 MB.
- Deleted videos wait under Deleted, still using storage, until they are deleted for good.
- Uploads stop at 9.5 GB (`MAX_TOTAL_GB` in `wrangler.jsonc`), below R2's 10 GB free storage allowance.
- Files added straight to the bucket are served by their own name, for example
  `https://media.nightpeakstudio.com/my%20video.mp4`, but do not appear on the site by themselves.
