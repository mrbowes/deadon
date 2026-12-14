import { W, H, ctx, rect, text, textBlock, panel } from './gfx';
import { Scene, setScene, vibrate } from './app';
import { sfx } from './audio';
import { fx } from './fx';
import { drawArena, pedestal, PED_RED } from './arena';
import { Fighter, drawFighter, SW } from './fighter';
import { Btn, tapButtons } from './ui';
import { GameScene, MatchReport } from './game';
import { HomeScene } from './menu';
import {
  Run, Entry, T_LEVELS, MULT, STAGES, REG_BEST_OF, BOSS_BEST_OF, MAX_ROUNDS,
  newRun, loadRun, saveRun, scoreParts, opponentFighter, opponentProfile, isBossStage,
  loadBoard, qualifies, addEntry, lastInitials, fmt,
} from './tournament';
import { fetchWorld, worldRank, submitScore, flushPending } from './online';

const O = '#140a1c';

// ---------------- flow ----------------
function startStage(run: Run) {
  const f = opponentFighter(run, run.stage);
  const prof = opponentProfile(run, run.stage, f);
  const boss = isBossStage(run);
  const match = () =>
    setScene(new GameScene('solo', prof, {
      opp: f,
      bestOf: boss ? BOSS_BEST_OF : REG_BEST_OF,
      banner: boss ? ['FINAL BOSS', 'TITLE FIGHT'] : ['TOURNAMENT', `STAGE ${run.stage + 1} OF ${STAGES}`],
      onEnd: (rep) => afterMatch(run, rep),
    }));
  if (boss) setScene(new BossIntroScene(run, f, match));
  else match();
}

function afterMatch(run: Run, rep: MatchReport) {
  run.deadOns += rep.deadOns;
  if (rep.won) {
    run.base += rep.roundPts.reduce((a, b) => a + b, 0);
    run.roundsWon += rep.roundPts.length;
    if (rep.flawless) run.flawless++;
    run.stage++;
    if (run.stage >= STAGES) {
      saveRun(null);
      setScene(new TallyScene(run, true));
      return;
    }
    saveRun(run);
    setScene(new LadderScene(run, true));
  } else if (run.continues > 0) {
    run.continues--; // charged now so closing the app can't dodge it
    saveRun(run);
    setScene(new ContinueScene(run));
  } else {
    saveRun(null);
    setScene(new TallyScene(run, false));
  }
}

function hearts(x: number, y: number, n: number, max: number) {
  for (let i = 0; i < max; i++) {
    const c = i < n ? '#ff2e88' : '#3b2a66';
    const hx = x + i * 9;
    rect(hx, y + 1, 2, 2, c); rect(hx + 3, y + 1, 2, 2, c);
    rect(hx - 1, y + 2, 7, 2, c); rect(hx, y + 4, 5, 1, c); rect(hx + 1, y + 5, 3, 1, c); rect(hx + 2, y + 6, 1, 1, c);
  }
}

function portrait(f: Fighter, x: number, y: number, dark = false, sc = 1) {
  const s = f.sprites.idle;
  ctx.drawImage(s, SW / 2 - 14, 0, 28, 18, x, y, 28 * sc, 18 * sc);
  if (dark) {
    ctx.globalAlpha = 0.85;
    rect(x, y, 28 * sc, 18 * sc, '#07010f');
    ctx.globalAlpha = 1;
    text('?', x + 14 * sc, y + 9 * sc - 3 * sc, { color: '#ffc400', align: 'center', scale: sc });
  }
}

