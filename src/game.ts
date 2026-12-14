import { W, H, ctx, rect, text, textBlock, panel, disc, dotCircle, textWidth, wrap } from './gfx';
import { Scene, settings, setScene, vibrate } from './app';
import { sfx } from './audio';
import { fx } from './fx';
import { drawArena, pedestal, PED_BLUE, PED_RED } from './arena';
import { Fighter, makeFighter, drawFighter, Pose } from './fighter';
import { ChallengeBag, ChallengeDef, ChallengeInst, nearestError } from './challenges';
import { AIProfile, Result, aiPlay, pickAI, score, tier, errLabel } from './ai';
import { mulberry32, randSeed, hashStr } from './rng';
import { Btn, tapButtons } from './ui';
import { HomeScene } from './menu';
import { pointsFor } from './tournament';

export interface MatchReport {
  won: boolean;
  roundPts: number[]; // points for each round the player won
  flawless: boolean;
  deadOns: number;
}
export interface MatchOpts {
  opp?: Fighter;
  bestOf?: number;
  /** marquee lines: small top line, big bottom line */
  banner?: [string, string];
  onEnd?: (r: MatchReport) => void;
}

type Phase = 'vs' | 'ready' | 'count' | 'play' | 'locked' | 'reveal' | 'celebrate';

interface Slot {
  f: Fighter;
  ai: AIProfile | null;
  tag: string;
  wins: number;
  total: number;
  ped: [string, string];
  color: string;
  grad: string;
}

const STEP = 650; // countdown step
const QUIPS = [
  'ABSOLUTELY DEAD ON!', 'PURE, UNFILTERED BEEF.', 'THE CROWD GOES MILD... NO, WILD!', 'PROTEIN SHAKES FOR EVERYONE!',
  'MILLISECONDS OF GLORY!', 'FLEX ON THEM. FLEX ON THEM ALL.', 'THAT WAS LEGALLY A MASSACRE.', 'SOMEBODY GET THIS ATHLETE A SPRAY TAN.',
];
const GORE_QUIPS = ['CLEANUP ON AISLE EVERYWHERE.', "THEY'LL BE FINDING PIECES FOR WEEKS.", 'SOMEBODY CALL A MOP.', 'THE FRONT ROW ASKED FOR A REFUND.'];

export class GameScene implements Scene {
  phase: Phase = 'vs';
  t0 = 0;
  slots: Slot[];
  bag = new ChallengeBag();
  def!: ChallengeDef;
  inst!: ChallengeInst;
  round = 0;
  turn = 0;
  results: (Result | null)[] = [null, null];
  tapT = 0;
  playStart = 0;
  lastBeep = -1;
  roundWinner = -1;
  matchWinner = -1;
  flags = new Set<string>();
  firstTo: number;
  quip = '';
  lastFw = 0;
  btns: Btn[] = [];

  bestOf: number;
  roundPts: number[] = [];
  lastPts = 0;
  deadOns = 0;

  constructor(public mode: 'solo' | 'duo', ai?: AIProfile, public opts: MatchOpts = {}) {
    const p1 = makeFighter(settings.p1Seed);
    let p2: Fighter;
    let opp: AIProfile | null = null;
    if (mode === 'solo') {
      opp = ai ?? pickAI(settings.ai);
      p2 = opts.opp ?? makeFighter(hashStr(opp.nick), { nick: opp.nick, name: opp.name, look: opp.look });
    } else p2 = makeFighter(settings.p2Seed);
    this.bestOf = opts.bestOf ?? settings.bestOf;
    this.slots = [
      { f: p1, ai: null, tag: mode === 'solo' ? 'YOU' : 'P1', wins: 0, total: 0, ped: PED_BLUE, color: '#00d5ff', grad: 'ice' },
      { f: p2, ai: opp, tag: mode === 'solo' ? 'CPU' : 'P2', wins: 0, total: 0, ped: PED_RED, color: '#ff2e88', grad: 'neon' },
    ];
    this.firstTo = Math.ceil(this.bestOf / 2);
    this.btns = [
      new Btn(14, 0, 90, 22, 'REMATCH', () => setScene(new GameScene(this.mode, this.slots[1].ai ?? undefined)), '#6dff3a'),
      new Btn(W - 104, 0, 90, 22, 'MENU', () => setScene(new HomeScene()), '#00d5ff'),
    ];
    this.btns.forEach((b) => (b.visible = false));
  }

