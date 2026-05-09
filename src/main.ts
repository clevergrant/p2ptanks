import '@fontsource/ubuntu/400.css';
import '@fontsource/ubuntu/700.css';

import { createPipeline } from './pipeline.ts';
import { drawSky } from './sky.ts';
import {
  initTerrain,
  damageTerrain,
  extractFloatingPixels,
  paintPixel,
  drawTerrain,
  getTerrainCanvas,
} from './terrain.ts';
import {
  drawTank,
  drawTankGhost,
  groundedCenterY,
  getBarrelTip,
  updateTankTilt,
  canRollTo,
  isBuried,
  FUEL_MAX,
  MAX_CLIMB_PX,
  type Tank,
} from './tank.ts';
import {
  createProjectile,
  updateProjectile,
  drawProjectile,
  type Projectile,
  type Weapon,
} from './projectile.ts';
import {
  createExplosion,
  updateExplosion,
  currentExplosionRadius,
  drawExplosion,
  type Explosion,
} from './explosion.ts';
import {
  createDirtMound,
  updateDirtMound,
  type DirtMound,
} from './dirtMound.ts';
import {
  createDirtWall,
  updateDirtWall,
  type DirtWall,
} from './dirtWall.ts';
import {
  createRoller,
  updateRoller,
  drawRoller,
  type Roller,
} from './roller.ts';
import {
  createFallingDirt,
  updateFallingDirt,
  drawFallingDirt,
  type FallingDirt,
} from './fallingDirt.ts';
import { triggerShake, updateShake, shakeOffset } from './screenShake.ts';
import {
  createLabel,
  updateLabel,
  drawLabel,
  type Label,
} from './label.ts';
import { drawHud } from './hud.ts';
import { isHeld, consumeKey, clearJustPressed } from './input.ts';
import { need } from './util.ts';

const INNER_W = 1280;
const INNER_H = 720;

const AIM_DEG_PER_SEC = 120;
const POWER_PER_SEC = 50;
const MOVE_SPEED = 80;
const FUEL_PER_SEC = 30;
const JUMP_SPEED = 360;
const GRAVITY = 700;

const MAX_SHELL_SPEED = 800;
const SHELL_RADIUS = 28;
const BIG_SHELL_RADIUS = 48;
const BABY_NUKE_RADIUS = 75;
const BOMBLET_RADIUS = 16;
const FUNKY_BOMBLET_RADIUS = 18;
const DIRT_MOUND_RADIUS = SHELL_RADIUS * 3;
const DIRT_FALL_SPEED = 240;

const NUKE_SHAKE_AMP = 12;
const NUKE_SHAKE_DURATION = 0.6;

const FUNKY_COLORS = ['#ff5566', '#55ddff', '#66ff66', '#ffdd55', '#ff66ff'];

type Phase = 'aim' | 'action' | 'fall';

const { ctx, present } = createPipeline({ width: INNER_W, height: INNER_H });
const heightmap = initTerrain(INNER_W, INNER_H, 0.65);

const tank: Tank = {
  cx: INNER_W / 2,
  cy: groundedCenterY(INNER_W / 2, heightmap, INNER_H),
  vx: 0,
  vy: 0,
  grounded: true,
  tilt: 0,
  aimDeg: 60,
  power: 50,
  fuel: FUEL_MAX,
};
updateTankTilt(tank, heightmap, INNER_H);

let projectiles: Projectile[] = [];
let explosions: Explosion[] = [];
let dirtMounds: DirtMound[] = [];
let dirtWalls: DirtWall[] = [];
let rollers: Roller[] = [];
let labels: Label[] = [];
let fallingDirt: FallingDirt[] = [];
let phase: Phase = 'aim';
let prevT = 0;
let selectedWeapon: Weapon = 'shell';

const weaponSelect = need(
  document.querySelector<HTMLSelectElement>('#weapon-select'),
  '#weapon-select not found',
);
weaponSelect.value = selectedWeapon;
weaponSelect.addEventListener('change', () => {
  selectedWeapon = weaponSelect.value as Weapon;
  weaponSelect.blur();
});

