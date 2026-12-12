import { resize, ctx, W, H, TOP, BOT, toGame, text, rect } from './gfx';
import { setScene, getScene, isTouch } from './app';
import { sfx } from './audio';
import { fx } from './fx';
import { HomeScene } from './menu';

resize();
window.addEventListener('resize', resize);

// ---------- keep the screen on during play ----------
let wakeLock: { release(): Promise<void>; addEventListener(t: string, f: () => void): void } | null = null;
async function keepAwake() {
  try {
    const nav = navigator as unknown as { wakeLock?: { request(t: string): Promise<typeof wakeLock> } };
    if (nav.wakeLock && !wakeLock) {
      wakeLock = await nav.wakeLock.request('screen');
      wakeLock?.addEventListener('release', () => (wakeLock = null));
    }
  } catch {
    /* not allowed */
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    keepAwake();
    sfx.resumeFromBackground();
  } else sfx.suspendForBackground();
});
window.addEventListener('pagehide', () => sfx.suspendForBackground());
window.addEventListener('blur', () => { if (document.visibilityState === 'hidden') sfx.suspendForBackground(); });

// ---------- input: precise timestamps ----------
function eventTime(e: Event) {
  const n = performance.now();
  const ts = e.timeStamp;
  return ts > 0 && Math.abs(n - ts) < 1000 ? ts : n;
}
const unlock = () => {
  sfx.unlock();
  keepAwake();
};
window.addEventListener(
  'pointerdown',
  (e) => {
    e.preventDefault();
    unlock();
    const p = toGame(e.clientX, e.clientY);
    getScene()?.tap(p.x, p.y, eventTime(e), false);
  },
  { passive: false },
);
// Mobile browsers only count touchend/pointerup/click as a gesture that may start audio
window.addEventListener('pointerup', unlock);
window.addEventListener('touchend', unlock);
window.addEventListener('click', unlock);
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    unlock();
    getScene()?.tap(-999, -999, eventTime(e), true);
  }
});
for (const ev of ['touchstart', 'touchmove', 'gesturestart', 'dblclick', 'contextmenu'])
  window.addEventListener(ev, (e) => e.preventDefault(), { passive: false });

// ---------- loop ----------
let last = performance.now();
function frame(now: number) {
  // Always schedule the next frame first so one bad frame can never freeze the game.
  requestAnimationFrame(frame);
  try {
    step(now);
  } catch (err) {
    console.error(err);
  }
}
function step(now: number) {
  const dt = Math.min(50, now - last);
  last = now;
  const s = getScene();
  fx.ensure();
  s?.update(dt, now);
  fx.update(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // padded strips above/below the playfield (safe areas)
  ctx.fillStyle = '#0b0221';
  ctx.fillRect(0, 0, W, TOP + 4);
  ctx.fillStyle = '#07010f';
  ctx.fillRect(0, TOP, W, H + BOT);
  const o = fx.offset();
  ctx.setTransform(1, 0, 0, 1, o.x, TOP + o.y);
  s?.draw(now);
  fx.draw();
  ctx.setTransform(1, 0, 0, 1, 0, TOP);
  fx.drawOverlay();
  s?.drawTop?.(now);
  if (isTouch() && window.innerWidth > window.innerHeight) {
    rect(0, 0, W, H, '#07010f');
    text('ROTATE', W / 2, H / 2 - 30, { color: 'chrome', scale: 3, align: 'center' });
    text('YOUR PHONE', W / 2, H / 2, { color: 'chrome', scale: 3, align: 'center' });
    text('PORTRAIT ONLY, CHAMP', W / 2, H / 2 + 34, { color: '#ffe600', align: 'center' });
  }
}

setScene(new HomeScene());
requestAnimationFrame(frame);
sfx.tryAutoplay(); // works only where the browser allows sound before a tap

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
}

// Debug handle for automated testing (harmless in production).
import * as app from './app';
import { CHALLENGES } from './challenges';
import { makeFighter, drawFighter } from './fighter';
import * as gfx from './gfx';
(window as unknown as Record<string, unknown>).__deadon = { app, CHALLENGES, makeFighter, drawFighter, fx, ctx, sfx, gfx };

// Upload any tournament scores that failed to send while offline.
import { flushPending } from './online';
setTimeout(() => flushPending().catch(() => {}), 3000);