  enter(now: number) {
    sfx.stopMusic();
    fx.clear();
    this.set('vs', now);
    sfx.crowd(2.5, 0.2);
    sfx.announce(`${this.slots[0].f.nick}. Versus. ${this.slots[1].f.nick}!`);
  }

  private set(p: Phase, now: number) {
    this.phase = p;
    this.t0 = now;
    this.flags.clear();
    if (p === 'count') this.lastBeep = -1;
  }
  private once(k: string) {
    if (this.flags.has(k)) return false;
    this.flags.add(k);
    return true;
  }

  private startRound(now: number) {
    this.round++;
    this.def = this.bag.next();
    this.inst = this.def.create(mulberry32(randSeed()));
    this.turn = 0;
    this.results = [null, null];
    this.set('ready', now);
  }

  private cur() {
    return this.slots[this.turn];
  }
  private pedX(i: number) {
    return Math.round(i === 0 ? W * 0.27 : W * 0.73);
  }
  private pedTop() {
    return H - 66;
  }

  // ---------------- update ----------------
  update(_dt: number, now: number) {
    const e = now - this.t0;
    switch (this.phase) {
      case 'count': {
        const n = Math.floor(e / STEP);
        if (n !== this.lastBeep && n < 3) {
          this.lastBeep = n;
          sfx.beep();
        }
        if (e >= STEP * 3) {
          this.playStart = this.t0 + STEP * 3;
          this.set('play', now);
          sfx.go();
        }
        break;
      }
      case 'play':
        if (now - this.playStart > this.inst.duration) this.record({ kind: 'miss', err: 0 }, now);
        break;
      case 'locked':
        if (e >= 1250) this.afterTurn(now);
        break;
      case 'reveal':
        this.revealUpdate(e);
        break;
      case 'celebrate':
        this.celebrateUpdate(e, now);
        break;
    }
  }

  private record(r: Result, now: number) {
    this.results[this.turn] = r;
    if (r.kind === 'foul') {
      sfx.buzzer();
      fx.hit(5, 0.6, '#ff0000');
      vibrate([60, 40, 60]);
    } else if (r.kind === 'miss') {
      sfx.buzzer();
    } else sfx.locked();
    this.set('locked', now);
  }

  private afterTurn(now: number) {
    if (this.mode === 'duo' && this.turn === 0) {
      this.turn = 1;
      this.set('ready', now);
      return;
    }
    if (this.mode === 'solo') this.results[1] = aiPlay(this.slots[1].ai!);
    this.resolve();
    this.set('reveal', now);
  }

  private resolve() {
    const s0 = score(this.results[0]!);
    const s1 = score(this.results[1]!);
    this.roundWinner = s0 < s1 ? 0 : s1 < s0 ? 1 : -1;
    this.slots[0].total += s0;
    this.slots[1].total += s1;
    if (this.roundWinner >= 0) this.slots[this.roundWinner].wins++;
    if (this.isDeadOn(0)) this.deadOns++;
    this.lastPts = 0;
    if (this.roundWinner === 0 && this.results[0]!.kind === 'hit') {
      this.lastPts = pointsFor(s0);
      this.roundPts.push(this.lastPts);
    }
    const [a, b] = this.slots;
    if (a.wins >= this.firstTo) this.matchWinner = 0;
    else if (b.wins >= this.firstTo) this.matchWinner = 1;
    else if (this.round >= this.bestOf * 2) {
      this.matchWinner = a.wins !== b.wins ? (a.wins > b.wins ? 0 : 1) : a.total <= b.total ? 0 : 1;
    }
  }

  private isDeadOn(i: number) {
    const r = this.results[i];
    return !!r && r.kind === 'hit' && Math.round(Math.abs(r.err)) === 0;
  }

  /** 0ms. Basically impossible, so the whole arena loses its mind. */
  private deadOnParty(i: number) {
    const x = i === 0 ? W * 0.27 : W * 0.73;
    for (let k = 0; k < 6; k++) fx.confetti(20 + Math.random() * (W - 40), 40 + Math.random() * H * 0.5, 140, 0.55);
    fx.confetti(x, 70, 250, 0.7);
    fx.rain(160);
    for (let k = 0; k < 5; k++) fx.firework(20 + Math.random() * (W - 40), 30 + Math.random() * H * 0.4);
    fx.sparks(x, 70, 80, '#ffe600');
    fx.hit(7, 0.9, '#ffe680');
    fx.pop('DEAD ON!!', W / 2, H * 0.42, 'chrome', 3, 2600);
    sfx.sting();
    sfx.firework();
    sfx.crowd(4, 0.45);
    vibrate([80, 40, 80, 40, 200]);
    sfx.announce('Deeeeead on!!!', 0.6);
  }

