import { rect, text } from './gfx';
import { sfx } from './audio';

export class Btn {
  pressedAt = -1e9;
  visible = true;
  constructor(
    public x: number,
    public y: number,
    public w: number,
    public h: number,
    public label: string,
    public onTap: () => void,
    public color = '#ff2e88',
    public scale = 1,
  ) {}

  hit(x: number, y: number) {
    return this.visible && x >= this.x - 2 && x <= this.x + this.w + 2 && y >= this.y - 2 && y <= this.y + this.h + 2;
  }

  draw(now: number) {
    if (!this.visible) return;
    const p = now - this.pressedAt < 140;
    const { x, y, w, h } = this;
    const o = p ? 1 : 0;
    rect(x + 2, y + 2, w, h, '#05000a');
    rect(x + o, y + o, w, h, '#140a1c');
    rect(x + 1 + o, y + 1 + o, w - 2, h - 2, this.color);
    rect(x + 2 + o, y + 2 + o, w - 4, h - 4, p ? '#3a1a4a' : '#1f0b33');
    rect(x + 2 + o, y + 2 + o, w - 4, 1, '#ffffff22');
    text(this.label, x + w / 2 + o, y + Math.round((h - 7 * this.scale) / 2) + o, {
      color: p ? '#ffffff' : this.color === '#ff2e88' ? '#ffd1ec' : '#ffffff',
      scale: this.scale,
      align: 'center',
    });
  }
}

export function tapButtons(btns: Btn[], x: number, y: number, now: number): boolean {
  for (const b of btns) {
    if (b.hit(x, y)) {
      b.pressedAt = now;
      sfx.click();
      b.onTap();
      return true;
    }
  }
  return false;
}
