# Nightpeak gateway

Shows an "upgrading" page to every visitor of nightpeakstudio.com. The video host on media.nightpeakstudio.com is not affected.

- **Get in, or turn it on or off:** use the control center, or go to `https://nightpeakstudio.com/studio-access` and sign in.
- **Set or change the password** (16 characters or more), from this folder: `npx wrangler secret put SITE_PASSWORD`. Changing it signs every browser out.
- **Publish changes to the page:** `npx wrangler deploy` from this folder.
- **Remove it completely:** `npx wrangler delete`. The website goes back to how it was.