function endTurn(): void {
  tank.fuel = FUEL_MAX;
  phase = 'aim';
}

function fire(): void {
  const tip = getBarrelTip(tank);
  const speed = (tank.power / 100) * MAX_SHELL_SPEED;
  const offsetsDeg = selectedWeapon === 'tracer' ? [-10, -5, 0, 5, 10] : [0];
  for (const deg of offsetsDeg) {
    const angle = tip.angle - (deg * Math.PI) / 180;
    const label =
      selectedWeapon === 'tracer'
        ? `${deg > 0 ? '+' : ''}${deg}°`
        : undefined;
    projectiles.push(
      createProjectile(
        tip.x,
        tip.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        selectedWeapon,
        label !== undefined ? { label } : undefined,
      ),
    );
  }
  phase = 'action';
  tank.vx = 0;
}

function spawnClusterBomblets(p: Projectile): void {
  for (let k = 0; k < 5; k++) {
    const t = (k - 2) / 2;
    projectiles.push(
      createProjectile(p.x, p.y, p.vx + t * 80, p.vy + 40, 'bomblet'),
    );
  }
}

function spawnFunkyBomblets(p: Projectile): void {
  for (let k = 0; k < 5; k++) {
    const angle = -Math.PI / 2 + (k - 2) * 0.35;
    const speed = 240;
    projectiles.push(
      createProjectile(
        p.x,
        p.y - 2,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        'funkyBomblet',
        {
          bouncesLeft: 3,
          fuseTime: 2.5,
          tint: FUNKY_COLORS[k] ?? '#ffffff',
        },
      ),
    );
  }
}

function handleHit(p: Projectile): void {
  switch (p.weapon) {
    case 'shell':
      explosions.push(createExplosion(p.x, p.y, SHELL_RADIUS));
      tank.grounded = false;
      break;
    case 'bigShell':
      explosions.push(createExplosion(p.x, p.y, BIG_SHELL_RADIUS));
      tank.grounded = false;
      break;
    case 'babyNuke':
      explosions.push(createExplosion(p.x, p.y, BABY_NUKE_RADIUS));
      triggerShake(NUKE_SHAKE_AMP, NUKE_SHAKE_DURATION);
      tank.grounded = false;
      break;
    case 'bomblet':
      explosions.push(createExplosion(p.x, p.y, BOMBLET_RADIUS));
      tank.grounded = false;
      break;
    case 'cluster':
      // Should normally split at apex. If it hits before apex, behave like a bomblet.
      explosions.push(createExplosion(p.x, p.y, BOMBLET_RADIUS));
      tank.grounded = false;
      break;
    case 'funky':
      spawnFunkyBomblets(p);
      break;
    case 'funkyBomblet':
      explosions.push(createExplosion(p.x, p.y, FUNKY_BOMBLET_RADIUS));
      tank.grounded = false;
      break;
    case 'roller':
      rollers.push(createRoller(p.x, p.y, Math.sign(p.vx) || 1));
      break;
    case 'tracer':
      if (p.label) labels.push(createLabel(p.x, p.y, p.label));
      break;
    case 'dirtMound':
      dirtMounds.push(createDirtMound(p.x, p.y, DIRT_MOUND_RADIUS));
      tank.grounded = false;
      break;
    case 'dirtWall':
      dirtWalls.push(createDirtWall(p.x, p.y));
      tank.grounded = false;
      break;
    case 'teleport': {
      const newCx = Math.max(0, Math.min(INNER_W - 1, p.x));
      tank.cx = newCx;
      tank.cy = groundedCenterY(newCx, heightmap, INNER_H);
      tank.vx = 0;
      tank.vy = 0;
      tank.grounded = true;
      updateTankTilt(tank, heightmap, INNER_H);
      break;
    }
  }
}

