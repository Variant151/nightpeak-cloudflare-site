# Nightpeak Studio

Ready-to-deploy $0/month multi-page site for **nightpeakstudio.com**.

## 3-Step Launch
1. **Unzip** `nightpeak-cloudflare-site.zip`.
2. **Design & Configure**: Open `index.html?design=1` in your browser (or press `Shift + D`) on your own computer to preview the announcement strip, logo and background video. Click **Copy config.js** to copy the updated settings. Add your Cloudflare video URLs and website links in `config.js`.
3. **Deploy Free on Cloudflare Pages**: Go to Cloudflare Dashboard → **Workers & Pages → Create → Pages → Direct Upload** (or connect a GitHub repo), upload this folder, and attach `nightpeakstudio.com`.

## Control center

`https://media.nightpeakstudio.com/control` runs everything: the site's words, menu, colors, pages and code, plus videos, the blog, pictures, view counts, history and opening or closing the site. One password covers all of it.

**Once the site has been published from the control center, it comes from there and not from `config.js`.** `config.js` and the words in the HTML pages are the starting point, and what visitors get if the backend is ever down. Layout, CSS and scripts still come from this repository. To make something new editable, add it to `video-host/src/fields.js`.

## Edit and preview locally

Upload videos at `https://media.nightpeakstudio.com/studio`. Add each one to the section where it should show, and it appears there by itself (setup is in `video-host/README.md`).

Edit `config.js` to update the site. Put a direct MP4 URL in a video card’s `src`. Landscape cards also accept YouTube links. A card with an empty `src` stays off the site. The `tag` and `poster` fields are optional.

Run `python3 -m http.server 3000 --bind 127.0.0.1` from this folder, then open `/index.html?design=1` on port 3000. If you use the Live Designer, copy your changed values back into `config.js` to keep its editing notes.

## Pages and search
The Business page (`business.html`) has its own `assets/css/business.css` and `assets/js/business.js`. Its words, packages and prices are in the `business` section of `config.js`. Requests from its form go to the control center, under Business.

Each page is a plain HTML file with the menu, footer, title and share details written in it, so a menu change has to be made in every page. `config.js` fills in projects, videos, the about text and the resume. The home page picks up the three newest blog stories by itself. When you add a page, add it to `sitemap.xml` too.

After changing the CSS, JavaScript or `config.js`, you can raise the `?v=` number in the pages so returning visitors get the new file straight away.

## Resume
Edit the `resume` section of `config.js` to update `resume.html`. The page is public, so keep phone numbers, home addresses and references out of it. The page's **Print or Save as PDF** button makes a clean copy from the same text.

## Blog
Write at `https://media.nightpeakstudio.com/write` with the upload page password. Stories appear at `/blog` as soon as they are published. The code is in `video-host/`.
