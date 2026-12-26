// The record of every video and where it shows on the site.
//
// { videos: [{ key, title, ... }], layout: { reels: [key, ...], home: [key], ... },
//   sections: [{ id: 's-ab12cd', name }], darkness, background }
//
// `videos` holds everything stored. `layout` says which sections show which videos, in order.
// A video can be in several sections, or in none ("Not on the site").
export const LIBRARY_KEY = '_library.json';
export const VIDEO_KEY = /^videos\/[a-z0-9-]+\.(mp4|webm)$/;
export const YOUTUBE_KEY = /^youtube\/[\w-]{11}$/;
export const STILL_KEY = /^stills\/[a-z0-9-]+\.jpg$/;

// Sections that hold one video. A new one takes the place of the last.
const SINGLE = ['background', 'homewide', 'home', 'spotlight', 'resume'];
const MANY = ['reels', 'landscape', 'websites', 'blog'];
const CUSTOM = /^s-[a-z0-9]{6}$/;
const MAX_VIDEOS = 500;

const fail = (status, message) => Object.assign(new Error(message), { status });
const text = (value, max) => String(value || '').trim().slice(0, max);
const date = (value) => (value && !isNaN(new Date(value)) ? new Date(value).toISOString() : '');

export async function readLibrary(env) {
  const object = await env.BUCKET.get(LIBRARY_KEY);
  if (!object) return { library: clean({ videos: [] }), version: null };
  return { library: clean(upgrade(await object.json())), version: object.etag };
}

// Saves a whole library. It can move and edit videos but never drop one: that takes deleteVideo.
export async function saveLibrary(env, input, version) {
  const library = clean(input);
  const before = await readLibrary(env);
  const stale = fail(409, 'The list changed somewhere else.');
  if (before.version !== (version || null)) throw stale;
  const known = new Map(before.library.videos.map((v) => [v.key, v]));
  const kept = new Set(library.videos.map((v) => v.key));
  if (before.library.videos.some((v) => !kept.has(v.key))) throw fail(400, 'A video is missing from that list. Reload the page.');
  const wanted = library.videos.flatMap((v) => {
    const old = known.get(v.key);
    return [!old && VIDEO_KEY.test(v.key) && v.key, v.still && (!old || old.still !== v.still) && v.still];
  }).filter(Boolean);
  const found = await Promise.all(wanted.map((key) => env.BUCKET.head(key)));
  if (found.some((object) => !object)) throw fail(400, 'One of these videos is no longer stored. Reload the page.');
  const saved = await write(env, library, version);
  if (!saved) throw stale;
  return { library, version: saved };
}

// Reads, changes and saves, trying again if another save got in first.
async function change(env, work) {
  for (let tries = 0; tries < 5; tries++) {
    const { library, version } = await readLibrary(env);
    work(library);
    const next = clean(library);
    const saved = await write(env, next, version);
    if (saved) return { library: next, version: saved };
  }
  throw fail(409, 'Another save was in progress. Please try again.');
}

// Adds a finished upload to a section. With `replaces`, it takes over that video's details and places.
export async function addVideo(env, video, place, replaces) {
  if (!video || !(VIDEO_KEY.test(video.key) || YOUTUBE_KEY.test(video.key))) throw fail(400, 'Bad video.');
  if (VIDEO_KEY.test(video.key)) {
    const object = await env.BUCKET.head(video.key);
    if (!object) throw fail(404, 'That upload did not finish.');
    video.bytes = object.size;
  }
  video.added = new Date().toISOString();
  return change(env, (library) => {
    const old = library.videos.find((v) => v.key === replaces);
    if (!library.videos.some((v) => v.key === video.key)) {
      library.videos.unshift(old ? { ...video, title: old.title, subtitle: old.subtitle, tag: old.tag, link: old.link, from: old.from, until: old.until, off: old.off } : video);
      if (library.videos.length > MAX_VIDEOS) throw fail(413, `The library holds up to ${MAX_VIDEOS} videos. Delete some first.`);
    }
    const added = library.videos.find((v) => v.key === video.key);
    added.trashed = '';
    if (old && old !== added) {
      for (const list of Object.values(library.layout)) {
        const at = list.indexOf(replaces);
        if (at >= 0) list.splice(at, 1, video.key);
      }
      old.trashed = video.added;
    } else if (library.layout[place] && !library.layout[place].includes(video.key)) {
      if (SINGLE.includes(place)) library.layout[place] = [video.key];
      else library.layout[place].push(video.key);
    }
  });
}

// Removes a video and its files for good.
export async function deleteVideo(env, key) {
  if (!VIDEO_KEY.test(key) && !YOUTUBE_KEY.test(key)) throw fail(400, 'Bad video.');
  const result = await change(env, (library) => { library.videos = library.videos.filter((v) => v.key !== key); });
  if (VIDEO_KEY.test(key)) {
    const name = key.slice('videos/'.length).replace(/\.\w+$/, '');
    const { objects } = await env.BUCKET.list({ prefix: `stills/${name}` });
    const stills = objects.map((o) => o.key).filter((k) => new RegExp(`^stills/${name}(-t[a-f0-9]{6})?\\.jpg$`).test(k));
    await env.BUCKET.delete([key, ...stills]);
  }
  return result;
}

