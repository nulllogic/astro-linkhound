// Generates the README header for light and dark color schemes.
//   node .imgs/src/banner.mjs
// Writes .imgs/header_light.png and .imgs/header_dark.png (2x, 2560×1280)
// PNGs need sharp; point SHARP at another install if the local one is built
// for a different platform (e.g. node_modules installed in Docker):
//   SHARP=/path/to/node_modules/sharp/dist/index.mjs node .imgs/src/banner.mjs
import {fileURLToPath} from "node:url";

const {default: sharp} = await import(process.env.SHARP ?? "sharp");

const OUT = fileURLToPath(new URL("..", import.meta.url));
const W = 1280;
const H = 640;
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "Menlo, 'SF Mono', Consolas, monospace";

const themes = {
  light: {
    bg1: "#FBFAFF", bg2: "#EEEBFA", glow: "#FFB38A", glowOpacity: 0.35,
    glow2: "#B9A6FF", dot: "#7B5CFF", dotOpacity: 0.16,
    text: "#17141F", muted: "#5E5873", card: "#FFFFFF", cardStroke: "#E2DDF2",
    pill: "#FFFFFF", photoSky1: "#FFD3B0", photoSky2: "#F6A6C8",
    hill1: "#7B5CFF", hill2: "#C25BD8", sun: "#FFF3E0", shadow: "#3B2A73", shadowOpacity: 0.12,
  },
  dark: {
    bg1: "#0E0C17", bg2: "#17122A", glow: "#FF6A2B", glowOpacity: 0.22,
    glow2: "#7B5CFF", dot: "#B9A6FF", dotOpacity: 0.14,
    text: "#F4F1FF", muted: "#A79FC2", card: "#1D1830", cardStroke: "#2F2849",
    pill: "#1D1830", photoSky1: "#3A2560", photoSky2: "#B2456E",
    hill1: "#7B5CFF", hill2: "#E2366F", sun: "#FFC48A", shadow: "#000000", shadowOpacity: 0.45,
  },
};

const features = [
  "Pages, assets and #anchors checked",
  "External links: retries, cache, polite limits",
  "Line and column for every broken link",
  "Catches letter-case and base path mistakes",
  "Fails CI builds with failOnBroken",
];

// Terminal window with linkhound's console output
function terminal(t, x, y, w, h) {
  const rows = [
    [`<tspan fill="${t.muted}">[astro-linkhound]</tspan> <tspan fill="${t.text}" font-weight="700">/blog/hello/</tspan>`],
    [`  <tspan fill="#E2366F">✗</tspan> <tspan fill="${t.muted}">12:7 </tspan> <tspan fill="${t.text}">/blgo/</tspan>`, `<tspan fill="#E2366F">not found (404)</tspan>`],
    [`  <tspan fill="#E2366F">✗</tspan> <tspan fill="${t.muted}">30:5 </tspan> <tspan fill="${t.text}">#instalation</tspan>`, `<tspan fill="#E2366F">no such id</tspan>`],
    [`  <tspan fill="#E2366F">✗</tspan> <tspan fill="${t.muted}">41:3 </tspan> <tspan fill="${t.text}">/About/</tspan>`, `<tspan fill="#E2366F">wrong letter case</tspan>`],
    [`  <tspan fill="#FF7A18">⚠</tspan> <tspan fill="${t.muted}">58:9 </tspan> <tspan fill="${t.text}">x.com/…</tspan>`, `<tspan fill="#FF7A18">403, check by hand</tspan>`],
    [""],
    [`<tspan fill="#E2366F">✗ 3 broken links</tspan><tspan fill="#FF7A18">, 1 warning</tspan><tspan fill="${t.muted}"> · 412 links · 0.8s</tspan>`],
  ];
  const lines = rows.map(([left, right], i) => {
    const ly = y + 92 + i * 40;
    return `<text x="${x + 24}" y="${ly}" font-family="${MONO}" font-size="16" xml:space="preserve">${left}</text>` +
      (right ? `<text x="${x + w - 24}" y="${ly}" text-anchor="end" font-family="${MONO}" font-size="16">${right}</text>` : "");
  }).join("\n  ");
  return `
  <g filter="url(#shadow)">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${t.card}" stroke="${t.cardStroke}"/>
  </g>
  <circle cx="${x + 26}" cy="${y + 26}" r="6" fill="#E2366F"/>
  <circle cx="${x + 46}" cy="${y + 26}" r="6" fill="#FF7A18"/>
  <circle cx="${x + 66}" cy="${y + 26}" r="6" fill="#7B5CFF"/>
  <text x="${x + w / 2}" y="${y + 31}" text-anchor="middle" font-family="${MONO}" font-size="14" fill="${t.muted}">astro build</text>
  <rect x="${x}" y="${y + 50}" width="${w}" height="1" fill="${t.cardStroke}"/>
  ${lines}`;
}