// ---------------- start / difficulty ----------------
export class TournamentStartScene implements Scene {
  btns: Btn[] = [];
  run = loadRun();
  enter() {
    const bw = 170, bx = (W - bw) / 2;
    let y = this.run ? 118 : 84;
    if (this.run) {
      const r = this.run;
      this.btns.push(new Btn(bx, 70, bw, 24, 'RESUME RUN', () => setScene(new LadderScene(r)), '#6dff3a', 2));
    }
    const cols = ['#6dff3a', '#00d5ff', '#ff9a1f', '#e8202a'];
    for (let lv = 0; lv < 4; lv++) {
      this.btns.push(new Btn(bx, y, bw, 22, T_LEVELS[lv], () => {
        const r = newRun(lv);
        saveRun(r);
        setScene(new LadderScene(r, false, true));
      }, cols[lv]));
      y += 28;
    }
    this.btns.push(new Btn(bx, y + 8, bw, 20, 'BACK', () => setScene(new HomeScene()), '#9b5cff'));
  }
  update() { sfx.startMusic(); }
  draw(now: number) {
    drawArena(now, { dim: 0.5 });
    text('TOURNAMENT', W / 2, 12, { color: 'chrome', scale: 3, align: 'center', outline: O });
    if (this.run) {
      const r = this.run;
      text(`STAGE ${r.stage + 1}/${STAGES} - ${T_LEVELS[r.level]} - ${fmt(scoreParts(r).total)} PTS`, W / 2, 50, { color: '#ffe600', align: 'center', outline: O });
      text('OR START A NEW RUN:', W / 2, 104, { color: '#8a7fa6', align: 'center', outline: O });
    } else {
      text(`${STAGES - 1} OPPONENTS. 1 BOSS. NO MERCY.`, W / 2, 46, { color: '#ffe600', align: 'center', outline: O });
      text('CHOOSE YOUR DIFFICULTY', W / 2, 64, { color: '#ffffff', align: 'center', outline: O });
    }
    for (const b of this.btns) b.draw(now);
  }
  tap(x: number, y: number, _t: number, key: boolean) {
    if (key) return this.btns[0].onTap();
    tapButtons(this.btns, x, y, performance.now());
  }
}