  private revealUpdate(e: number) {
    if (e >= 250 && this.once('a')) sfx.reveal();
    if (e >= 1050 && this.once('b')) sfx.reveal();
    if (e >= 650 && this.isDeadOn(0) && this.once('do0')) this.deadOnParty(0);
    if (e >= 1450 && this.isDeadOn(1) && this.once('do1')) this.deadOnParty(1);
    if (e >= 1850 && this.once('v')) {
      const w = this.roundWinner;
      if (w >= 0) {
        const wx = this.pedX(w), top = this.pedTop();
        fx.confetti(wx, top - 50, 90, 0.32);
        fx.sparks(wx, top - 40, 30);
        fx.pop('+1', wx, top - 92, 'gold', 2);
        if (this.opts.onEnd && w === 0) fx.pop(`+${this.lastPts} PTS`, W / 2, 214, 'gold', 2, 1800);
        fx.hit(3);
        sfx.sting();
        sfx.crowd(2, 0.25);
        vibrate(40);
        if (!this.isDeadOn(0) && !this.isDeadOn(1)) sfx.announce(tier(this.results[w]!).word.replace(/!/g, ''));
        if (settings.overkill) {
          fx.gore(this.pedX(1 - w), top - 40, 40);
          sfx.splat();
        }
      } else {
        sfx.wahwah();
        sfx.announce('Draw!');
      }
    }
  }

  private celebrateUpdate(e: number, now: number) {
    const w = this.matchWinner, L = 1 - w;
    const lx = this.pedX(L), top = this.pedTop();
    if (e >= 700 && this.once('boom')) {
      sfx.boom();
      vibrate([120, 60, 220]);
      if (settings.overkill) {
        fx.hit(10, 1, '#ff0000');
        fx.gore(lx, top - 30, 900);
        fx.debris(lx, top - 30, 'bone', 7);
        fx.debris(lx, top - 30, 'eye', 2);
        fx.edgeSplatter(30);
        sfx.splat();
        fx.pop('FLEXECUTED!', W / 2, H * 0.4, 'fire', 2, 1600);
      } else {
        fx.hit(8, 1, '#ffffff');
        fx.fingers(lx, top - 30, 30);
        fx.confetti(lx, top - 30, 160, 0.45);
        fx.smoke(lx, top - 30, 28);
        fx.pop('POOF!', lx, top - 80, 'chrome', 2, 1400);
      }
    }
    if (settings.overkill) {
      if (e >= 1000 && this.once('w1')) fx.edgeSplatter(30);
      if (e >= 1500 && this.once('w2')) { fx.edgeSplatter(30); sfx.splat(); }
      if (e >= 2300 && this.once('w3')) fx.edgeSplatter(25);
    }
    if (e >= 1100 && this.once('big')) {
      fx.hit(4, 0.5, '#ffffff');
      fx.sparks(W * (w === 0 ? 0.36 : 0.64), top - 60, 50, '#ffe600');
      sfx.riff();
      sfx.announce(`${this.slots[w].f.nick} wins!`);
    }
    if (e >= 1000 && now - this.lastFw > (e < 6000 ? 380 : 1100)) {
      this.lastFw = now;
      fx.firework(20 + Math.random() * (W - 40), 30 + Math.random() * H * 0.3);
      if (Math.random() < 0.6) sfx.firework();
    }
    if (e > 900 && Math.random() < (e < 5000 ? 0.9 : 0.3)) fx.rain(2);
    if (e >= 2600) this.btns.forEach((b) => (b.visible = true));
    if (L >= 0 && e > 1500 && Math.random() < 0.03) fx.smoke(lx, top - 6, 1);
  }

