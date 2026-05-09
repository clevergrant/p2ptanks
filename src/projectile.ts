const TRAIL_LEN = 10;

export type Weapon =
  | 'shell'
  | 'bigShell'
  | 'babyNuke'
  | 'cluster'
  | 'bomblet'
  | 'funky'
  | 'funkyBomblet'
  | 'roller'
  | 'tracer'
  | 'dirtMound'
  | 'dirtWall'
  | 'teleport';

export interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevVy: number;
  trail: { x: number; y: number }[];
  weapon: Weapon;
  bouncesLeft: number;
  fuseTime: number;
  tint: string | null;
  label: string | null;
}

export type ProjectileStatus = 'flying' | 'hit' | 'bounce' | 'oob';

export interface ProjectileOpts {
  bouncesLeft?: number;
  fuseTime?: number;
  tint?: string;
  label?: string;
}

export function createProjectile(
  x: number,
  y: number,
  vx: number,
  vy: number,
  weapon: Weapon,
  opts?: ProjectileOpts,
): Projectile {
  return {
    x,
    y,
    vx,
    vy,
    prevVy: vy,
    trail: [],
    weapon,
    bouncesLeft: opts?.bouncesLeft ?? 0,
    fuseTime: opts?.fuseTime ?? 0,
    tint: opts?.tint ?? null,
    label: opts?.label ?? null,
  };
}

export function updateProjectile(
  p: Projectile,
  dt: number,
  gravity: number,
  heightmap: Int32Array,
  h: number,
): ProjectileStatus {
  p.trail.push({ x: p.x, y: p.y });
  if (p.trail.length > TRAIL_LEN) p.trail.shift();

  p.prevVy = p.vy;
  p.vy += gravity * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  if (p.fuseTime > 0) {
    p.fuseTime -= dt;
    if (p.fuseTime <= 0) return 'hit';
  }

  if (p.x < 0 || p.x >= heightmap.length || p.y > h + 200) return 'oob';

  const groundY = heightmap[Math.round(p.x)];
  if (groundY === undefined) return 'oob';
  if (p.y >= groundY) {
    if (p.bouncesLeft > 0) {
      p.bouncesLeft -= 1;
      p.y = groundY - 1;
      p.vy = -Math.abs(p.vy) * 0.55;
      p.vx *= 0.85;
      return 'bounce';
    }
    return 'hit';
  }
  return 'flying';
}

function projectileColor(p: Projectile): [number, number, number] {
  if (p.tint) return hexToRgb(p.tint);
  switch (p.weapon) {
    case 'tracer':
      return [255, 245, 130];
    case 'dirtMound':
    case 'dirtWall':
    case 'roller':
      return [235, 210, 170];
    case 'teleport':
      return [200, 240, 255];
    default:
      return [255, 255, 255];
  }
}

function projectileTrailColor(p: Projectile): [number, number, number] {
  if (p.tint) return hexToRgb(p.tint);
  switch (p.weapon) {
    case 'babyNuke':
      return [255, 190, 120];
    case 'bigShell':
      return [255, 220, 180];
    case 'cluster':
      return [255, 230, 200];
    case 'teleport':
      return [255, 255, 255];
    default:
      return projectileColor(p);
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  return [
    parseInt(m.slice(0, 2), 16),
    parseInt(m.slice(2, 4), 16),
    parseInt(m.slice(4, 6), 16),
  ];
}

export function drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile): void {
  const [br, bg, bb] = projectileColor(p);
  const [tr, tg, tb] = projectileTrailColor(p);
  const len = p.trail.length;
  for (let i = 0; i < len; i++) {
    const t = p.trail[i];
    if (!t) continue;
    const age = (i + 1) / (len + 1);
    ctx.fillStyle = `rgba(${tr}, ${tg}, ${tb}, ${age * 0.55})`;
    const radius = 0.5 + age * 1.5;
    ctx.beginPath();
    ctx.arc(Math.round(t.x), Math.round(t.y), radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = `rgb(${br}, ${bg}, ${bb})`;
  ctx.beginPath();
  ctx.arc(Math.round(p.x), Math.round(p.y), 2.5, 0, Math.PI * 2);
  ctx.fill();
}