// ---------------- ladder ----------------
export class LadderScene implements Scene {
  btns: Btn[] = [];
  fighters: Fighter[] = [];
  t0 = 0;
  constructor(private run: Run, private justWon = false, private fresh = false) {}
  enter(now: number) {
    this.t0 = now;
    for (let i = 0; i < STAGES; i++) this.fighters.push(opponentFighter(this.run, i));
    this.btns = [
      new Btn(W / 2 - 62, H - 40, 124, 26, isBossStage(this.run) ? 'BOSS FIGHT' : 'FIGHT!', () => startStage(this.run), isBossStage(this.run) ? '#ffc400' : '#6dff3a', 2),
      new Btn(6, H - 36, 38, 18, 'QUIT', () => setScene(new HomeScene()), '#8a7fa6'),
    ];
    if (this.justWon) {
      sfx.crowd(1.5, 0.2);
      sfx.tone(523, 0.12, 'square', 0.12);
      sfx.tone(784, 0.25, 'square', 0.12, 0.12);
    }
    if (this.fresh) sfx.announce('Let the tournament begin!');
  }
  update() { sfx.startMusic(); }
  draw(now: number) {
    const run = this.run;
    drawArena(now, { dim: 0.6, spots: 0.06 });
    rect(0, 0, W, 34, '#0b0221');
    rect(0, 34, W, 1, '#ff2e88');
    text('THE LADDER', 4, 4, { color: 'chrome', scale: 2, outline: O });
    text(T_LEVELS[run.level], W - 4, 4, { color: '#ffe600', align: 'right' });
    hearts(W - 30, 14, run.continues, 3);
    text(`${fmt(scoreParts(run).total)} PTS`, 4, 23, { color: '#6dff3a' });
    text(`DEAD-ONS ${run.deadOns}`, W - 4, 25, { color: '#c9b8ff', align: 'right' });

    const top = 40, bottom = H - 48;
    const rh = Math.floor((bottom - top) / STAGES);
    const blink = Math.floor(now / 300) % 2 === 0;
    for (let i = 0; i < STAGES; i++) {
      const y = bottom - (i + 1) * rh;
      const f = this.fighters[i];
      const boss = i === STAGES - 1;
      const done = i < run.stage;
      const cur = i === run.stage;
      const border = cur ? (blink ? '#ffffff' : boss ? '#ffc400' : '#6dff3a') : boss ? '#8a6a00' : done ? '#3b2a66' : '#2a1a48';
      panel(6, y + 1, W - 12, rh - 2, cur ? '#2a1040' : '#140a24', border);
      const ps = rh >= 46 ? 2 : 1;
      const py = y + Math.floor((rh - 18 * ps) / 2);
      const tx = 28 + 28 * ps + 6;
      const ty = y + Math.floor(rh / 2) - 9;
      text(boss ? 'B' : String(i + 1), 18, y + Math.floor(rh / 2) - 4, { color: boss ? '#ffc400' : '#8a7fa6', align: 'center' });
      portrait(f, 28, py, boss && !cur && !done, ps);
      const name = boss && !cur && !done ? 'THE CHAMPION' : f.nick;
      text(name, tx, ty, { color: done ? '#5a4a80' : boss ? 'gold' : '#ffffff' });
      text(done ? 'BEATEN' : cur ? (boss ? 'TITLE FIGHT!' : 'NEXT UP!') : '', tx, ty + 10, {
        color: done ? '#6dff3a' : cur ? '#ffe600' : '#ff8fcf',
      });
      if (done) {
        const n = 16 * ps;
        for (let k = 0; k < n; k++) { rect(28 + 6 * ps + k, py + ps + k, 2 * ps, ps, '#e8202a'); rect(28 + 6 * ps + n - k, py + ps + k, 2 * ps, ps, '#e8202a'); }
      }
      if (cur && blink) text('<', W - 14, py + 6, { color: '#ffe600' });
    }
    for (const b of this.btns) b.draw(now);
  }
  tap(x: number, y: number, _t: number, key: boolean) {
    if (key) return this.btns[0].onTap();
    tapButtons(this.btns, x, y, performance.now());
  }
}

// ---------------- boss intro ----------------
class BossIntroScene implements Scene {
  t0 = 0;
  flags = new Set<string>();
  constructor(private run: Run, private boss: Fighter, private go: () => void) {}
  enter(now: number) {
    this.t0 = now;
    sfx.stopMusic();
    fx.clear();
  }
  private once(k: string) {
    if (this.flags.has(k)) return false;
    this.flags.add(k);
    return true;
  }
  update(_dt: number, now: number) {
    const e = now - this.t0;
    if (e > 300 && this.once('a')) { sfx.tone(55, 1.2, 'sawtooth', 0.3, 0, 40); fx.hit(3); }
    if (e > 1100 && this.once('b')) { sfx.boom(); fx.hit(8, 1, '#ffffff'); vibrate(200); }
    if (e > 1600 && this.once('c')) { sfx.riff(); sfx.announce(`The final challenge. ${this.boss.nick}!`); }
    if (e > 1200 && Math.random() < 0.02) fx.hit(2, 0.35, '#bfe9ff');
  }
  draw(now: number) {
    const e = now - this.t0;
    if (e < 1100) {
      rect(0, 0, W, H, '#05000a');
      if (Math.floor(now / 200) % 2) text('WARNING', W / 2, H / 2 - 30, { color: '#e8202a', scale: 3, align: 'center' });
      text('THE CHAMPION APPROACHES', W / 2, H / 2 + 4, { color: '#8a7fa6', align: 'center' });
      return;
    }
    drawArena(now, { dim: 0.45, spots: 0.22 });
    rect(0, 14, W, 122, 'rgba(7,1,15,0.6)');
    text('FINAL BOSS', W / 2, 22, { color: 'fire', scale: 3, align: 'center', outline: O, outlineW: 2 });
    text(this.boss.nick, W / 2, 54, { color: 'gold', scale: this.boss.nick.length > 9 ? 2 : 3, align: 'center', outline: O, outlineW: 2 });
    text('UNDISPUTED CHAMPION', W / 2, 84, { color: '#ffe600', align: 'center', outline: O });
    text(`DIFFICULTY: ${T_LEVELS[this.run.level + 1]}`, W / 2, 98, { color: '#ff8fcf', align: 'center', outline: O });
    text(`FIRST TO ${Math.ceil(BOSS_BEST_OF / 2)} WINS`, W / 2, 112, { color: '#6dff3a', align: 'center', outline: O });
    const pt = H - 54;
    pedestal(W / 2, pt, 84, PED_RED);
    drawFighter(this.boss, Math.floor(now / 450) % 2 ? 'flex' : 'flex2', W / 2, pt, H >= 430 ? 3 : 2);
    if (e > 2200 && Math.floor(now / 300) % 2) text('TAP TO FIGHT', W / 2, H - 22, { color: '#ffffff', scale: 2, align: 'center', outline: O });
  }
  tap() {
    if (performance.now() - this.t0 > 2200) this.go();
  }
}

