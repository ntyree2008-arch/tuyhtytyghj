import { useEffect, useRef } from 'react';

// ── Types ──────────────────────────────────────────────────────────────────────

interface Firefly {
  x: number; y: number;
  baseX: number; baseY: number;
  opacity: number; opDir: number;
  size: number; phase: number;
  colorType: number;
}

type TreeType = 'oak' | 'birch' | 'spruce' | 'darkoak';

interface TreeDef {
  xf: number;
  type: TreeType;
  trunkH: number;
  bp: number;
  swayAmp: number;
  swayPhase: number;
  swaySpeed: number;
}

const TREES: TreeDef[] = [
  { xf: 0.03,  type: 'spruce',  trunkH: 14, bp: 10, swayAmp: 3.0, swayPhase: 0.0,  swaySpeed: 0.28 },
  { xf: 0.12,  type: 'birch',   trunkH: 11, bp: 11, swayAmp: 5.0, swayPhase: 1.1,  swaySpeed: 0.35 },
  { xf: 0.21,  type: 'oak',     trunkH: 6,  bp: 13, swayAmp: 4.0, swayPhase: 2.5,  swaySpeed: 0.30 },
  { xf: 0.32,  type: 'darkoak', trunkH: 5,  bp: 14, swayAmp: 2.5, swayPhase: 0.7,  swaySpeed: 0.22 },
  { xf: 0.44,  type: 'spruce',  trunkH: 17, bp: 10, swayAmp: 2.5, swayPhase: 1.9,  swaySpeed: 0.26 },
  { xf: 0.53,  type: 'oak',     trunkH: 7,  bp: 14, swayAmp: 4.2, swayPhase: 3.3,  swaySpeed: 0.32 },
  { xf: 0.62,  type: 'birch',   trunkH: 12, bp: 11, swayAmp: 5.5, swayPhase: 0.4,  swaySpeed: 0.38 },
  { xf: 0.71,  type: 'darkoak', trunkH: 5,  bp: 15, swayAmp: 2.2, swayPhase: 2.2,  swaySpeed: 0.20 },
  { xf: 0.81,  type: 'oak',     trunkH: 7,  bp: 13, swayAmp: 4.5, swayPhase: 1.5,  swaySpeed: 0.31 },
  { xf: 0.90,  type: 'spruce',  trunkH: 15, bp: 10, swayAmp: 2.8, swayPhase: 0.8,  swaySpeed: 0.27 },
  { xf: 0.97,  type: 'birch',   trunkH: 10, bp: 11, swayAmp: 6.0, swayPhase: 3.0,  swaySpeed: 0.40 },
];

// ── Seeded pseudo-random ───────────────────────────────────────────────────────

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
function hr(n: number, lo: number, hi: number): number {
  return lo + hash(n) * (hi - lo);
}

// ── Leaf shape grids: each row is [minDx, maxDx] from trunk centre ────────────

// Oak: 5-row round canopy
const OAK_ROWS: Array<[number, number]> = [
  [-1, 1],
  [-2, 2],
  [-2, 2],
  [-2, 2],
  [-1, 1],
];

// Birch: 6-row slim diamond
const BIRCH_ROWS: Array<[number, number]> = [
  [ 0,  0],
  [-1,  1],
  [-2,  2],
  [-2,  2],
  [-1,  1],
  [ 0,  0],
];

// Spruce tiers from tip (top) to base (bottom)
const SPRUCE_TIERS: Array<{ rows: number; w: number }> = [
  { rows: 2, w: 0 },
  { rows: 2, w: 1 },
  { rows: 2, w: 2 },
  { rows: 2, w: 3 },
  { rows: 1, w: 2 },
];

// Dark oak: wide squat canopy
const DARKOAK_ROWS: Array<[number, number]> = [
  [-2, 2],
  [-3, 3],
  [-3, 3],
  [-3, 3],
  [-2, 2],
  [-1, 1],
];

// ── Block helpers ─────────────────────────────────────────────────────────────

function blk(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  base: string, hi: string, lo: string
) {
  const bw = Math.max(2, Math.floor(w * 0.13));
  const bh = Math.max(2, Math.floor(h * 0.18));
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = hi;   ctx.fillRect(x, y, w, bh); ctx.fillRect(x, y, bw, h);
  ctx.fillStyle = lo;   ctx.fillRect(x, y + h - bh, w, bh); ctx.fillRect(x + w - bw, y, bw, h);
}

