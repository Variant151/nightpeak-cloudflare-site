# Nightpeak Studio — Aurora Arcade (Cloudflare Pages + WordPress.com Free)

Ready-to-deploy $0/month multi-page site for **nightpeakstudio.com**.

## 3-Step Launch
1. **Unzip** `nightpeak-cloudflare-site.zip`.
2. **Design & Configure**: Open `index.html?design=1` in your browser (or press `Shift + D`) on your own computer to preview your company banner, logo, background video, and WordPress.com domain. Click **Copy config.js** to copy the updated settings. Add your Cloudflare video URLs and website links in `config.js`.
3. **Deploy Free on Cloudflare Pages**: Go to Cloudflare Dashboard → **Workers & Pages → Create → Pages → Direct Upload** (or connect a GitHub repo), upload this folder, and attach `nightpeakstudio.com`.

## Edit and preview locally

Upload videos at `https://media.nightpeakstudio.com/studio`. They appear on the site by themselves (setup is in `video-host/README.md`).

Edit `config.js` to update the site. Put a direct MP4 URL in a video card’s `src`. Landscape cards also accept YouTube links. Leave `src` empty for a placeholder. The `tag` and `poster` fields are optional.

Run `python3 -m http.server 3000 --bind 127.0.0.1` from this folder, then open `/index.html?design=1` on port 3000. If you use the Live Designer, copy your changed values back into `config.js` to keep its editing notes.

## Resume
Edit the `resume` section of `config.js` to update `resume.html`. The page is public, so keep phone numbers, home addresses and references out of it. The page's **Print or Save as PDF** button makes a clean copy from the same text.

## Free Blog Sync via WordPress.com
Keep `very-deer-lady.wpcomstaging.com` set to **Public** under WordPress.com **Settings → General → Privacy**. Every post you publish in WordPress.com automatically appears on `nightpeakstudio.com/blog.html` in the Aurora Arcade Bento layout.