// ---------------- continue? ----------------
class ContinueScene implements Scene {
  t0 = 0;
  btns: Btn[] = [];
  last = 11;
  constructor(private run: Run) {}
  enter(now: number) {
    this.t0 = now;
    sfx.wahwah();
    this.btns = [
      new Btn(W / 2 - 80, H * 0.62, 160, 26, 'CONTINUE', () => setScene(new LadderScene(this.run)), '#6dff3a', 2),
      new Btn(W / 2 - 60, H * 0.62 + 36, 120, 20, 'GIVE UP', () => this.giveUp(), '#8a7fa6'),
    ];
  }
  private giveUp() {
    this.run.continues++; // refund: the penalty only applies if you play on
    saveRun(null);
    setScene(new TallyScene(this.run, false));
  }
  update(_dt: number, now: number) {
    const left = 10 - Math.floor((now - this.t0) / 1000);
    if (left !== this.last) {
      this.last = left;
      if (left >= 0) sfx.beep();
    }
    if (left < 0) this.giveUp();
  }
  draw(now: number) {
    drawArena(now, { dim: 0.75, spots: 0 });
    const left = Math.max(0, 10 - Math.floor((now - this.t0) / 1000));
    text('CONTINUE?', W / 2, H * 0.12, { color: 'chrome', scale: 3, align: 'center', outline: O });
    text(String(left), W / 2, H * 0.22, { color: 'fire', scale: 10, align: 'center', outline: O, outlineW: 2 });
    text(`${this.run.continues} MORE LEFT AFTER THIS`, W / 2, H * 0.48, { color: '#8a7fa6', align: 'center', outline: O });
    for (const b of this.btns) b.draw(now);
  }
  tap(x: number, y: number, _t: number, key: boolean) {
    if (key) return this.btns[0].onTap();
    tapButtons(this.btns, x, y, performance.now());
  }
}