function leafBlk(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, size: number,
  base: string, hi: string, lo: string,
  seed: number
) {
  blk(ctx, Math.round(x), Math.round(y), size, size, base, hi, lo);
  // inner detail dots for texture
  if (hash(seed) > 0.45) {
    ctx.fillStyle = lo;
    ctx.fillRect(Math.round(x + size * 0.38), Math.round(y + size * 0.38),
      Math.max(1, Math.floor(size * 0.16)), Math.max(1, Math.floor(size * 0.16)));
  }
  if (hash(seed + 1) > 0.6) {
    ctx.fillStyle = hi;
    ctx.fillRect(Math.round(x + size * 0.62), Math.round(y + size * 0.22),
      Math.max(1, Math.floor(size * 0.11)), Math.max(1, Math.floor(size * 0.11)));
  }
}

// ── Trunk renderers ───────────────────────────────────────────────────────────

function oakTrunk(ctx: CanvasRenderingContext2D, cx: number, gY: number, h: number, bp: number, sway: number, seed: number) {
  for (let i = 0; i < h; i++) {
    const sw = sway * (i / h) * 0.3;
    const x = Math.round(cx - bp / 2 + sw);
    const y = gY - (i + 1) * bp;
    blk(ctx, x, y, bp, bp, '#7a4a1e', '#9b6030', '#4a2a0a');
    if (hash(seed + i * 5.3) > 0.5) {
      ctx.fillStyle = '#4a2a0a';
      ctx.fillRect(x + Math.floor(hr(seed + i * 7.1, bp * 0.25, bp * 0.7)), y + 2, 1, Math.floor(bp * 0.55));
    }
  }
}

function birchTrunk(ctx: CanvasRenderingContext2D, cx: number, gY: number, h: number, bp: number, sway: number, seed: number) {
  for (let i = 0; i < h; i++) {
    const sw = sway * (i / h) * 0.25;
    const x = Math.round(cx - bp / 2 + sw);
    const y = gY - (i + 1) * bp;
    const ring = i % 3 === 1;
    blk(ctx, x, y, bp, bp,
      ring ? '#bfb9a8' : '#e8e4d4',
      ring ? '#d4cebf' : '#f0ece0',
      ring ? '#7a7468' : '#a0998c');
    if (ring) {
      ctx.fillStyle = '#5a5448';
      ctx.fillRect(x + Math.floor(hr(seed + i * 3.7, bp * 0.15, bp * 0.7)), y + 1,
        Math.max(1, Math.floor(bp * 0.18)), Math.max(1, Math.floor(bp * 0.18)));
    }
  }
}

function spruceTrunk(ctx: CanvasRenderingContext2D, cx: number, gY: number, h: number, bp: number, sway: number, seed: number) {
  for (let i = 0; i < h; i++) {
    const sw = sway * (i / h) * 0.2;
    const x = Math.round(cx - bp / 2 + sw);
    const y = gY - (i + 1) * bp;
    blk(ctx, x, y, bp, bp, '#5c3610', '#7a4e22', '#321a06');
    if (hash(seed + i * 4.9) > 0.6) {
      ctx.fillStyle = '#321a06';
      ctx.fillRect(x + Math.floor(bp * 0.42), y + 2, 2, Math.floor(bp * 0.5));
    }
  }
}

function darkOakTrunk(ctx: CanvasRenderingContext2D, cx: number, gY: number, h: number, bp: number, sway: number, seed: number) {
  const tw = bp * 2;
  for (let i = 0; i < h; i++) {
    const sw = sway * (i / h) * 0.15;
    const x = Math.round(cx - tw / 2 + sw);
    const y = gY - (i + 1) * bp;
    blk(ctx, x, y, tw, bp, '#2e1c08', '#3e2810', '#180c04');
    if (hash(seed + i * 6.3) > 0.55) {
      ctx.fillStyle = '#180c04';
      ctx.fillRect(x + Math.floor(hr(seed + i * 6.3 + 1, 2, tw - 4)), y + Math.floor(bp * 0.2),
        Math.floor(hr(seed + i * 6.3 + 2, 2, 5)), Math.floor(bp * 0.35));
    }
  }
  // surface roots
  const tx = Math.round(cx - tw / 2);
  ctx.fillStyle = '#2e1c08';
  ctx.fillRect(tx - Math.floor(bp * 0.5), gY - Math.floor(bp * 0.28), Math.floor(bp * 0.5), Math.floor(bp * 0.28));
  ctx.fillRect(tx + tw, gY - Math.floor(bp * 0.22), Math.floor(bp * 0.5), Math.floor(bp * 0.22));
}