function tickInput(dt: number): void {
  const shiftHeld = isHeld('ShiftLeft') || isHeld('ShiftRight');
  if (shiftHeld) {
    if (consumeKey('ArrowLeft')) tank.aimDeg = (tank.aimDeg + 1) % 360;
    if (consumeKey('ArrowRight')) tank.aimDeg = (tank.aimDeg - 1 + 360) % 360;
  } else {
    if (isHeld('ArrowLeft')) tank.aimDeg = (tank.aimDeg + AIM_DEG_PER_SEC * dt) % 360;
    if (isHeld('ArrowRight')) tank.aimDeg = (tank.aimDeg - AIM_DEG_PER_SEC * dt + 360) % 360;
  }
  if (isHeld('ArrowUp')) tank.power = Math.min(100, tank.power + POWER_PER_SEC * dt);
  if (isHeld('ArrowDown')) tank.power = Math.max(0, tank.power - POWER_PER_SEC * dt);

  const buried = isBuried(tank, heightmap, INNER_H);

  if (tank.grounded && !buried) {
    let targetVx = 0;
    if (isHeld('KeyA')) targetVx = -MOVE_SPEED;
    else if (isHeld('KeyD')) targetVx = MOVE_SPEED;
    if (targetVx !== 0 && tank.fuel <= 0) targetVx = 0;
    if (targetVx !== 0) {
      const probe = Math.max(
        0,
        Math.min(INNER_W - 1, tank.cx + Math.sign(targetVx)),
      );
      if (!canRollTo(tank.cy, probe, heightmap, INNER_H)) targetVx = 0;
    }
    tank.vx = targetVx;
    if (tank.vx !== 0) {
      tank.fuel = Math.max(0, tank.fuel - FUEL_PER_SEC * dt);
    }
  }

  if (tank.grounded && !buried && consumeKey('KeyW')) {
    tank.vy = -JUMP_SPEED;
    tank.grounded = false;
    tank.tilt = 0;
    if (isHeld('KeyA')) tank.vx = -MOVE_SPEED;
    else if (isHeld('KeyD')) tank.vx = MOVE_SPEED;
  }

  if (consumeKey('Space')) fire();
}

function tickTankPhysics(dt: number): void {
  if (isBuried(tank, heightmap, INNER_H)) {
    tank.vx = 0;
    tank.vy = 0;
    tank.grounded = true;
    updateTankTilt(tank, heightmap, INNER_H);
    return;
  }

  if (tank.grounded) {
    tank.cx = Math.max(0, Math.min(INNER_W - 1, tank.cx + tank.vx * dt));
    const groundCy = groundedCenterY(tank.cx, heightmap, INNER_H);
    if (tank.cy < groundCy - 0.5) {
      tank.grounded = false;
    } else if (tank.cy <= groundCy + MAX_CLIMB_PX) {
      tank.cy = groundCy;
      tank.vy = 0;
    } else {
      tank.vy = 0;
    }
  }

  if (!tank.grounded) {
    tank.vy += GRAVITY * dt;

    const groundAtCx = groundedCenterY(tank.cx, heightmap, INNER_H);
    const newCy = tank.cy + tank.vy * dt;
    if (newCy >= groundAtCx && tank.cy <= groundAtCx) {
      tank.cy = groundAtCx;
      tank.vy = 0;
      tank.grounded = true;
    } else {
      tank.cy = newCy;
    }

    const newCx = Math.max(0, Math.min(INNER_W - 1, tank.cx + tank.vx * dt));
    const groundAtNewCx = groundedCenterY(newCx, heightmap, INNER_H);
    if (tank.cy <= groundAtNewCx) {
      tank.cx = newCx;
    }
  }

  updateTankTilt(tank, heightmap, INNER_H);
}