// ---------------- score tally ----------------
class TallyScene implements Scene {
  t0 = 0;
  lines: { label: string; value: number; prefix: string; color: string }[] = [];
  total = 0;
  shown = -1;
  entry: Entry;
  constructor(private run: Run, private champ: boolean) {
    const p = scoreParts(run);
    this.total = p.total;
    this.lines = [
      { label: `ROUNDS WON: ${run.roundsWon}/${MAX_ROUNDS}`, value: p.base, prefix: '', color: '#ffffff' },
      { label: `FLAWLESS MATCHES: ${run.flawless}`, value: p.flawless, prefix: '+', color: '#6dff3a' },
      { label: `CONTINUES USED: ${3 - run.continues}`, value: p.penalty, prefix: '-', color: '#ff3b1f' },
    ];
    this.entry = { name: '', score: p.total, level: run.level, stage: champ ? STAGES : run.stage, deadOns: run.deadOns, at: Date.now() };
  }
  enter(now: number) {
    this.t0 = now;
    sfx.stopMusic();
    if (this.champ) {
      fx.clear();
      sfx.riff();
      sfx.announce('Tournament champion!');
    } else {
      sfx.announce('Game over!');
    }
  }
  private step(e: number) { return Math.floor((e - 600) / 800); }
  update(_dt: number, now: number) {
    const e = now - this.t0;
    const s = this.step(e);
    if (s > this.shown && s <= this.lines.length + 1) {
      this.shown = s;
      sfx.reveal();
      if (s === this.lines.length + 1) {
        fx.hit(4, 0.4, '#ffe680');
        sfx.sting();
        if (this.champ) fx.confetti(W / 2, H * 0.6, 200, 0.6);
      }
    }
    if (this.champ) {
      if (Math.random() < 0.04) { fx.firework(20 + Math.random() * (W - 40), 30 + Math.random() * H * 0.3); }
      if (Math.random() < 0.5) fx.rain(1);
    }
  }
  draw(now: number) {
    const e = now - this.t0;
    drawArena(now, { dim: 0.55, spots: this.champ ? 0.16 : 0.03 });
    if (this.champ) {
      text('TOURNAMENT', W / 2, 14, { color: 'chrome', scale: 3, align: 'center', outline: O, outlineW: 2 });
      text('CHAMPION!', W / 2, 40, { color: 'gold', scale: 4, align: 'center', outline: O, outlineW: 2 });
    } else {
      text('GAME OVER', W / 2, 18, { color: 'fire', scale: 4, align: 'center', outline: O, outlineW: 2 });
      text(`YOU CLEARED ${this.run.stage} OF ${STAGES} STAGES`, W / 2, 50, { color: '#ffffff', align: 'center', outline: O });
    }
    panel(8, 74, W - 16, 132, '#140a24', '#9b5cff');
    const s = this.step(e);
    let y = 86;
    this.lines.forEach((l, i) => {
      if (s < i) return;
      const k = Math.min(1, (e - 600 - i * 800) / 500);
      text(l.label, 16, y, { color: '#c9b8ff' });
      text(`${l.prefix}${fmt(l.value * k)}`, W - 16, y, { color: l.color, align: 'right' });
      y += 16;
    });
    if (s >= this.lines.length) {
      text(`DIFFICULTY: ${T_LEVELS[this.run.level]}`, 16, y, { color: '#c9b8ff' });
      text(`X${MULT[this.run.level]}`, W - 16, y, { color: '#ffe600', align: 'right' });
    }
    if (s >= this.lines.length + 1) {
      const k = Math.min(1, (e - 600 - (this.lines.length + 1) * 800) / 700);
      rect(16, 152, W - 32, 1, '#9b5cff');
      text('FINAL SCORE', W / 2, 158, { color: '#ffffff', align: 'center' });
      text(fmt(this.total * k), W / 2, 172, { color: 'gold', scale: 3, align: 'center', outline: O });
    }
    text(`DEAD-ONS THIS RUN: ${this.run.deadOns}`, W / 2, 216, { color: '#ff8fcf', align: 'center', outline: O });
    if (this.done(e) && Math.floor(now / 300) % 2) {
      text(this.total > 0 ? 'TAP TO ENTER YOUR INITIALS' : 'TAP TO CONTINUE', W / 2, H - 24, { color: '#ffffff', align: 'center', outline: O });
    }
  }
  private done(e: number) { return this.step(e) >= this.lines.length + 2; }
  tap() {
    const now = performance.now();
    const e = now - this.t0;
    if (!this.done(e)) {
      this.t0 = now - (600 + (this.lines.length + 2) * 800);
      this.shown = this.lines.length + 1;
      return;
    }
    // any score counts on the world board, so always let them sign it
    if (this.total > 0) setScene(new InitialsScene(this.entry));
    else setScene(new LeaderboardScene(-1));
  }
}