// ── Tree draw functions ───────────────────────────────────────────────────────

function drawOak(ctx: CanvasRenderingContext2D, cx: number, gY: number, trunkH: number, bp: number, sway: number, seed: number) {
  oakTrunk(ctx, cx, gY, trunkH, bp, sway, seed);
  const topY = gY - trunkH * bp;

  // two depth layers (back darker, front normal)
  for (let layer = 1; layer >= 0; layer--) {
    const baseY = topY - layer * bp;
    for (let row = 0; row < OAK_ROWS.length; row++) {
      const [lo, hi] = OAK_ROWS[row];
      const rowY = baseY - (OAK_ROWS.length - 1 - row) * bp;
      const hf = 1 - row * 0.1;
      const sw = sway * hf;
      for (let dx = lo; dx <= hi; dx++) {
        if (layer === 1 && Math.abs(dx) === hi && (row === 0 || row === OAK_ROWS.length - 1)) continue;
        const lx = cx + dx * bp - bp / 2 + sw;
        const lseed = seed + row * 31 + dx * 17 + layer * 5;
        const shade = (Math.abs(dx) + row) % 2;
        if (layer === 1) {
          leafBlk(ctx, lx, rowY, bp, '#1e5224', '#2a6830', '#102c14', lseed);
        } else {
          const bases = ['#2e8b35', '#369940', '#287030'];
          const his   = ['#3ea845', '#48b84e', '#38883c'];
          const los   = ['#1a5220', '#1e5e26', '#145018'];
          leafBlk(ctx, lx, rowY, bp, bases[shade % 3], his[shade % 3], los[shade % 3], lseed);
        }
      }
    }
  }
}

function drawBirch(ctx: CanvasRenderingContext2D, cx: number, gY: number, trunkH: number, bp: number, sway: number, seed: number) {
  birchTrunk(ctx, cx, gY, trunkH, bp, sway, seed);
  const topY = gY - trunkH * bp;

  for (let row = 0; row < BIRCH_ROWS.length; row++) {
    const [lo, hi] = BIRCH_ROWS[row];
    const rowY = topY - (BIRCH_ROWS.length - row) * bp;
    const sw = sway * (1 - row * 0.1);
    for (let dx = lo; dx <= hi; dx++) {
      const lx = cx + dx * bp - bp / 2 + sw;
      const lseed = seed + row * 29 + dx * 13;
      const shade = (Math.abs(dx) + row) % 2;
      leafBlk(ctx, lx, rowY, bp,
        shade === 0 ? '#4a8c35' : '#558f3c',
        shade === 0 ? '#5da842' : '#68b84c',
        shade === 0 ? '#2c5520' : '#325e24',
        lseed);
    }
  }
}

function drawSpruce(ctx: CanvasRenderingContext2D, cx: number, gY: number, trunkH: number, bp: number, sway: number, seed: number) {
  spruceTrunk(ctx, cx, gY, trunkH, bp, sway, seed);
  const topY = gY - trunkH * bp;

  const totalRows = SPRUCE_TIERS.reduce((s, t) => s + t.rows, 0);
  let curY = topY - totalRows * bp;

  for (let ti = 0; ti < SPRUCE_TIERS.length; ti++) {
    const { rows, w } = SPRUCE_TIERS[ti];
    const tp = ti / (SPRUCE_TIERS.length - 1);
    const sw = sway * (1.1 - tp * 0.7);

    for (let row = 0; row < rows; row++) {
      const rowY = curY + row * bp;
      for (let dx = -w; dx <= w; dx++) {
        if (Math.abs(dx) === w && w > 0 && hash(seed + ti * 7 + dx * 3) > 0.72) continue;
        const lx = cx + dx * bp - bp / 2 + sw;
        const lseed = seed + ti * 41 + row * 17 + dx * 11;
        const shade = (Math.abs(dx) + ti + row) % 3;
        const bases = ['#1e6622', '#176018', '#23701e'];
        const his   = ['#2a822c', '#1e7a20', '#2e8826'];
        const los   = ['#0c3810', '#0a3010', '#0e4012'];
        leafBlk(ctx, lx, rowY, bp, bases[shade], his[shade], los[shade], lseed);
      }
    }
    curY += rows * bp;
  }
}

