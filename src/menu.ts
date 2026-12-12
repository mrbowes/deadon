import { W, H, rect, text, textBlock, panel, wrap } from './gfx';
import { Scene, settings, save, setScene, isTouch } from './app';
import { sfx } from './audio';
import { fx } from './fx';
import { drawArena, pedestal, PED_BLUE, PED_RED } from './arena';
import { Fighter, makeFighter, drawFighter } from './fighter';
import { randSeed } from './rng';
import { Btn, tapButtons } from './ui';
import { GameScene } from './game';
import { LEVELS } from './ai';

function startMatch(mode: 'solo' | 'duo') {
  setScene(new GameScene(mode));
}

export class HomeScene implements Scene {
  f: Fighter[] = [];
  flexUntil = [0, 0];
  btns: Btn[] = [];

  enter() {
    fx.clear();
    this.f = [0, 1].map((i) => this.make(i));
    const bw = 150, bx = (W - bw) / 2;
    this.btns = [
      new Btn(bx, 86, bw, 22, 'SOLO VS CPU', () => startMatch('solo'), '#00d5ff'),
      new Btn(bx, 114, bw, 22, '2 PLAYERS', () => startMatch('duo'), '#ff2e88'),
      new Btn(bx, 142, bw, 22, 'SETTINGS', () => setScene(new SettingsScene()), '#9b5cff'),
      new Btn(0, 0, 44, 14, 'REROLL', () => this.reroll(0), '#ffe600'),
      new Btn(0, 0, 44, 14, 'REROLL', () => this.reroll(1), '#ffe600'),
      new Btn(0, 0, 44, 14, '', () => this.cycleGender(0), '#ff8fcf'),
      new Btn(0, 0, 44, 14, '', () => this.cycleGender(1), '#ff8fcf'),
    ];
  }

  private make(i: number) {
    return makeFighter(i === 0 ? settings.p1Seed : settings.p2Seed, { gender: i === 0 ? settings.p1Gender : settings.p2Gender });
  }

  private cycleGender(i: number) {
    const key = i === 0 ? 'p1Gender' : 'p2Gender';
    const order = ['any', 'f', 'm'] as const;
    settings[key] = order[(order.indexOf(settings[key]) + 1) % 3];
    save();
    this.f[i] = this.make(i);
    this.flexUntil[i] = performance.now() + 1000;
    fx.smoke(this.px(i), H - 100, 10);
    sfx.tone(300, 0.2, 'square', 0.1, 0, 600);
  }

  private reroll(i: number) {
    const seed = randSeed();
    if (i === 0) settings.p1Seed = seed;
    else settings.p2Seed = seed;
    save();
    this.f[i] = this.make(i);
    this.flexUntil[i] = performance.now() + 1200;
    fx.smoke(this.px(i), H - 100, 14);
    fx.confetti(this.px(i), H - 110, 30);
    sfx.tone(200, 0.25, 'sawtooth', 0.15, 0, 800);
  }

  private px(i: number) {
    return Math.round(i === 0 ? W * 0.27 : W * 0.73);
  }

  update() {
    sfx.startMusic(); // idempotent; waits until audio is unlocked
    const top = H - 66;
    this.btns[3].x = this.px(0) - 22;
    this.btns[4].x = this.px(1) - 22;
    this.btns[3].y = this.btns[4].y = top + 18;
    const lab = { any: 'RANDOM', f: 'FEMALE', m: 'MALE' };
    for (let i = 0; i < 2; i++) {
      const b = this.btns[5 + i];
      b.x = this.px(i) - 22;
      b.y = top + 36;
      b.label = lab[i === 0 ? settings.p1Gender : settings.p2Gender];
    }
  }

