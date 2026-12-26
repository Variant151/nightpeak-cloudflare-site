// A short record of what happened in the backend, newest first.
const KEY = '_site/activity.json';
const MAX = 300;

export async function activity(env) {
  return (await (await env.BLOG.get(KEY))?.json()) || [];
}

// The same thing twice in a row within an hour is one line with a count.
export async function note(env, what, detail = '') {
  try {
    for (let tries = 0; tries < 4; tries++) {
      const object = await env.BLOG.get(KEY);
      const list = object ? await object.json() : [];
      const at = new Date().toISOString(), last = list[0];
      if (last && last.what === what && last.detail === detail && Date.parse(at) - Date.parse(last.at) < 36e5) Object.assign(last, { at, n: (last.n || 1) + 1 });
      else list.unshift({ at, what, detail: String(detail).slice(0, 200) });
      const saved = await env.BLOG.put(KEY, JSON.stringify(list.slice(0, MAX)), { httpMetadata: { contentType: 'application/json' }, onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' } });
      if (saved) return;
    }
  } catch (err) {
    console.error(err); // Keeping the record must never stop the work itself.
  }
}