function drawDarkOak(ctx: CanvasRenderingContext2D, cx: number, gY: number, trunkH: number, bp: number, sway: number, seed: number) {
  darkOakTrunk(ctx, cx, gY, trunkH, bp, sway, seed);
  const topY = gY - trunkH * bp;

  for (let row = 0; row < DARKOAK_ROWS.length; row++) {
    const [lo, hi] = DARKOAK_ROWS[row];
    const rowY = topY - (DARKOAK_ROWS.length - 1 - row) * bp;
    const sw = sway * (1 - row * 0.12);
    for (let dx = lo; dx <= hi; dx++) {
      if ((dx === lo || dx === hi) && (row === 0 || row === DARKOAK_ROWS.length - 1)) {
        if (hash(seed + row * 13 + dx * 7) > 0.42) continue;
      }
      const lx = cx + dx * bp - bp / 2 + sw;
      const lseed = seed + row * 37 + dx * 19;
      const shade = (Math.abs(dx) + row) % 3;
      const bases = ['#1c3d1c', '#1a3818', '#213f21'];
      const his   = ['#2a5a2a', '#264e22', '#2e5e2e'];
      const los   = ['#0c1e0c', '#0a1a08', '#0e2210'];
      leafBlk(ctx, lx, rowY, bp, bases[shade], his[shade], los[shade], lseed);
    }
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MinecraftBackground() {
  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const animRef      = useRef<number>(0);
  const firefliesRef = useRef<Firefly[]>([]);
  const timeRef      = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);

    const W = canvas.width;
    const H = canvas.height;

    // Fireflies: 4 color types
    // 0 = bright lime (small, intense)
    // 1 = mid green (balanced)
    // 2 = dark forest green (large diffuse glow)
    // 3 = pale mint (very wide soft halo)
    const treeBand = { top: H * 0.28, bot: H * 0.90 };
    firefliesRef.current = Array.from({ length: 36 }, (_, i) => ({
      x: 0, y: 0,
      baseX: hr(i * 13.1 + 7, W * 0.02, W * 0.98),
      baseY: hr(i * 17.7 + 3, treeBand.top, treeBand.bot),
      opacity: hr(i * 41.3, 0.18, 0.92),
      opDir: hr(i * 47.1, 0, 1) > 0.5 ? 1 : -1,
      size: hr(i * 53.9, 1.0, 2.8),
      phase: hr(i * 61.2, 0, Math.PI * 2),
      colorType: Math.floor(hr(i * 71.3, 0, 4)),
    }));

    // Stars
    const STARS = Array.from({ length: 110 }, (_, i) => ({
      x:      hr(i * 7.1 + 2,  0, 1),
      y:      hr(i * 11.3 + 5, 0, 0.55),
      size:   hr(i * 13.7, 0.6, 2.3),
      phase:  hr(i * 19.1, 0, Math.PI * 2),
      speed:  hr(i * 23.9, 0.4, 1.5),
      bright: hr(i * 29.3, 0.5, 1.0),
      flare:  hr(i * 37.1, 0, 1) > 0.80,
      fang:   hr(i * 43.7, 0, Math.PI),
    }));

    // Shooting star state
    let ssx = -999, ssy = -999, ssdx = 0, ssdy = 0;
    let ssTimer = 0, ssActive = false;

    const BP = 18;

    // Static scene geometry (computed once, not per-frame)
    const grassBlades: Array<{ bx: number; bw: number; bh: number }> = [];
    for (let gx = 0; gx < W; gx += BP) {
      const n = Math.floor(hr(gx * 0.1, 1, 4));
      for (let b = 0; b < n; b++) {
        const s = gx * 0.1 + b * 7.3;
        grassBlades.push({ bx: gx + hr(s, 0, BP), bw: hr(s + 1, 1, 2.5), bh: hr(s + 2, 2, 5) });
      }
    }

    const gY0 = Math.floor(H * 0.80);

    const pebbles: Array<{ x: number; y: number; w: number; h: number; c: string }> = [];
    for (let i = 0; i < Math.floor(W / 35) + 4; i++) {
      const s = i * 31.1 + 11;
      const sz = hr(s + 2, 2, 6);
      pebbles.push({ x: hr(s, 0, W), y: gY0 + BP + hr(s + 1, 0, H - gY0 - BP - 4), w: sz, h: sz * 0.75, c: hash(s + 3) > 0.5 ? '#6b4428' : '#8b6344' });
    }

    const cracks: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (let i = 0; i < Math.floor(W / 65) + 6; i++) {
      const s = i * 53.1 + 17;
      cracks.push({ x: hr(s, 0, W), y: gY0 + BP + hr(s + 1, 0, H - gY0 - BP - 6), w: hr(s + 2, 1, 3), h: hr(s + 3, 6, 35) });
    }

    const grassCracks: Array<{ cx: number; cy: number; cw: number; ch: number }> = [];
    for (let gx = 0; gx < W; gx += BP) {
      const s = gx * 0.07 + 2.5;
      const n = Math.floor(hr(s, 0, 3));
      for (let c = 0; c < n; c++) {
        const cs = s + c * 11.3;
        grassCracks.push({ cx: gx + hr(cs, 0, BP), cy: hr(cs + 1, 0, BP), cw: hr(cs + 2, 1, 3), ch: hr(cs + 3, 1, BP * 0.4) });
      }
    }

    // Firefly color definitions
    const FF_COLORS = [
      { core: [170, 255, 80] as const,  g1: [80, 220, 40] as const,  g2: [20, 120, 10] as const, gs: 1.2 },
      { core: [70, 190, 55] as const,   g1: [25, 140, 18] as const,  g2: [8,  70, 5] as const,   gs: 1.0 },
      { core: [28, 130, 38] as const,   g1: [12, 80, 18] as const,   g2: [4,  35, 7] as const,   gs: 2.0 },
      { core: [155, 235, 135] as const, g1: [55, 170, 70] as const,  g2: [18, 75, 28] as const,  gs: 2.4 },
    ];

    const draw = () => {
      const W = canvas.width;
      const H = canvas.height;
      timeRef.current += 0.006;
      const t = timeRef.current;
      const gY = Math.floor(H * 0.80);

      // ── Sky ──────────────────────────────────────────────────────────────
      const sky = ctx.createLinearGradient(0, 0, 0, gY);
      sky.addColorStop(0,   '#010a02');
      sky.addColorStop(0.5, '#030f04');
      sky.addColorStop(1,   '#051508');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, gY);

      // ── Stars ─────────────────────────────────────────────────────────────
      ctx.save();
      for (const s of STARS) {
        const tw =
          Math.sin(t * s.speed        + s.phase) * 0.50 +
          Math.sin(t * s.speed * 2.3  + s.phase * 1.7) * 0.30 +
          Math.sin(t * s.speed * 0.6  + s.phase * 0.4) * 0.20;
        const alpha = Math.max(0, Math.min(1, s.bright * (0.32 + (tw + 1) * 0.5 * 0.68)));
        const sx = s.x * W, sy = s.y * H;
        const sz = s.size * (1 + Math.max(0, tw) * 0.5);

        if (s.bright > 0.72 && tw > 0.15) {
          const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sz * 6);
          rg.addColorStop(0, `rgba(190,255,190,${alpha * 0.35})`);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.globalAlpha = 1;
          ctx.fillRect(sx - sz * 6, sy - sz * 6, sz * 12, sz * 12);
        }

        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#d8f8d8';
        ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);

        if (s.flare && tw > 0.45) {
          const fl = sz * 4.5 * (tw - 0.45) / 0.55;
          ctx.globalAlpha = alpha * 0.45;
          ctx.strokeStyle = '#90cc90';
          ctx.lineWidth = 0.7;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(s.fang);
          ctx.beginPath();
          ctx.moveTo(-fl, 0); ctx.lineTo(fl, 0);
          ctx.moveTo(0, -fl * 0.65); ctx.lineTo(0, fl * 0.65);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // ── Shooting star ─────────────────────────────────────────────────────
      ssTimer += 0.006;
      if (!ssActive && ssTimer > hr(ssTimer * 0.07 + t * 0.01, 9, 22)) {
        ssActive = true; ssTimer = 0;
        ssx = hr(t, W * 0.1, W * 0.75);
        ssy = hr(t + 1, H * 0.02, H * 0.14);
        const ang = hr(t + 2, 0.32, 0.68);
        const spd = hr(t + 3, 7, 14);
        ssdx = Math.cos(ang) * spd;
        ssdy = Math.sin(ang) * spd;
      }
      if (ssActive) {
        const grad = ctx.createLinearGradient(ssx - ssdx * 8, ssy - ssdy * 8, ssx, ssy);
        grad.addColorStop(0, 'rgba(200,255,200,0)');
        grad.addColorStop(1, 'rgba(225,255,225,0.85)');
        ctx.strokeStyle = grad; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ssx - ssdx * 7, ssy - ssdy * 7);
        ctx.lineTo(ssx, ssy);
        ctx.stroke();
        ssx += ssdx; ssy += ssdy;
        if (ssx > W + 60 || ssy > H * 0.65) ssActive = false;
      }

      // ── Moon ─────────────────────────────────────────────────────────────
      const mx = W * 0.81, my = H * 0.12, mr = 40;

      // Faint atmosphere halo
      const mhaze = ctx.createRadialGradient(mx, my, mr, mx, my, mr * 3.2);
      mhaze.addColorStop(0, 'rgba(210,245,215,0.05)');
      mhaze.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mhaze;
      ctx.beginPath(); ctx.arc(mx, my, mr * 3.2, 0, Math.PI * 2); ctx.fill();

      // Disc
      ctx.fillStyle = '#eef5ee';
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();

      // Craters
      ctx.fillStyle = '#c8dece';
      const craters: Array<[number, number, number]> = [[-13, 7, 7.5], [11, -10, 5], [4, 15, 6], [-4, -15, 3.2], [18, 6, 4]];
      for (const [ox, oy, cr] of craters) {
        ctx.beginPath(); ctx.arc(mx + ox, my + oy, cr, 0, Math.PI * 2); ctx.fill();
      }

      // Highlight
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath(); ctx.arc(mx - 9, my - 11, mr * 0.46, 0, Math.PI * 2); ctx.fill();

      // Shadow
      ctx.fillStyle = 'rgba(0,25,8,0.10)';
      ctx.beginPath(); ctx.arc(mx + 7, my + 5, mr * 0.72, 0, Math.PI * 2); ctx.fill();

      // ── Ground ────────────────────────────────────────────────────────────
      for (let gx = 0; gx < W; gx += BP) {
        blk(ctx, gx, gY, BP, BP, '#2f8535', '#46a848', '#1c5c22');
      }
      ctx.fillStyle = '#1b5e20';
      ctx.globalAlpha = 0.32;
      for (const c of grassCracks) ctx.fillRect(c.cx, gY + c.cy, c.cw, c.ch);
      ctx.globalAlpha = 1;
      for (const b of grassBlades) {
        ctx.fillStyle = '#48b04a';
        ctx.fillRect(b.bx, gY - b.bh, b.bw, b.bh);
      }

      const dg = ctx.createLinearGradient(0, gY + BP, 0, H);
      dg.addColorStop(0, '#503010'); dg.addColorStop(0.35, '#3c1e08'); dg.addColorStop(1, '#180c04');
      ctx.fillStyle = dg;
      ctx.fillRect(0, gY + BP, W, H - gY - BP);

      ctx.fillStyle = '#180c04'; ctx.globalAlpha = 0.38;
      for (const c of cracks) ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.globalAlpha = 1;

      ctx.save(); ctx.globalAlpha = 0.42;
      for (const p of pebbles) {
        ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(p.x, p.y, p.w, 1);
      }
      ctx.restore();

      ctx.save(); ctx.globalAlpha = 0.05; ctx.strokeStyle = '#7a5020'; ctx.lineWidth = 0.5;
      for (let gx = 0; gx < W; gx += BP) { ctx.beginPath(); ctx.moveTo(gx, gY + BP); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = gY + BP; gy < H; gy += BP) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
      ctx.restore();

      // ── Trees ──────────────────────────────────────────────────────────────
      for (const def of TREES) {
        const cx = Math.floor(W * def.xf);
        const sway =
          Math.sin(t * def.swaySpeed + def.swayPhase) * def.swayAmp +
          Math.sin(t * def.swaySpeed * 2.1 + def.swayPhase + 0.5) * def.swayAmp * 0.2;
        const seed = def.xf * 1000 + def.type.length * 17;
        switch (def.type) {
          case 'oak':     drawOak(ctx, cx, gY, def.trunkH, def.bp, sway, seed);     break;
          case 'birch':   drawBirch(ctx, cx, gY, def.trunkH, def.bp, sway, seed);   break;
          case 'spruce':  drawSpruce(ctx, cx, gY, def.trunkH, def.bp, sway, seed);  break;
          case 'darkoak': drawDarkOak(ctx, cx, gY, def.trunkH, def.bp, sway, seed); break;
        }
      }

      // ── Fireflies ──────────────────────────────────────────────────────────
      const bTop = gY * 0.30, bBot = gY * 0.95;
      for (const ff of firefliesRef.current) {
        ff.x = ff.baseX + Math.sin(t * 0.38 + ff.phase) * 38 + Math.sin(t * 0.71 + ff.phase * 0.6) * 14;
        ff.y = ff.baseY + Math.sin(t * 0.29 + ff.phase * 1.3) * 18 + Math.cos(t * 0.55 + ff.phase) * 8;
        ff.x = Math.max(15, Math.min(W - 15, ff.x));
        ff.y = Math.max(bTop, Math.min(bBot, ff.y));

        ff.opacity += ff.opDir * 0.007;
        if (ff.opacity >= 0.92) { ff.opacity = 0.92; ff.opDir = -1; }
        if (ff.opacity <= 0.07) { ff.opacity = 0.07; ff.opDir =  1; }

        const pulse = (Math.sin(t * 1.1 + ff.phase) + 1) * 0.5;
        const col = FF_COLORS[ff.colorType % FF_COLORS.length];
        const radius = ff.size * 8 * col.gs * (1 + pulse * 0.5);

        const glow = ctx.createRadialGradient(ff.x, ff.y, 0, ff.x, ff.y, radius);
        glow.addColorStop(0,    `rgba(${col.core[0]},${col.core[1]},${col.core[2]},${ff.opacity * 0.95})`);
        glow.addColorStop(0.25, `rgba(${col.g1[0]},${col.g1[1]},${col.g1[2]},${ff.opacity * 0.42})`);
        glow.addColorStop(0.65, `rgba(${col.g2[0]},${col.g2[1]},${col.g2[2]},${ff.opacity * 0.14})`);
        glow.addColorStop(1,    'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(ff.x, ff.y, radius, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = `rgba(${col.core[0]},${col.core[1]},${col.core[2]},${ff.opacity})`;
        ctx.beginPath(); ctx.arc(ff.x, ff.y, ff.size, 0, Math.PI * 2); ctx.fill();

        ctx.fillStyle = `rgba(230,255,210,${ff.opacity * 0.65})`;
        ctx.beginPath(); ctx.arc(ff.x, ff.y, ff.size * 0.42, 0, Math.PI * 2); ctx.fill();
      }

      // ── Ground mist ───────────────────────────────────────────────────────
      const mist = ctx.createLinearGradient(0, gY - 42, 0, gY + BP);
      mist.addColorStop(0, 'rgba(8,30,8,0)');
      mist.addColorStop(1, `rgba(8,30,8,${0.06 + Math.sin(t * 0.22) * 0.02})`);
      ctx.fillStyle = mist;
      ctx.fillRect(0, gY - 42, W, 42 + BP);

      // ── Vignette ──────────────────────────────────────────────────────────
      const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.08, W / 2, H / 2, H * 0.88);
      vig.addColorStop(0,   'rgba(0,0,0,0)');
      vig.addColorStop(0.6, 'rgba(0,0,0,0.16)');
      vig.addColorStop(1,   'rgba(0,0,0,0.82)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', display: 'block', zIndex: 0 }}
    />
  );
}
