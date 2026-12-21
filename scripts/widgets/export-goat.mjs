// Writes the goat's three widget moods as SVG, then rasterizes them to
// assets/widgets/goat-<mood>.png (240×240, transparent) with rasterize.swift.
// The shapes are the static pose of components/opening/Goat.tsx.
// Run: node scripts/widgets/export-goat.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../../assets/widgets');

const FUR = '#FBF7F0';
const FUR_SHADE = '#EADFCF';
const HORN = '#6A564A';
const HORN_RIDGE = '#53423A';
const EAR_INNER = '#F1C3B5';
const EYE = '#2A211D';
const NOSE = '#4B3933';
const SCARF = '#C8552E';
const SCARF_SHADE = '#A8431F';
const SCARF_LIGHT = '#E07A50';

const leg = (deg) => `
  <g transform="translate(128 118) rotate(${deg} 6 59.5)">
    <path d="M-2 70 C0 52 14 32 26 20 L44 26 C34 40 24 56 20 72Z" fill="${FUR_SHADE}"/>
    <path d="M0 70 C2 53 15 34 27 23 L41 28 C32 41 23 56 18 71Z" fill="${FUR}"/>
    <path d="M25 20 C27 9 41 6 46 14 C48 19 45 24 41 25 L30 27 C26 26 24 23 25 20Z" fill="${HORN}"/>
  </g>`;

const eyesOpen = `
  <ellipse cx="86" cy="92" rx="6.5" ry="7.5" fill="${EYE}"/><circle cx="88.2" cy="89" r="2.1" fill="#fff"/>
  <ellipse cx="114" cy="92" rx="6.5" ry="7.5" fill="${EYE}"/><circle cx="116.2" cy="89" r="2.1" fill="#fff"/>`;
const eyesHappy = `
  <path d="M79 94 C82 86 90 86 93 94" stroke="${EYE}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
  <path d="M107 94 C110 86 118 86 121 94" stroke="${EYE}" stroke-width="3.4" stroke-linecap="round" fill="none"/>`;

const browsNeutral = `
  <path d="M80 80 C84 77 89 77 92 79" stroke="${HORN}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  <path d="M120 80 C116 77 111 77 108 79" stroke="${HORN}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
const browsUp = `
  <path d="M80 76 C84 72 89 72 92 74" stroke="${HORN}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  <path d="M120 76 C116 72 111 72 108 74" stroke="${HORN}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