// ---------------- initials entry ----------------
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
class InitialsScene implements Scene {
  letters: number[];
  btns: Btn[] = [];
  constructor(private entry: Entry) {
    this.letters = lastInitials().padEnd(3, 'A').slice(0, 3).split('').map((c) => Math.max(0, ABC.indexOf(c)));
  }
  enter() {
    sfx.crowd(2, 0.2);
    const cy = Math.round(H * 0.42);
    for (let i = 0; i < 3; i++) {
      const x = W / 2 - 54 + i * 36;
      this.btns.push(new Btn(x, cy - 34, 34, 22, '^', () => this.bump(i, 1), '#00d5ff', 2));
      this.btns.push(new Btn(x, cy + 44, 34, 22, 'V', () => this.bump(i, -1), '#00d5ff', 2));
    }
    this.btns.push(new Btn(W / 2 - 60, cy + 84, 120, 26, 'DONE', () => this.done(), '#6dff3a', 2));
  }
  private bump(i: number, d: number) {
    this.letters[i] = (this.letters[i] + d + ABC.length) % ABC.length;
  }
  private done() {
    this.entry.name = this.letters.map((i) => ABC[i]).join('');
    const rank = addEntry(this.entry);
    setScene(new LeaderboardScene(rank, this.entry, submitScore(this.entry)));
  }
  update() {}
  draw(now: number) {
    drawArena(now, { dim: 0.6 });
    text(qualifies(this.entry.score) ? 'NEW HIGH SCORE!' : 'SIGN THE BOARD', W / 2, 20, { color: 'fire', scale: 2, align: 'center', outline: O });
    text(fmt(this.entry.score), W / 2, 44, { color: 'gold', scale: 3, align: 'center', outline: O });
    text('ENTER YOUR INITIALS', W / 2, 80, { color: '#ffffff', align: 'center', outline: O });
    const cy = Math.round(H * 0.42);
    for (let i = 0; i < 3; i++) {
      const x = W / 2 - 54 + i * 36;
      panel(x, cy - 6, 34, 44, '#140a24', '#ff2e88');
      text(ABC[this.letters[i]], x + 17, cy + 2, { color: 'chrome', scale: 4, align: 'center' });
    }
    for (const b of this.btns) b.draw(now);
  }
  tap(x: number, y: number, _t: number, key: boolean) {
    if (key) return this.done();
    if (tapButtons(this.btns, x, y, performance.now())) return;
    const cy = Math.round(H * 0.42);
    for (let i = 0; i < 3; i++) {
      const bx = W / 2 - 54 + i * 36;
      if (x >= bx && x <= bx + 34 && y >= cy - 6 && y <= cy + 38) { this.bump(i, 1); sfx.click(); }
    }
  }
}