  // ---------------- input ----------------
  tap(x: number, y: number, t: number, key: boolean) {
    const now = performance.now();
    const e = now - this.t0;
    switch (this.phase) {
      case 'vs':
        if (e > 500) this.startRound(now);
        break;
      case 'ready':
        if (e > 450) this.set('count', now);
        break;
      case 'count':
        this.tapT = 0;
        this.record({ kind: 'foul', err: 0 }, now);
        break;
      case 'play': {
        const tt = t - this.playStart;
        sfx.tap();
        vibrate(20);
        if (tt < 0) {
          this.record({ kind: 'foul', err: 0 }, now);
          break;
        }
        this.tapT = tt;
        const err = nearestError(this.inst, tt);
        this.record(Number.isFinite(err) ? { kind: 'hit', err } : { kind: 'miss', err: 0 }, now);
        break;
      }
      case 'reveal':
        if (e < 1850) {
          this.t0 = now - 1850;
          this.revealUpdate(1850);
        }
        else if (e > 2300) {
          if (this.matchWinner >= 0) {
            this.btns.forEach((b) => (b.visible = false));
            const pool = settings.overkill && Math.random() < 0.6 ? GORE_QUIPS : QUIPS;
            this.quip = pool[Math.floor(Math.random() * pool.length)];
            fx.clear();
            if (this.opts.onEnd) {
              const rep: MatchReport = { won: this.matchWinner === 0, roundPts: this.roundPts, flawless: this.slots[1].wins === 0, deadOns: this.deadOns };
              const done = this.opts.onEnd;
              this.btns = [new Btn(W / 2 - 60, 0, 120, 24, rep.won ? 'NEXT >' : 'CONTINUE', () => done(rep), rep.won ? '#6dff3a' : '#ffe600', 2)];
              this.btns[0].visible = false;
            }
            this.set('celebrate', now);
          } else this.startRound(now);
        }
        break;
      case 'celebrate':
        if (!key) tapButtons(this.btns, x, y, now);
        else if (e > 2600) this.btns[0].onTap();
        break;
    }
  }

