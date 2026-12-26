import videoHost from './worker.js';
import gateHtml from './gate.html';
import { blog } from './blog.js';
import { site, preview, blogColors } from './site.js';
import { controlPage, controlApi } from './control.js';
import { signedIn } from './auth.js';
import { enquiry } from './business.js';

const SITE_HOST = 'nightpeakstudio.com';
// Every page of the backend. Their data is checked again, request by request, where it is read and saved.
const PRIVATE = /^\/(control|studio|write|upload\.client\.js)(\/|$)/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // The public website, sent here by the gateway Worker. The backend can't be reached through this address.
    if (url.hostname === SITE_HOST) {
      if (PRIVATE.test(url.pathname)) return env.SITE.fetch(request);
      const story = await blog(request, env);
      return story ? blogColors(story, env) : site(request, env);
    }

    if (url.pathname === '/enquiry') return enquiry(request, env, ctx);
    if (url.pathname.startsWith('/preview/')) return preview(request, env, url);
    if (url.pathname.startsWith('/control/api/')) return controlApi(request, env, url);
    if (PRIVATE.test(url.pathname) && !url.pathname.startsWith('/write/api/')) {
      if (!(await signedIn(request, env))) return gate();
      if (/^\/control\/?$/.test(url.pathname)) return controlPage();
    }
    if (url.pathname === '/') return Response.redirect(url.origin + '/control', 302);
    return (await blog(request, env)) || videoHost.fetch(request, env, ctx);
  },
};

// The password page. It is all anyone gets until they sign in: no menus, no code, no names of what is inside.
function gate() {
  return new Response(gateHtml, { status: 401, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  } });
}
