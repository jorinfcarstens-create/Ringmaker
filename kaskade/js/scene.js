// Kaskade – gemalte Welten. Jede Region ist eine Landschaft in drei bis fünf Ebenen:
// Himmel, Ferne, Mitte, Nähe, Boden. Der Boden ist die ruhige Spielfläche für die Karten.
// on = Schriftfarbe auf dem Himmel (ohne Angabe weiß).
// scene(id, { horizon, zoom }) füllt jede Fläche (Seitenverhältnis egal), Horizont in Bildschirmhöhe 0..1.

export const WORLDS = {
  nest: { on: '#134A40', sky: ['#7FD3E6', '#CDEFE0', '#FFF0B8'], ground: ['#58B97B', '#2F8E67', '#1D6A57'], deep: '#134A40', glow: '#FFE27A' },
  vulkan: { sky: ['#35194F', '#9B2F5B', '#FF8A4C'], ground: ['#6A2F55', '#451F45', '#2A1434'], deep: '#210E2A', glow: '#FF9A4A' },
  eiszeit: { sky: ['#2C5BA8', '#6FB4E4', '#D9F3FA'], ground: ['#7FBDE4', '#4585BE', '#2B5C97'], deep: '#1D4272', glow: '#C9F5FF' },
  urmeer: { on: '#0A2F52', sky: ['#7FE3E3', '#35B3CF', '#1C86B5'], ground: ['#1C7CA6', '#145D8C', '#0D3F6A'], deep: '#0A2F52', glow: '#A8F5EC' },
  klippen: { sky: ['#4C62C9', '#C98BC9', '#FFC79A'], ground: ['#7E6BBE', '#5A4C9C', '#3B3374'], deep: '#2A2458', glow: '#FFD9A0' },
  museum: { sky: ['#141C3D', '#22305E', '#3A4A80'], ground: ['#8A5642', '#63392F', '#3E2329'], deep: '#2A171F', glow: '#FFD27A' },
};
export const world = (id) => WORLDS[id] || WORLDS.nest;

const hill = (pts, f, o = 1) => `<path d="M-200 60L-200 ${pts[0][1]}${pts.map((p, i) => (i ? `S${p[0] - p[2]} ${p[1]} ${p[0]} ${p[1]}` : `L${p[0]} ${p[1]}`)).join('')}L600 ${pts.at(-1)[1]}L600 60Z" fill="${f}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const poly = (d, f, x = '') => `<path d="${d}" fill="${f}"${x}/>`;
const circ = (x, y, r, f, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const puff = (x, y, s, f, o = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${f}"${o < 1 ? ` opacity="${o}"` : ''}><ellipse cx="0" cy="0" rx="46" ry="12"/><circle cx="-16" cy="-9" r="14"/><circle cx="6" cy="-15" r="19"/><circle cx="25" cy="-6" r="12"/></g>`;