  draw(now: number) {
    drawArena(now);
    const glow = Math.floor(now / 90) % 23 === 0;
    text('DEAD ON', W / 2, 24, { color: glow ? '#ffffff' : 'chrome', scale: 5, align: 'center', outline: '#ff2e88', outlineW: 2 });
    text('THE SPLIT-SECOND SMASHDOWN', W / 2, 68, { color: '#ffe600', align: 'center', outline: '#140a1c' });
    for (const b of this.btns) b.draw(now);
    const top = H - 66;
    const fs = H >= 430 ? 2 : 1;
    for (let i = 0; i < 2; i++) {
      pedestal(this.px(i), top, fs === 2 ? 60 : 46, i === 0 ? PED_BLUE : PED_RED);
      const flex = now < this.flexUntil[i] || Math.floor(now / 1700 + i * 0.5) % 3 === 0;
      drawFighter(this.f[i], flex ? (Math.floor(now / 300) % 2 ? 'flex' : 'flex2') : 'idle', this.px(i), top, fs);
      const ly = top - 62 * fs - 8;
      text(`P${i + 1}`, this.px(i), ly - 10, { color: i === 0 ? '#00d5ff' : '#ff2e88', align: 'center', outline: '#140a1c' });
      text(this.f[i].nick, this.px(i), ly, { color: '#ffffff', align: 'center', outline: '#140a1c' });
    }
    for (let k = 3; k < 7; k++) this.btns[k].draw(now);
    text('V0.1', W - 3, H - 9, { color: '#3b2a66', align: 'right' });
  }

  tap(x: number, y: number, _t: number, key: boolean) {
    const now = performance.now();
    if (key) return startMatch('solo');
    if (tapButtons(this.btns, x, y, now)) return;
    for (let i = 0; i < 2; i++) {
      if (Math.abs(x - this.px(i)) < 34 && y > H - 200 && y < H - 66) {
        this.flexUntil[i] = now + 900;
        sfx.tone(110, 0.2, 'sawtooth', 0.12, 0, 70);
      }
    }
  }
}

export class SettingsScene implements Scene {
  btns: Btn[] = [];
  enter() {
    this.build();
  }
  private build() {
    const onOff = (b: boolean) => (b ? 'ON' : 'OFF');
    const rows: [string, () => void, string?][] = [
      [`OVERKILL MODE: ${onOff(settings.overkill)}`, () => {
        settings.overkill = !settings.overkill;
        if (settings.overkill) { fx.splatAt(20 + Math.random() * (W - 40), 6, 7); sfx.splat(); fx.hit(3); }
        else fx.clear();
      }, '#e8202a'],
      [`CPU LEVEL: ${LEVELS[settings.ai]}`, () => (settings.ai = (settings.ai + 1) % LEVELS.length)],
      [`MATCH: BEST OF ${settings.bestOf}`, () => (settings.bestOf = settings.bestOf === 3 ? 5 : settings.bestOf === 5 ? 7 : 3)],
      [`CHALLENGE TIPS: ${onOff(settings.tips)}`, () => (settings.tips = !settings.tips)],
      [`SOUND: ${onOff(settings.sound)}`, () => { settings.sound = !settings.sound; sfx.syncMusic(); }],
      [`MUSIC: ${onOff(settings.music)}`, () => { settings.music = !settings.music; sfx.syncMusic(); }],
      [`ANNOUNCER: ${onOff(settings.announcer)}`, () => { settings.announcer = !settings.announcer; if (settings.announcer) sfx.announce('Dead on!'); }],
      [`VIBRATION: ${onOff(settings.vibrate)}`, () => { settings.vibrate = !settings.vibrate; }],
      ['TEST SOUND', () => { sfx.unlock(); setTimeout(() => sfx.sting(), 60); }, '#6dff3a'],
    ];
    this.btns = rows.map(([label, fn, col], i) =>
      new Btn(16, 44 + i * 24, W - 32, 20, label, () => { fn(); save(); this.build(); }, col ?? '#9b5cff'));
    this.btns.push(new Btn(16, 44 + rows.length * 24 + 6, W - 32, 22, 'BACK', () => setScene(new HomeScene()), '#00d5ff'));
  }
  update() {}
  draw(now: number) {
    drawArena(now, { dim: 0.55 });
    text('SETTINGS', W / 2, 4, { color: 'chrome', scale: 3, align: 'center', outline: '#140a1c' });
    for (const b of this.btns) b.draw(now);
    text(`AUDIO: ${sfx.state.toUpperCase()}${settings.sound ? '' : ' (SOUND OFF)'}`, W / 2, 30, { color: sfx.state === 'running' ? '#6dff3a' : '#ff3b1f', align: 'center' });
    const y = 44 + 10 * 24 + 34;
    if (settings.overkill) textBlock("OVERKILL: THE LOSER EXPLODES INTO CARTOON GORE. YOU'VE BEEN WARNED.", W / 2, y, 196, { color: '#ff3b1f', align: 'center' }, 9);
  }
  tap(x: number, y: number, _t: number, key: boolean) {
    if (key) return setScene(new HomeScene());
    tapButtons(this.btns, x, y, performance.now());
  }
}