function banner(t) {
  const checks = features.map((f, i) => {
    const y = 318 + i * 44;
    return `
    <circle cx="86" cy="${y - 8}" r="12" fill="url(#brand)"/>
    <path d="M80 ${y - 8} l4.5 4.5 l8 -9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="112" y="${y}" font-family="${SANS}" font-size="23" fill="${t.text}">${f}</text>`;
  }).join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${t.bg1}"/><stop offset="1" stop-color="${t.bg2}"/>
    </linearGradient>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#FF7A18"/><stop offset="0.5" stop-color="#E2366F"/><stop offset="1" stop-color="#7B5CFF"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${t.glow}" stop-opacity="${t.glowOpacity}"/><stop offset="1" stop-color="${t.glow}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${t.glow2}" stop-opacity="${t.glowOpacity}"/><stop offset="1" stop-color="${t.glow2}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="2" fill="${t.dot}" fill-opacity="${t.dotOpacity}"/>
    </pattern>
    <linearGradient id="dotfade" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <mask id="dotmask"><rect width="${W}" height="${H}" fill="url(#dotfade)"/></mask>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="${t.shadow}" flood-opacity="${t.shadowOpacity}"/>
    </filter>
  </defs>

  <!-- background -->
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="1010" cy="300" r="380" fill="url(#glow)"/>
  <circle cx="120" cy="620" r="300" fill="url(#glow2)"/>
  <rect width="${W}" height="${H}" fill="url(#dots)" mask="url(#dotmask)"/>
  <rect width="${W}" height="6" fill="url(#brand)"/>
  <rect y="${H - 6}" width="${W}" height="6" fill="url(#brand)"/>

  <!-- logo mark: two chain links -->
  <rect x="72" y="72" width="76" height="76" rx="20" fill="url(#brand)"/>
  <g fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round">
    <rect x="86" y="101" width="28" height="18" rx="9" transform="rotate(-35 100 110)"/>
    <rect x="106" y="101" width="28" height="18" rx="9" transform="rotate(-35 120 110)"/>
  </g>

  <!-- title -->
  <text x="168" y="124" font-family="${SANS}" font-size="56" font-weight="300" fill="${t.text}" letter-spacing="-1">astro-<tspan font-weight="700" fill="url(#brand)">linkhound</tspan></text>
  <text x="74" y="212" font-family="${SANS}" font-size="30" font-weight="600" fill="${t.text}">No more broken links in your Astro site.</text>
  <text x="74" y="250" font-family="${SANS}" font-size="21" fill="${t.muted}">An Astro integration that checks every link after each build</text>

  ${checks}

  <!-- illustration: the console report -->
  ${terminal(t, 690, 104, 526, 376)}

  <!-- install pill -->
  <rect x="690" y="514" width="526" height="52" rx="26" fill="${t.pill}" stroke="${t.cardStroke}"/>
  <text x="718" y="547" font-family="${MONO}" font-size="19" fill="${t.muted}">$ <tspan fill="${t.text}">npm i -D @nulllogic/astro-linkhound</tspan></text>
</svg>
`;
}

for (const [name, t] of Object.entries(themes)) {
  const svg = banner(t);
  await sharp(Buffer.from(svg), {density: 144})
    .png({compressionLevel: 9, palette: true, quality: 95, effort: 10, dither: 0.6})
    .toFile(`${OUT}header_${name}.png`);
  console.log(`header_${name}.png`);
}