// What the public site reads. `background` and `videos` keep the shape the site has always used.
export function publicView(library, origin, now = new Date().toISOString()) {
  const byKey = new Map(library.videos.map((v) => [v.key, v]));
  const shows = (v) => v && !v.off && !v.trashed && (!v.from || v.from <= now) && (!v.until || v.until > now);
  const link = (key) => (key ? `${origin}/${key}` : '');
  const card = (v) => ({
    title: v.title, subtitle: v.subtitle, tag: v.tag || undefined, link: v.link || undefined,
    type: v.type, featured: false, duration: v.duration,
    src: YOUTUBE_KEY.test(v.key) ? 'https://www.youtube.com/watch?v=' + v.key.slice(8) : link(v.key),
    poster: link(v.still),
  });
  const list = (place) => library.layout[place].map((key) => byKey.get(key)).filter(shows);
  const one = (place) => list(place)[0] || null;

  const background = one('background');
  const main = one('spotlight');
  const videos = [
    ...(main ? [{ ...card(main), type: 'landscape', featured: true }] : []),
    ...list('reels').filter((v) => v !== main).map((v) => ({ ...card(v), type: 'vertical' })),
    ...list('landscape').filter((v) => v !== main).map((v) => ({ ...card(v), type: 'landscape' })),
  ];
  return {
    background: background && { url: link(background.key), poster: link(background.still), overlayOpacity: library.darkness },
    videos,
    homeWide: one('homewide') && { ...card(one('homewide')), type: 'landscape' },
    home: one('home') && card(one('home')),
    websites: list('websites').map(card),
    resume: one('resume') && card(one('resume')),
    sections: library.sections.map((s) => ({ name: s.name, videos: list(s.id).map(card) })).filter((s) => s.videos.length),
  };
}

const write = async (env, library, version) => {
  const saved = await env.BUCKET.put(LIBRARY_KEY, JSON.stringify(library, null, 2), {
    httpMetadata: { contentType: 'application/json' },
    onlyIf: version ? { etagMatches: version } : { etagDoesNotMatch: '*' },
  });
  return saved && saved.etag;
};

// Lists saved before sections existed: a background, and videos marked by shape.
function upgrade(saved) {
  if (saved.layout) return saved;
  const videos = saved.videos || [];
  const keys = (test) => videos.filter(test).map((v) => v.key);
  const main = keys((v) => v.featured && v.type !== 'vertical').slice(0, 1);
  const reels = keys((v) => v.type === 'vertical');
  return {
    videos: [...videos, ...(saved.background ? [{ ...saved.background, title: 'Background video' }] : [])],
    layout: {
      background: saved.background ? [saved.background.key] : [],
      home: reels.slice(0, 1), // The first reel was the one playing on the home page.
      spotlight: main, reels,
      landscape: keys((v) => v.type !== 'vertical' && v.key !== main[0]),
    },
  };
}

function clean(input) {
  if (!input || !Array.isArray(input.videos) || input.videos.length > MAX_VIDEOS + 1) throw fail(400, 'Bad video list.');
  const videos = input.videos.map((v) => {
    if (!v || !(VIDEO_KEY.test(v.key) || YOUTUBE_KEY.test(v.key)) || (v.still && !STILL_KEY.test(v.still))) throw fail(400, 'Bad video list.');
    return {
      key: v.key, still: v.still || '', bytes: Number(v.bytes) || 0,
      title: text(v.title, 120) || 'Untitled', subtitle: text(v.subtitle, 300), tag: text(v.tag, 30),
      link: /^https?:\/\//i.test(v.link || '') ? text(v.link, 500) : '',
      type: v.type === 'vertical' ? 'vertical' : 'landscape', duration: text(v.duration, 10),
      width: Number(v.width) || 0, height: Number(v.height) || 0,
      from: date(v.from), until: date(v.until), added: date(v.added), trashed: date(v.trashed), off: v.off === true,
    };
  });
  const byKey = new Map(videos.map((v) => [v.key, v]));
  if (byKey.size !== videos.length) throw fail(400, 'Bad video list.');
  const sections = (Array.isArray(input.sections) ? input.sections : []).filter((s) => s && CUSTOM.test(s.id)).slice(0, 20)
    .map((s) => ({ id: s.id, name: text(s.name, 60) || 'Untitled section' }));
  const layout = {};
  for (const place of [...SINGLE, ...MANY, ...sections.map((s) => s.id)]) {
    const list = input.layout && Array.isArray(input.layout[place]) ? input.layout[place] : [];
    const keys = [...new Set(list)].filter((key) => byKey.has(key) && !byKey.get(key).trashed);
    layout[place] = SINGLE.includes(place) ? keys.slice(0, 1) : keys;
  }
  const background = byKey.get(layout.background[0]);
  const darkness = Number(input.darkness);
  return {
    // Kept so that an older copy of this Worker can still read the list.
    background: background ? { key: background.key, still: background.still, bytes: background.bytes } : null,
    videos: videos.map((v) => ({ ...v, featured: layout.spotlight[0] === v.key })),
    layout, sections,
    darkness: darkness >= 0.35 && darkness <= 0.92 ? darkness : 0.46,
  };
}
