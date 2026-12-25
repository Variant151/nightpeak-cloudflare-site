// Every story title draws its own mountain. The same title always gives the same one.
function random(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function ridge(r, base, height, at, steps) {
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    const far = Math.abs(x - at);
    const lift = Math.max(0, 1 - far * 2.5) ** 1.35 * height;
    points.push([Math.round(x * 1000), Math.round(base - lift - (far < 0.5 / steps ? 0 : r() * height * 0.3))]);
  }
  return points;
}

const line = (points) => 'M' + points.map((p) => p.join(' ')).join('L');

// Shapes: tall for phones, wide for computers, low for the strip behind the writing page title.
export function peak(title, shape) {
  const H = { tall: 1000, wide: 640, low: 400 }[shape] || 1000;
  const r = random(title);
  const at = (r() < 0.5 ? 8 : 9) / 14;
  const hue = Math.round(158 + r() * 62);
  const back = ridge(r, H * 0.8, H * 0.2, 1 - at, 11);
  const mid = ridge(r, H * 0.84, H * 0.27, at + 0.16, 13);
  const front = ridge(r, H * 0.9, H * (H === 1000 ? 0.4 : 0.5), at, 14);
  const summit = front.indexOf(front.reduce((a, b) => (b[1] < a[1] ? b : a)));

  // The shaded side folds down from the summit to the valley floor.
  let [x, y] = front[summit];
  const fold = [[x, y]];
  while (y < H) {
    x += Math.round((r() - 0.42) * 74);
    y += Math.round(34 + r() * 62);
    fold.push([x, y]);
  }
  const land = (points) => `${line(points)}L1000 ${H}L0 ${H}Z`;
  const shade = `${line(front.slice(summit))}L1000 ${H}${fold.reverse().map((p) => 'L' + p.join(' ')).join('')}Z`;
  const rock = (light) => `hsl(${hue + 8},48%,${light}%)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${H}" width="1000" height="${H}"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset=".1" stop-color="hsl(${hue},62%,15%)"/><stop offset=".88" stop-color="hsl(${hue - 6},58%,42%)"/></linearGradient></defs><rect width="1000" height="${H}" fill="url(#s)"/><circle cx="${Math.round((at + 0.075) * 1000)}" cy="${Math.round(H * (H === 1000 ? 0.55 : 0.47))}" r="${H === 400 ? 44 : 62}" fill="hsl(${hue},80%,90%)"/><path d="${land(back)}" fill="${rock(30)}"/><path d="${land(mid)}" fill="${rock(19)}"/><path d="${land(front)}" fill="${rock(12)}"/><path d="${shade}" fill="${rock(7)}"/><path d="${line(front)}" fill="none" stroke="hsl(${hue},72%,74%)" stroke-width="2" stroke-linejoin="round"/></svg>`;
}