  // ---------------- drawing ----------------
  private hud(now: number) {
    rect(0, 0, W, 20, '#0b0221');
    rect(0, 20, W, 1, '#ff2e88');
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i];
      const active = (this.phase === 'play' || this.phase === 'ready' || this.phase === 'count') && this.turn === i;
      const blink = active && Math.floor(now / 250) % 2 === 0;
      const label = s.f.nick.length > 11 ? s.f.nick : `${s.tag} ${s.f.nick}`;
      text(label, i === 0 ? 4 : W - 4, 3, { color: blink ? '#ffffff' : s.color, align: i === 0 ? 'left' : 'right' });
      for (let k = 0; k < this.firstTo; k++) {
        const x = i === 0 ? 7 + k * 8 : W - 7 - k * 8;
        disc(x, 14, 2.5, '#140a1c');
        disc(x, 14, 2, k < s.wins ? '#ffe600' : '#3b2a66');
      }
    }
    text(`RD ${this.round}`, W / 2, 11, { color: '#8a7fa6', align: 'center' });
  }

  /** Casino-style marquee with chasing bulbs: "TONIGHT'S / MAIN EVENT" (or the tournament stage). */
  private drawMarquee(now: number) {
    const [l1, l2] = this.opts.banner ?? ["TONIGHT'S", 'MAIN EVENT'];
    const x0 = 6, y0 = 6, w = W - 12, h = 58;
    rect(x0, y0, w, h, '#140a1c');
    rect(x0 + 2, y0 + 2, w - 4, h - 4, '#7a1a00');
    rect(x0 + 4, y0 + 4, w - 8, h - 8, '#1a0628');
    // bulbs around the frame, chasing
    const step = 6;
    const bulbs: [number, number][] = [];
    for (let x = x0 + 3; x <= x0 + w - 4; x += step) { bulbs.push([x, y0 + 1]); }
    for (let y = y0 + 1 + step; y <= y0 + h - 4; y += step) bulbs.push([x0 + w - 4, y]);
    for (let x = x0 + w - 4 - step; x >= x0 + 3; x -= step) bulbs.push([x, y0 + h - 4]);
    for (let y = y0 + h - 4 - step; y > y0 + 1; y -= step) bulbs.push([x0 + 3, y]);
    const phase = Math.floor(now / 110);
    bulbs.forEach(([bx, by], k) => {
      const on = (k + phase) % 3 !== 0;
      rect(bx - 1, by, 3, 3, on ? '#fff6c0' : '#6a4a10');
      if (on) rect(bx, by + 1, 1, 1, '#ffffff');
    });
    text(l1, W / 2, y0 + 10, { color: 'chrome', scale: 2, align: 'center', outline: '#140a1c' });
    const sc2 = textWidth(l2, 3) <= w - 14 ? 3 : 2;
    const glow = Math.floor(now / 450) % 2 ? '#4a0a22' : '#140a1c'; // subtle slow pulse
    text(l2, W / 2, y0 + 29 + (sc2 === 2 ? 3 : 0), { color: 'fire', scale: sc2, align: 'center', outline: glow, outlineW: 2 });
    if (Math.random() < 0.3) fx.sparks(x0 + 8 + Math.random() * (w - 16), y0 + 10 + Math.random() * (h - 20), 1, '#ffffff');
  }

  /** Looping demo of a perfect tap: move -> land on target -> freeze + tap ripple + "0MS!". */
  private drawDemo(x: number, y: number, now: number) {
    const hit = this.def.demoHit, hold = 900;
    const lt = (now - this.t0) % (hit + hold);
    const done = lt >= hit;
    const k = done ? (lt - hit) / hold : 0;
    rect(x, y, 44, 44, done && k < 0.15 ? '#ffffff' : '#0b0221');
    rect(x + 1, y + 1, 42, 42, '#0b0221');
    const cx = x + 22, cy = y + 22;
    this.def.icon(cx, cy, Math.min(lt, hit));
    if (done) {
      const r = 4 + k * 18;
      ctx.globalAlpha = 1 - k;
      dotCircle(cx, cy, r, '#ffffff', 0.15);
      ctx.globalAlpha = 1;
      text('0MS!', cx, y + 35, { color: 'gold', align: 'center', outline: '#140a1c' });
    }
  }

  private bob(now: number, i: number) {
    return Math.floor(now / 420 + i) % 2;
  }

  draw(now: number) {
    const e = now - this.t0;
    const blink = Math.floor(now / 300) % 2 === 0;
    switch (this.phase) {
      case 'vs': {
        drawArena(now, { spots: 0.14, dim: 0.35 });
        this.drawMarquee(now);
        const ftw = `FIRST TO ${this.firstTo} WINS`;
        rect(W / 2 - textWidth(ftw) / 2 - 6, 68, textWidth(ftw) + 12, 15, 'rgba(7,1,15,0.8)');
        text(ftw, W / 2, 72, { color: '#6dff3a', align: 'center', outline: '#140a1c' });
        const pt = H - 56;
        const headTop = pt - 122;
        const xs = [W * 0.25, W * 0.75];
        // lay out both info boxes first so they share the same top and height
        const info = this.slots.map((s, i) => {
          const tag = this.mode === 'duo' ? (i === 0 ? 'PLAYER ONE' : 'PLAYER TWO') : s.tag;
          const big = textWidth(s.f.nick, 2) <= 102;
          const nameLines = textWidth(s.f.name) <= 102 ? [s.f.name] : s.f.name.split(' ');
          const taunt = s.ai ? wrap(`"${s.ai.taunt}"`, 100) : [];
          const hgt = 11 + (big ? 17 : 10) + nameLines.length * 9 + (taunt.length ? 5 + taunt.length * 9 : 0);
          return { tag, big, nameLines, taunt, hgt };
        });
        const boxH = Math.max(info[0].hgt, info[1].hgt);
        const boxTop = Math.max(88, headTop - 8 - boxH);
        for (let i = 0; i < 2; i++) {
          const s = this.slots[i];
          const cx = xs[i];
          const { tag, big, nameLines, taunt } = info[i];
          let y = boxTop;
          rect(cx - 53, y - 4, 106, boxH + 6, 'rgba(7,1,15,0.72)');
          text(tag, cx, y, { color: s.color, align: 'center', outline: '#140a1c' });
          y += 11;
          text(s.f.nick, cx, y, { color: s.grad, scale: big ? 2 : 1, align: 'center', outline: '#140a1c' });
          y += big ? 17 : 10;
          for (const l of nameLines) { text(l, cx, y, { color: i === 0 ? '#8ad8ff' : '#ff8fcf', align: 'center', outline: '#140a1c' }); y += 9; }
          y += 5;
          for (const l of taunt) { text(l, cx, y, { color: '#ffffff', align: 'center', outline: '#140a1c' }); y += 9; }
          pedestal(cx, pt, 60, s.ped);
          drawFighter(s.f, this.bob(now, i) ? (i === 0 ? 'flex' : 'flex2') : 'idle', cx, pt, 2);
        }
        // VS between the fighters, in the gap between their legs
        const pulse = Math.floor(now / 240) % 2; // slower, softer than before
        const vy = pt - 38;
        text('VS', W / 2, vy, { color: 'fire', scale: 4, align: 'center', outline: pulse ? '#b8a8c8' : '#140a1c', outlineW: 2 });
        if (Math.random() < 0.3) fx.sparks(W / 2 + (Math.random() - 0.5) * 40, vy + 14, 2, Math.random() < 0.5 ? '#ffe600' : '#ff6a00');
        if (e > 500 && blink) text('TAP TO FIGHT!', W / 2, H - 22, { color: '#ffffff', scale: 2, align: 'center', outline: '#140a1c' });
        break;
      }
      case 'ready': {
        drawArena(now, { dim: 0.55 });
        this.hud(now);
        const s = this.cur();
        text(`ROUND ${this.round}`, W / 2, 28, { color: 'chrome', scale: 3, align: 'center', outline: '#140a1c' });
        if (this.mode === 'duo') {
          text(this.turn === 1 ? 'PASS THE DEVICE TO' : 'YOU ARE UP', W / 2, 56, { color: '#ffe600', align: 'center', outline: '#140a1c' });
          text(this.turn === 1 ? 'PLAYER 2' : 'PLAYER 1', W / 2, 66, { color: this.turn === 1 ? 'neon' : 'ice', scale: 2, align: 'center', outline: '#140a1c' });
        } else {
          text('YOUR TURN', W / 2, 60, { color: '#ffe600', scale: 2, align: 'center', outline: '#140a1c' });
        }
        // next event preview
        const py = 88;
        panel(8, py, W - 16, 86, '#140a24', '#9b5cff');
        text('NEXT EVENT', W / 2, py + 5, { color: '#8a7fa6', align: 'center' });
        text(this.def.name, W / 2, py + 16, { color: 'chrome', scale: 2, align: 'center', outline: '#140a1c' });
        this.drawDemo(16, py + 36, now);
        textBlock(this.def.tip, 68, py + 38, W - 84, { color: '#ffe600' }, 10);
        text(s.f.nick, W / 2, py + 94, { color: s.grad, scale: 2, align: 'center', outline: '#140a1c' });
        if (e > 450 && blink) text('TAP WHEN READY', W / 2, py + 114, { color: '#ffffff', align: 'center', outline: '#140a1c' });
        const pt = H - 58;
        const fs = H >= 440 ? 2 : 1;
        pedestal(W / 2, pt, fs === 2 ? 64 : 46, s.ped);
        drawFighter(s.f, this.bob(now, 0) ? 'flex' : 'flex2', W / 2, pt, fs);
        break;
      }
      case 'count': {
        drawArena(now, { dim: 0.75 });
        this.hud(now);
        const n = 3 - Math.floor(e / STEP);
        const k = (e % STEP) / STEP;
        const sc = k < 0.15 ? 12 : 10;
        text(String(Math.max(1, n)), W / 2, H / 2 - 40 - (sc - 10) * 3, { color: 'fire', scale: sc, align: 'center', outline: '#140a1c', outlineW: 2 });
        text(this.def.name, W / 2, 40, { color: '#8a7fa6', align: 'center' });
        text("DON'T TAP YET!", W / 2, H / 2 + 50, { color: '#ff3b1f', scale: 2, align: 'center', outline: '#140a1c' });
        break;
      }
      case 'play': {
        drawArena(now, { dim: 0.72, spots: 0.05 });
        this.hud(now);
        text(this.def.name, W / 2, 28, { color: '#8a7fa6', align: 'center' });
        this.inst.draw(now - this.playStart);
        if (e < 380) text('GO!', W / 2, 42, { color: 'fire', scale: 5, align: 'center', outline: '#140a1c', outlineW: 2 });
        if (blink) text('TAP ANYWHERE!', W / 2, H - 22, { color: '#ffffff', align: 'center' });
        break;
      }
      case 'locked': {
        drawArena(now, { dim: 0.72, spots: 0 });
        this.hud(now);
        const r = this.results[this.turn]!;
        if (r.kind === 'foul') {
          text('FALSE', W / 2, H / 2 - 50, { color: 'fire', scale: 5, align: 'center', outline: '#140a1c', outlineW: 2 });
          text('START!', W / 2, H / 2 - 10, { color: 'fire', scale: 5, align: 'center', outline: '#140a1c', outlineW: 2 });
          text('YOU JUMPED THE GUN, MEATHEAD', W / 2, H / 2 + 36, { color: '#ffffff', align: 'center' });
        } else if (r.kind === 'miss') {
          text('TOO SLOW!', W / 2, H / 2 - 20, { color: 'fire', scale: 4, align: 'center', outline: '#140a1c', outlineW: 2 });
          text('DID YOU FALL ASLEEP?', W / 2, H / 2 + 20, { color: '#ffffff', align: 'center' });
        } else {
          if (this.mode === 'solo') this.inst.draw(this.tapT, true);
          const y = this.mode === 'solo' ? 32 : H / 2 - 20;
          text('LOCKED IN!', W / 2, y, { color: 'chrome', scale: 3, align: 'center', outline: '#140a1c', outlineW: 2 });
          if (this.mode === 'duo') text('SCORE HIDDEN UNTIL BOTH PLAY', W / 2, y + 32, { color: '#8a7fa6', align: 'center' });
        }
        break;
      }
      case 'reveal':
        this.drawReveal(now, e);
        break;
      case 'celebrate':
        this.drawCelebrate(now, e);
        break;
    }
  }

  private drawReveal(now: number, e: number) {
    drawArena(now, { spots: 0.1, dim: 0.5 });
    rect(0, 0, W, 32, '#0b0221');
    rect(0, 32, W, 1, '#ff2e88');
    text(`ROUND ${this.round}`, W / 2, 4, { color: 'chrome', scale: 2, align: 'center', outline: '#140a1c' });
    text(this.def.name, W / 2, 22, { color: '#8a7fa6', align: 'center' });
    const shown = [e >= 250, e >= 1050];
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i];
      const r = this.results[i]!;
      const x = i === 0 ? 4 : W / 2 + 2;
      const w = W / 2 - 6;
      const y = 38;
      const win = e >= 1850 && this.roundWinner === i;
      panel(x, y, w, 70, win ? '#2a1040' : '#140a24', win && Math.floor(now / 150) % 2 ? '#ffe600' : s.color);
      text(s.f.nick.length > 15 ? s.tag : s.f.nick, x + w / 2, y + 5, { color: s.color, align: 'center' });
      if (!shown[i]) {
        text('???', x + w / 2, y + 20, { color: '#3b2a66', scale: 3, align: 'center' });
        continue;
      }
      const rolling = e < (i === 0 ? 650 : 1450) && r.kind === 'hit';
      const lab = errLabel(r);
      const num = rolling ? String(Math.floor(Math.random() * 999)) : lab.num;
      text(num, x + w / 2, y + 18, { color: rolling ? '#8a7fa6' : '#ffffff', scale: num.length > 4 ? 2 : 3, align: 'center', outline: '#140a1c' });
      if (!rolling) {
        text(lab.sub, x + w / 2, y + 43, { color: '#c9b8ff', align: 'center' });
        const tr = tier(r);
        text(tr.word, x + w / 2, y + 55, { color: tr.color, align: 'center', outline: '#140a1c' });
      }
    }
    // error bar
    const by = 116, bx0 = 14, bx1 = W - 14, range = 200;
    rect(bx0 - 1, by - 1, bx1 - bx0 + 2, 9, '#140a1c');
    rect(bx0, by, bx1 - bx0, 7, '#3b2a66');
    rect(W / 2 - 1, by - 3, 2, 13, '#ff2e88');
    for (const ms of [-150, -100, -50, 50, 100, 150]) rect(W / 2 + ((bx1 - bx0) / 2) * (ms / range), by + 2, 1, 3, '#6b5a99');
    text('EARLY', bx0, by + 11, { color: '#6b5a99' });
    text('LATE', bx1, by + 11, { color: '#6b5a99', align: 'right' });
    text('0', W / 2, by + 11, { color: '#ff2e88', align: 'center' });
    for (let i = 0; i < 2; i++) {
      if (!(i === 0 ? e >= 650 : e >= 1450)) continue;
      const r = this.results[i]!;
      const v = r.kind === 'hit' ? Math.max(-range, Math.min(range, r.err)) : r.kind === 'foul' ? -range : range;
      const mx = Math.round(W / 2 + ((bx1 - bx0) / 2) * (v / range));
      const s = this.slots[i];
      if (i === 0) {
        rect(mx - 2, by - 6, 5, 2, s.color); rect(mx - 1, by - 4, 3, 2, s.color); rect(mx, by - 2, 1, 2, s.color);
      } else {
        rect(mx - 2, by + 11, 5, 2, s.color); rect(mx - 1, by + 9, 3, 2, s.color); rect(mx, by + 7, 1, 2, s.color);
      }
      rect(mx, by, 1, 7, '#ffffff');
    }
    // verdict
    if (e >= 1850) {
      const w = this.roundWinner;
      if (w >= 0) {
        const s = this.slots[w];
        text(s.f.nick, W / 2, 140, { color: s.grad, scale: 2, align: 'center', outline: '#140a1c' });
        text('TAKES THE ROUND!', W / 2, 158, { color: 'fire', align: 'center', outline: '#140a1c' });
      } else {
        text('DRAW!', W / 2, 140, { color: 'fire', scale: 3, align: 'center', outline: '#140a1c' });
        text('NOBODY SCORES', W / 2, 164, { color: '#ffffff', align: 'center' });
      }
      const [a, b] = this.slots;
      text(`${a.wins} - ${b.wins}`, W / 2, 176, { color: 'gold', scale: 2, align: 'center', outline: '#140a1c' });
    }
    const top = this.pedTop();
    const fs = H >= 430 ? 2 : 1;
    for (let i = 0; i < 2; i++) {
      const s = this.slots[i];
      pedestal(this.pedX(i), top, fs === 2 ? 60 : 46, s.ped);
      let pose: Pose = 'idle';
      if (e >= 1850 && this.roundWinner >= 0) pose = this.roundWinner === i ? (this.bob(now, i) ? 'flex' : 'flex2') : 'hurt';
      const jit = pose === 'hurt' && e < 2300 ? (Math.floor(now / 40) % 2 ? 1 : -1) : 0;
      drawFighter(s.f, pose, this.pedX(i) + jit, top, fs);
      text(s.f.nick, this.pedX(i), top - 62 * fs - 8, { color: s.color, align: 'center', outline: '#140a1c' });
    }
    if (e > 2300 && Math.floor(now / 300) % 2) {
      text(this.matchWinner >= 0 ? 'TAP FOR GLORY!' : 'TAP TO CONTINUE', W / 2, H - 16, { color: '#ffffff', align: 'center', outline: '#140a1c' });
    }
  }

  private drawCelebrate(now: number, e: number) {
    drawArena(now, { spots: 0.16 });
    const w = this.matchWinner, L = 1 - w;
    const top = this.pedTop();
    const ws = this.slots[w], ls = this.slots[L];
    const big = e >= 1100;
    const wx = big ? Math.round(W * (w === 0 ? 0.36 : 0.64)) : this.pedX(w);
    // loser
    pedestal(this.pedX(L), top, 46, ls.ped);
    if (e < 700) {
      const jit = e > 300 ? (Math.floor(now / 35) % 2 ? 1 : -1) : 0;
      drawFighter(ls.f, e > 300 ? 'hurt' : 'idle', this.pedX(L) + jit, top);
    } else {
      drawFighter(ls.f, 'idle', this.pedX(L), top, 1, 54); // only the boots survive
    }
    if (big) rect(0, 18, W, 108, 'rgba(7,1,15,0.55)');
    // winner
    pedestal(wx, top, big ? 64 : 46, ws.ped);
    const pose: Pose = e < 700 ? 'idle' : Math.floor(now / 420) % 2 ? 'flex' : 'flex2';
    drawFighter(ws.f, pose, wx, top, big ? 2 : 1);
  }

  drawTop(now: number) {
    if (this.phase !== 'celebrate') return;
    const e = now - this.t0;
    const w = this.matchWinner;
    const ws = this.slots[w];
    if (e >= 1100) {
      const bounce = Math.round(Math.abs(Math.sin(now / 180)) * 4);
      text(ws.f.nick, W / 2, 26 - bounce, { color: 'chrome', scale: ws.f.nick.length > 9 ? 2 : 3, align: 'center', outline: '#140a1c', outlineW: 2 });
      text('WINS!', W / 2, 54, { color: 'fire', scale: 4, align: 'center', outline: '#140a1c', outlineW: 2 });
      textBlock(this.quip, W / 2, 90, 200, { color: '#ffffff', align: 'center', outline: '#140a1c' }, 9);
      const [a, b] = this.slots;
      text(`${a.wins} - ${b.wins}`, W / 2, 112, { color: 'gold', scale: 2, align: 'center', outline: '#140a1c' });
    }
    for (const b of this.btns) b.y = H - 34;
    if (e >= 2600) this.btns.forEach((b) => b.draw(now));
  }
}
