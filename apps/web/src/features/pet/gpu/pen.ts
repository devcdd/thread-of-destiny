import type { TWarp } from "@/features/pet/ink";
import type { TMover } from "@/features/pet/stageRoom";

type TMatrix = [a: number, b: number, c: number, d: number, e: number, f: number];

/** canvas처럼 옮기고 돌리고 늘리는 것을 행렬로만 쌓는다. 가구가 움직이는 방법(MOTIONS)을 GPU에서도 그대로 쓰려고 둔다 */
export class Pen implements TMover {
  globalAlpha = 1;
  private at: TMatrix = [1, 0, 0, 1, 0, 0];
  private readonly saved: { at: TMatrix; globalAlpha: number }[] = [];

  translate(x: number, y: number) {
    const [a, b, c, d, e, f] = this.at;
    this.at = [a, b, c, d, a * x + c * y + e, b * x + d * y + f];
  }

  rotate(angle: number) {
    const [a, b, c, d, e, f] = this.at;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.at = [a * cos + c * sin, b * cos + d * sin, c * cos - a * sin, d * cos - b * sin, e, f];
  }

  scale(x: number, y: number) {
    const [a, b, c, d, e, f] = this.at;
    this.at = [a * x, b * x, c * y, d * y, e, f];
  }

  /** 안에서 옮기고 돌린 것을 끝나면 되돌린다 */
  within(draw: () => void) {
    this.saved.push({ at: this.at, globalAlpha: this.globalAlpha });
    draw();
    Object.assign(this, this.saved.pop()!);
  }

  readonly warp: TWarp = (x, y, out) => {
    const [a, b, c, d, e, f] = this.at;
    out.x = a * x + c * y + e;
    out.y = b * x + d * y + f;
  };
}