// ---------------- leaderboard ----------------
export class LeaderboardScene implements Scene {
  btns: Btn[] = [];
  tab: 'world' | 'device' = 'world';
  local: Entry[] = [];
  world: Entry[] | null = null;
  worldErr = false;
  rank = 0;
  /** highlight = local top-10 index of a just-entered score; mine = that entry */
  constructor(private highlight = -1, private mine?: Entry, private upload?: Promise<boolean>) {}
  enter() {
    this.local = loadBoard().slice(0, 10);
    this.btns = [
      new Btn(W / 2 - 60, H - 34, 120, 24, 'BACK', () => setScene(new HomeScene()), '#00d5ff', 2),
      new Btn(10, 32, 96, 16, 'WORLD', () => (this.tab = 'world'), '#ffc400'),
      new Btn(W - 106, 32, 96, 16, 'THIS DEVICE', () => (this.tab = 'device'), '#9b5cff'),
    ];
    if (this.highlight >= 0 || this.mine) {
      fx.confetti(W / 2, 60, 120, 0.4);
      sfx.sting();
    }
    this.loadWorld();
  }
  private async loadWorld() {
    try {
      if (this.upload) await this.upload;
      else await flushPending();
      this.world = await fetchWorld(10);
      if (this.mine && this.mine.score > 0) this.rank = await worldRank(this.mine.score);
    } catch (err) {
      console.warn('world board unavailable', err);
      this.worldErr = true;
    }
  }
  update() { sfx.startMusic(); }
  draw(now: number) {
    drawArena(now, { dim: 0.6 });
    text('HIGH SCORES', W / 2, 8, { color: 'chrome', scale: 3, align: 'center', outline: O });
    for (const b of this.btns) b.draw(now);
    // active tab underline
    const tb = this.tab === 'world' ? this.btns[1] : this.btns[2];
    rect(tb.x + 4, tb.y + tb.h + 2, tb.w - 8, 2, '#ffffff');

    let list: Entry[] = [];
    let hiIdx = -1;
    if (this.tab === 'device') {
      list = this.local;
      hiIdx = this.highlight;
      if (!list.length) textBlock('NO SCORES ON THIS DEVICE YET. PLAY THE TOURNAMENT!', W / 2, 120, 190, { color: '#ffe600', align: 'center', outline: O }, 12);
    } else if (this.worldErr) {
      textBlock(`COULDN'T REACH THE WORLD BOARD. CHECK YOUR CONNECTION.${this.mine ? ' YOUR SCORE IS SAVED AND WILL UPLOAD LATER.' : ''}`, W / 2, 110, 190, { color: '#ff8fcf', align: 'center', outline: O }, 12);
    } else if (!this.world) {
      text('LOADING' + '.'.repeat(Math.floor(now / 300) % 4), W / 2, 120, { color: '#ffe600', scale: 2, align: 'center', outline: O });
    } else {
      list = this.world;
      const m = this.mine;
      if (m) hiIdx = list.findIndex((e) => e.name === m.name && e.score === Math.round(m.score) && e.level === m.level);
      if (!list.length) textBlock('THE WORLD BOARD IS EMPTY. BE THE FIRST!', W / 2, 120, 190, { color: '#ffe600', align: 'center', outline: O }, 12);
    }

    const top = 56;
    const rowH = Math.min(30, Math.floor((H - top - 60) / 10));
    const medal = ['gold', 'chrome', '#ff9a1f'];
    list.forEach((en, i) => {
      const y = top + i * rowH;
      const hi = i === hiIdx && Math.floor(now / 250) % 2 === 0;
      panel(6, y, W - 12, rowH - 3, hi ? '#3a1a4a' : '#140a24', hi ? '#ffffff' : i < 3 ? '#ffc400' : '#3b2a66');
      const c = medal[i] ?? '#ffffff';
      const big = rowH >= 26;
      text(String(i + 1), 18, y + Math.round((rowH - 3 - 7) / 2), { color: c, align: 'center' });
      const ty = y + Math.round((rowH - 3 - (big ? 14 : 7)) / 2);
      text(en.name, 30, ty, { color: c, scale: big ? 2 : 1 });
      text(T_LEVELS[en.level] ?? '', big ? 70 : 54, y + Math.round((rowH - 3 - 7) / 2), { color: '#8a7fa6' });
      text(fmt(en.score), W - 12, ty, { color: c, scale: big ? 2 : 1, align: 'right' });
    });
    if (this.tab === 'world' && this.mine && this.rank > 0) {
      text(`YOUR WORLD RANK: #${this.rank}`, W / 2, H - 50, { color: '#6dff3a', align: 'center', outline: O });
    }
  }
  tap(x: number, y: number, _t: number, key: boolean) {
    if (key) return this.btns[0].onTap();
    tapButtons(this.btns, x, y, performance.now());
  }
}