const browsWorried = `
  <path d="M80 80 C84 79 89 76 92 73" stroke="${HORN}" stroke-width="2.2" stroke-linecap="round" fill="none"/>
  <path d="M120 80 C116 79 111 76 108 73" stroke="${HORN}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;

const mouthSmile = `<path d="M100 112 L100 117 M93 119 C96 122 104 122 107 119" stroke="${NOSE}" stroke-width="2" stroke-linecap="round" fill="none"/>`;
const mouthGrin = `<path d="M100 112 L100 116 M90 117 C94 126 106 126 110 117Z" stroke="${NOSE}" stroke-width="2" stroke-linejoin="round" fill="${NOSE}"/>`;
const mouthO = `<path d="M100 112 L100 116"  stroke="${NOSE}" stroke-width="2" stroke-linecap="round"/><ellipse cx="100" cy="121" rx="3.2" ry="3.8" fill="${NOSE}"/>`;

const earLeft = (droop) =>
  droop
    ? `<path d="M66 86 C52 92 44 102 42 108 C52 106 62 98 70 90Z" fill="${FUR}"/><path d="M64 89 C55 94 49 101 47 104 C54 102 61 97 67 92Z" fill="${EAR_INNER}"/>`
    : `<path d="M64 84 C46 80 36 72 34 66 C46 64 60 70 70 78Z" fill="${FUR}"/><path d="M61 80 C50 77 43 72 41 69 C49 69 58 72 65 77Z" fill="${EAR_INNER}"/>`;

function goat({ legDeg, eyes, brows, mouth, droop, tilt }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 200 200">
  ${legDeg == null ? '' : leg(legDeg)}
  <path d="M42 200 C42 168 60 148 100 146 C140 148 158 168 158 200Z" fill="${FUR}"/>
  <path d="M76 200 C78 176 88 162 100 158 C112 162 122 176 124 200Z" fill="${FUR_SHADE}" opacity="0.5"/>
  <path d="M70 128 C84 120 116 120 130 128 L132 140 C116 132 84 132 68 140Z" fill="${SCARF_SHADE}"/>
  <path d="M82 118 C82 132 80 142 76 154 L124 154 C120 142 118 132 118 118Z" fill="${FUR}"/>
  <g transform="rotate(${tilt} 100 120)">
    <path d="M78 62 C70 40 76 22 92 16 C84 30 84 44 90 58Z" fill="${HORN}"/>
    <path d="M122 62 C130 40 124 22 108 16 C116 30 116 44 110 58Z" fill="${HORN}"/>
    <path d="M80 50 L88 47 M78 40 L86 38 M81 30 L88 30" stroke="${HORN_RIDGE}" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M120 50 L112 47 M122 40 L114 38 M119 30 L112 30" stroke="${HORN_RIDGE}" stroke-width="1.6" stroke-linecap="round"/>
    ${earLeft(droop)}
    <path d="M136 84 C154 80 164 72 166 66 C154 64 140 70 130 78Z" fill="${FUR}"/>
    <path d="M139 80 C150 77 157 72 159 69 C151 69 142 72 135 77Z" fill="${EAR_INNER}"/>
    <path d="M100 56 C126 56 140 74 138 96 C136 116 124 132 100 134 C76 132 64 116 62 96 C60 74 74 56 100 56Z" fill="${FUR}"/>
    <path d="M100 56 C126 56 140 74 138 96 C137 104 134 111 130 117 C132 92 120 68 100 66 C80 68 68 92 70 117 C66 111 63 104 62 96 C60 74 74 56 100 56Z" fill="${FUR_SHADE}" opacity="0.35"/>
    <path d="M88 62 C92 52 100 50 106 54 C102 56 100 60 101 64 C97 60 93 60 88 62Z" fill="${FUR_SHADE}"/>
    <ellipse cx="100" cy="114" rx="21" ry="16" fill="#F3EADF"/>
    <path d="M93 108 C96 105 104 105 107 108 C105 112 95 112 93 108Z" fill="${NOSE}"/>
    ${mouth}
    <ellipse cx="76" cy="108" rx="7" ry="4.5" fill="#F2A99A" opacity="0.55"/>
    <ellipse cx="124" cy="108" rx="7" ry="4.5" fill="#F2A99A" opacity="0.55"/>
    ${brows}
    ${eyes}
    <path d="M95 132 C95 142 98 150 100 156 C102 150 105 142 105 132Z" fill="${FUR_SHADE}"/>
  </g>
  <path d="M66 134 C80 148 120 148 134 134 L136 150 C120 166 80 166 64 150Z" fill="${SCARF}"/>
  <path d="M66 134 C80 148 120 148 134 134 L134.6 139 C120 153 80 153 65.4 139Z" fill="${SCARF_SHADE}" opacity="0.7"/>
  <path d="M72 151 C86 160 114 160 128 151" stroke="${SCARF_LIGHT}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.8"/>
  <path d="M76 156 L62 192 L72 190 L76 196 L84 158Z" fill="${SCARF_SHADE}"/>
  <path d="M72 154 L52 184 L62 186 L64 193 L82 158Z" fill="${SCARF}"/>
  <ellipse cx="77" cy="153" rx="8" ry="7" fill="${SCARF_SHADE}"/>
  <ellipse cx="76" cy="151.5" rx="5" ry="4" fill="${SCARF}"/>
</svg>`;
}

const moods = {
  proud: { legDeg: 6, eyes: eyesHappy, brows: browsUp, mouth: mouthGrin, droop: false, tilt: 0 },
  ready: { legDeg: null, eyes: eyesOpen, brows: browsNeutral, mouth: mouthSmile, droop: false, tilt: 0 },
  nudge: { legDeg: null, eyes: eyesOpen, brows: browsWorried, mouth: mouthO, droop: true, tilt: -9 },
};

mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'goat-'));
for (const [name, mood] of Object.entries(moods)) {
  const svg = join(tmp, `${name}.svg`);
  writeFileSync(svg, goat(mood));
  execFileSync('swift', [join(here, 'rasterize.swift'), svg, join(out, `goat-${name}.png`), '240'], { stdio: 'inherit' });
}
console.log('wrote', Object.keys(moods).map((m) => `goat-${m}.png`).join(', '));