function update(dt: number): void {
  const slowDt = dt * 0.5;

  if (phase === 'aim') {
    tickInput(dt);
  } else {
    clearJustPressed();
  }

  if (phase === 'action') {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (!p) continue;
      const status = updateProjectile(p, dt, GRAVITY, heightmap, INNER_H);

      if (
        status === 'flying' &&
        p.weapon === 'cluster' &&
        p.prevVy < 0 &&
        p.vy >= 0
      ) {
        spawnClusterBomblets(p);
        projectiles.splice(i, 1);
        continue;
      }

      if (status === 'hit') {
        handleHit(p);
        projectiles.splice(i, 1);
      } else if (status === 'oob') {
        projectiles.splice(i, 1);
      }
    }

    for (let i = explosions.length - 1; i >= 0; i--) {
      const e = explosions[i];
      if (!e) continue;
      const done = updateExplosion(e, slowDt);
      damageTerrain(e.cx, e.cy, currentExplosionRadius(e));
      if (done) {
        explosions.splice(i, 1);
      }
    }

    for (let i = dirtMounds.length - 1; i >= 0; i--) {
      const m = dirtMounds[i];
      if (!m) continue;
      if (updateDirtMound(m, slowDt)) {
        dirtMounds.splice(i, 1);
      }
    }

    for (let i = dirtWalls.length - 1; i >= 0; i--) {
      const w = dirtWalls[i];
      if (!w) continue;
      if (updateDirtWall(w, slowDt)) {
        dirtWalls.splice(i, 1);
      }
    }

    for (let i = rollers.length - 1; i >= 0; i--) {
      const r = rollers[i];
      if (!r) continue;
      if (updateRoller(r, dt, GRAVITY, heightmap, INNER_W)) {
        explosions.push(createExplosion(r.x, r.y, SHELL_RADIUS));
        rollers.splice(i, 1);
        tank.grounded = false;
      }
    }

    if (
      projectiles.length === 0 &&
      explosions.length === 0 &&
      dirtMounds.length === 0 &&
      dirtWalls.length === 0 &&
      rollers.length === 0
    ) {
      const floaters = extractFloatingPixels();
      if (floaters.length > 0) {
        for (const f of floaters) {
          fallingDirt.push(createFallingDirt(f.x, f.y, f.r, f.g, f.b));
        }
        phase = 'fall';
      } else {
        endTurn();
      }
    }
  }

  if (phase === 'fall') {
    const survivors: FallingDirt[] = [];
    for (const d of fallingDirt) {
      const status = updateFallingDirt(d, slowDt, DIRT_FALL_SPEED, heightmap);
      if (status === 'falling') {
        survivors.push(d);
      } else if (status === 'land') {
        const top = heightmap[d.x];
        if (top !== undefined) paintPixel(d.x, top - 1, d.color);
      }
    }
    fallingDirt = survivors;
    if (fallingDirt.length === 0) {
      endTurn();
    }
  }

  for (let i = labels.length - 1; i >= 0; i--) {
    const l = labels[i];
    if (!l) continue;
    if (updateLabel(l, dt)) labels.splice(i, 1);
  }

  updateShake(dt);
  tickTankPhysics(dt);
}

function frame(t: number): void {
  const dt = prevT === 0 ? 0 : Math.min(0.05, (t - prevT) / 1000);
  prevT = t;

  update(dt);

  drawSky(ctx);

  const sh = shakeOffset();
  ctx.save();
  ctx.translate(sh.x, sh.y);

  drawTank(ctx, tank);
  drawTerrain(ctx);
  for (const d of fallingDirt) drawFallingDirt(ctx, d);
  drawTankGhost(ctx, tank, getTerrainCanvas());
  for (const p of projectiles) drawProjectile(ctx, p);
  for (const r of rollers) drawRoller(ctx, r);
  for (const e of explosions) drawExplosion(ctx, e);
  for (const l of labels) drawLabel(ctx, l);

  ctx.restore();

  drawHud(ctx, tank);

  present();
  requestAnimationFrame(frame);
}

await document.fonts.load('16px Ubuntu');
requestAnimationFrame(frame);