// Baumfarn: schlanker Stamm, überhängende Wedel
const treeFern = (x, y, s, f, t) => {
  let o = `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 0Q-1 -40 -5 -84L3 -84Q4 -40 6 0Z" fill="${t}"/>`;
  for (const [dx, dy, b] of [[-52, 6, 26], [-40, -20, 24], [-16, -36, 16], [16, -38, 16], [42, -20, 24], [52, 8, 26]])
    o += `<path d="M-1 -84Q${dx * 0.5} ${-84 + dy - b} ${dx} ${-84 + dy}Q${dx * 0.45} ${-84 + dy - b * 0.35} -1 -84Z" fill="${f}"/>`;
  return o + '</g>';
};
const fern = (x, y, s, f) => {
  let o = `<g transform="translate(${x} ${y}) scale(${s})" fill="${f}">`;
  for (const a of [-62, -38, -14, 12, 36, 60]) o += `<path d="M0 0Q-9 -28 0 -${58 - Math.abs(a) * 0.3}Q9 -28 0 0Z" transform="rotate(${a})"/>`;
  return o + '</g>';
};
const pine = (x, y, s, f, sn) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="-10" width="8" height="12" fill="#3B4F78"/><path d="M0 -92L22 -52H12L30 -26H16L36 -6H-36L-16 -26H-30L-12 -52H-22Z" fill="${f}"/><path d="M0 -92L22 -52H12Q4 -60 -3 -54T-22 -52Z" fill="${sn}"/><path d="M12 -52L30 -26H16Q4 -36 -8 -28T-30 -26L-12 -52Q0 -44 12 -52Z" fill="${sn}" opacity=".55"/></g>`;
const kelp = (x, y, s, f) => `<path d="M${x} ${y}q${-14 * s} ${-30 * s} ${2 * s} ${-58 * s}t${2 * s} ${-60 * s}t${3 * s} ${-44 * s}q${10 * s} ${22 * s} ${3 * s} ${48 * s}t${2 * s} ${56 * s}t${-2 * s} ${58 * s}Z" fill="${f}"/>`;
const stack = (x, y, w, h, rock, dark, grass) =>
  `<g transform="translate(${x} ${y})"><path d="M${-w / 2} 0L${-w * 0.42} ${-h * 0.6}L${-w * 0.5} ${-h}H${w * 0.5}L${w * 0.4} ${-h * 0.55}L${w * 0.52} 0Z" fill="${rock}"/><path d="M${w * 0.08} 0L${w * 0.14} ${-h}H${w * 0.5}L${w * 0.4} ${-h * 0.55}L${w * 0.52} 0Z" fill="${dark}"/><path d="M${-w * 0.56} ${-h + 5}Q${-w * 0.5} ${-h - 12} 0 ${-h - 12}T${w * 0.56} ${-h + 5}Q${w * 0.4} ${-h + 12} ${w * 0.25} ${-h + 4}T${-w * 0.1} ${-h + 7}T${-w * 0.56} ${-h + 5}Z" fill="${grass}"/></g>`;

// Kulisse: x 0..400, Horizont bei y = 0, Höhe nach oben
const VISTA = {
  nest: () =>
    circ(300, -150, 74, '#FFF6CF', 0.35) + circ(300, -150, 50, '#FFF1B0', 0.6) + circ(300, -150, 32, '#FFFBE6') +
    puff(80, -178, 0.8, '#fff', 0.75) + puff(208, -206, 0.5, '#fff', 0.6) +
    hill([[-60, -60, 0], [50, -104, 60], [170, -66, 50], [290, -110, 60], [420, -70, 60]], '#A6DDC0') +
    hill([[-40, -46, 0], [80, -58, 60], [210, -80, 60], [340, -50, 60], [440, -72, 50]], '#7ECB9B') +
    treeFern(30, -24, 1.02, '#3FA277', '#4B7B62') + treeFern(372, -20, 1.2, '#3FA277', '#4B7B62') + treeFern(330, -34, 0.7, '#5BB88A', '#5F9079') +
    hill([[-40, -16, 0], [90, -30, 60], [230, -14, 60], [350, -28, 50], [440, -12, 50]], '#5EBE82') +
    fern(6, 8, 0.8, '#2F8E67') + fern(396, 8, 0.95, '#2F8E67') + fern(352, 6, 0.5, '#46A877'),
  vulkan: () =>
    circ(206, -166, 90, '#FFB067', 0.28) +
    puff(236, -214, 1.05, '#7B2F5E', 0.8) + puff(186, -236, 0.8, '#5D2654', 0.8) +
    hill([[-40, -50, 0], [40, -84, 40], [130, -50, 40], [300, -88, 60], [420, -50, 50]], '#B54562', 0.75) +
    poly('M70 0Q140 -56 172 -166Q206 -154 240 -166Q272 -56 344 0Z', '#5A2550') +
    poly('M206 -160Q230 -160 240 -166Q272 -56 344 0H236Q214 -70 206 -160Z', '#431B42') +
    poly('M172 -166Q206 -154 240 -166Q236 -150 228 -148Q226 -120 234 -92Q222 -104 218 -128Q214 -138 208 -128Q204 -92 214 -52Q220 -24 212 0H190Q200 -34 194 -66Q188 -100 194 -134Q186 -144 180 -148Z', '#FF7A3D') +
    poly('M182 -160Q206 -151 230 -160Q224 -150 206 -148Q188 -150 182 -160Z', '#FFE08A') +
    circ(168, -192, 5, '#FFB04D') + circ(252, -186, 4, '#FF8A4C') + circ(150, -172, 3, '#FFD27A') + circ(270, -206, 3, '#FFD27A') +
    hill([[-40, -34, 0], [50, -48, 50], [150, -14, 50], [280, -14, 50], [370, -46, 50], [440, -30, 30]], '#7A3560') +
    poly('M-10 8L10 -62L30 -44L44 -78L70 8Z', '#54254D') + poly('M340 8L362 -56L378 -38L396 -72L420 8Z', '#54254D'),
  eiszeit: () =>
    `<g fill="none" stroke-linecap="round" opacity=".55"><path d="M-20 -196Q90 -246 190 -204T420 -224" stroke="#9FF5DF" stroke-width="22" opacity=".5"/><path d="M-20 -172Q110 -216 220 -180T420 -194" stroke="#C5B8FF" stroke-width="14" opacity=".55"/></g>` +
    poly('M-30 0L50 -122L92 -76L132 -118L214 0Z', '#A9D6F0') + poly('M50 -122L92 -76L132 -118L214 0H92L74 -60Z', '#8CC1E4') + poly('M50 -122L70 -100L58 -92L46 -98L34 -94Z', '#fff') + poly('M132 -118L152 -92L140 -86L128 -94L116 -100Z', '#fff') +
    poly('M170 0L282 -156L336 -84L372 -112L450 0Z', '#C6E8F8') + poly('M282 -156L336 -84L372 -112L450 0H316L300 -70Z', '#9CCDEB') + poly('M282 -156L310 -118L294 -106L278 -116L256 -108Z', '#fff') +
    hill([[-40, -28, 0], [80, -44, 60], [220, -22, 60], [340, -40, 60], [440, -26, 50]], '#DDF2FB') +
    pine(26, -10, 0.95, '#4B84B4', '#F4FCFF') + pine(64, -18, 0.62, '#6BA2CC', '#F4FCFF') + pine(376, -8, 1.05, '#4B84B4', '#F4FCFF') + pine(336, -20, 0.6, '#6BA2CC', '#F4FCFF') +
    hill([[-40, -8, 0], [90, -16, 60], [230, -4, 60], [350, -14, 50], [440, -6, 40]], '#B7DDF3') +
    [[30, -210], [118, -150], [170, -226], [238, -184], [330, -214], [384, -150], [214, -132]].map(([x, y], i) => circ(x, y, 1.6 + (i % 3) * 0.8, '#fff', 0.8)).join(''),
  urmeer: () =>
    `<g fill="#fff" opacity=".13"><path d="M84 -800H150L70 0H-10Z"/><path d="M186 -800H214L210 0H130Z"/><path d="M200 -800H262L400 0H300Z"/></g>` +
    hill([[-40, -46, 0], [70, -92, 50], [170, -44, 50], [300, -84, 60], [430, -50, 50]], '#2A9CC0', 0.8) +
    kelp(34, 6, 1.02, '#1F8F96') + kelp(58, 6, 0.72, '#27A79C') + kelp(12, 6, 0.8, '#187A8A') + kelp(368, 6, 1.08, '#1F8F96') + kelp(344, 6, 0.66, '#27A79C') + kelp(392, 6, 0.9, '#187A8A') +
    hill([[-40, -20, 0], [90, -34, 60], [220, -16, 60], [340, -32, 50], [440, -18, 40]], '#2288B0') +
    `<g fill="#FF8D7A"><path d="M84 -14q-4 -26 -18 -34q14 0 20 14q-2 -22 6 -32q8 12 4 32q8 -16 22 -14q-14 10 -18 34Z"/></g><g fill="#F7A8C4"><path d="M306 -12q-3 -20 -14 -27q11 0 16 11q-2 -17 5 -25q6 9 3 25q6 -13 17 -11q-11 8 -14 27Z"/></g>` +
    `<g fill="#fff" fill-opacity=".2" stroke="#fff" stroke-opacity=".65" stroke-width="1.6"><circle cx="150" cy="-120" r="7"/><circle cx="164" cy="-146" r="4"/><circle cx="142" cy="-164" r="3"/><circle cx="262" cy="-96" r="5"/><circle cx="272" cy="-190" r="8"/><circle cx="252" cy="-214" r="4"/></g>`,
  klippen: () =>
    circ(206, -78, 84, '#FFE2B0', 0.35) + circ(206, -78, 48, '#FFEFC9', 0.9) +
    puff(70, -196, 0.9, '#fff', 0.35) + puff(322, -218, 0.7, '#fff', 0.35) + puff(236, -160, 0.55, '#fff', 0.45) +
    stack(140, 10, 40, 92, '#B07AB8', '#9468AC', '#C9A0CF') + stack(286, 10, 34, 118, '#B07AB8', '#9468AC', '#C9A0CF') +
    puff(150, -14, 1.5, '#FFE3D0', 0.8) + puff(290, -10, 1.6, '#FFD9CB', 0.8) +
    stack(38, 14, 92, 128, '#A8607A', '#8A4D74', '#6FBF8B') + stack(370, 14, 84, 96, '#A8607A', '#8A4D74', '#6FBF8B') +
    puff(20, 4, 1.7, '#EBC4DA') + puff(110, 10, 1.3, '#F6D6DC') + puff(230, 8, 1.7, '#EBC4DA') + puff(350, 8, 1.7, '#F6D6DC'),
  museum: () => {
    const win = (x, w, h) => `<path d="M${x - w / 2} -30V${-h + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${-h + w / 2}V-30Z" fill="#5F78C4"/><path d="M${x - w / 2 + 6} -36V${-h + w / 2}A${w / 2 - 6} ${w / 2 - 6} 0 0 1 ${x + w / 2 - 6} ${-h + w / 2}V-36Z" fill="#8FA9EA"/><path d="M${x} ${-h + 4}V-32M${x - w / 2} ${-h * 0.62}H${x + w / 2}M${x - w / 2} ${-h * 0.36}H${x + w / 2}" stroke="#4A5FA6" stroke-width="4"/>`;
    const col = (x) => `<rect x="${x - 15}" y="-900" width="30" height="896" fill="#4D5A92"/><rect x="${x + 3}" y="-900" width="12" height="896" fill="#3D4A80"/><rect x="${x - 21}" y="-14" width="42" height="16" rx="3" fill="#5F6EAA"/>`;
    return win(76, 84, 210) + win(200, 96, 236) + win(324, 84, 210) + circ(222, -182, 17, '#FFF3C9') + 
      `<path d="M-200 -30H600V0H-200Z" fill="#2B3566"/><path d="M-200 -34H600V-28H-200Z" fill="#5F6EAA"/>` + col(138) + col(262) + col(8) + col(392);
  },
};
const FLOOR = {
  museum: (h) => `<g fill="#FFE2A6" opacity=".08"><path d="M40 ${h}H112L30 ${h + 900}H-220Z"/><path d="M156 ${h}H244L300 ${h + 900}H100Z"/><path d="M288 ${h}H360L620 ${h + 900}H370Z"/></g>`,
  urmeer: (h) => `<g fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="5" stroke-linecap="round"><path d="M30 ${h + 60}q20 -10 40 0t40 0"/><path d="M270 ${h + 100}q20 -10 40 0t40 0"/><path d="M70 ${h + 330}q20 -10 40 0t40 0"/><path d="M250 ${h + 430}q20 -10 40 0t40 0"/></g>`,
};

let uid = 0;
export function scene(id, { horizon = 0.2, zoom = 0.8, w = 400, h = 860 } = {}) {
  const W = world(id), n = 'sc' + ++uid, H = Math.round(h * horizon);
  return `<svg class="scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs>
<linearGradient id="${n}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${W.sky[0]}"/><stop offset=".6" stop-color="${W.sky[1]}"/><stop offset="1" stop-color="${W.sky[2]}"/></linearGradient>
<linearGradient id="${n}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${W.ground[0]}"/><stop offset=".35" stop-color="${W.ground[1]}"/><stop offset="1" stop-color="${W.ground[2]}"/></linearGradient></defs>
<rect x="-400" width="${w + 800}" height="${H + 40}" fill="url(#${n}s)"/>
<g transform="translate(${w / 2} ${H}) scale(${zoom}) translate(-200 0)">${(VISTA[id] || VISTA.nest)()}</g>
<path d="M-400 ${H}Q${w * 0.2} ${H - 12} ${w / 2} ${H - 4}T${w + 400} ${H}V${h + 400}H-400Z" fill="url(#${n}g)"/>${(FLOOR[id] || (() => ''))(H)}</svg>`;
}
