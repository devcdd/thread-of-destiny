/** 앞뒤로 얼마나 납작한지와, 두 볼이 앞으로 얼마나 나오는지 */
const FLAT = 2.1;
const CHEEK = 0.12;

/** 하트의 겉면에서 0이고 안쪽은 음수다. 흔히 쓰는 세제곱 식은 y가 0인 허리에서 기울기가 사라져 줄이 생겨서, 세제곱근을 씌운 식을 쓴다 */
const fieldAt = (x: number, y: number, z: number) => x * x + y * y + FLAT * z * z - 1 - y * Math.cbrt(x * x + CHEEK * z * z);

const normalAt = (x: number, y: number, z: number) => {
  // 두 볼이 만나는 골짜기 끝에서는 기울기가 끝없이 커져서 아주 작은 값을 더해 둔다.
  const wide = x * x + CHEEK * z * z + 1e-4;
  const steep = (2 * y) / (3 * Math.cbrt(wide * wide));
  const [nx, ny, nz] = [2 * x - steep * x, 2 * y - Math.cbrt(wide), 2 * FLAT * z - steep * CHEEK * z];
  const length = Math.hypot(nx, ny, nz);
  return [nx / length, ny / length, nz / length];
};

/** 통통한 하트. 가운데에서 사방으로 뻗어 겉면에 닿는 자리를 찾는다. 꼭짓점마다 자리(xyz)와 겉면이 향하는 쪽(xyz)을 담는다 */
export const makeHeart = (rings: number, turns: number) => {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= rings; ring += 1) {
    const tilt = (ring / rings) * Math.PI;
    for (let turn = 0; turn <= turns; turn += 1) {
      const angle = (turn / turns) * Math.PI * 2;
      const [dx, dy, dz] = [Math.sin(tilt) * Math.cos(angle), Math.sin(tilt) * Math.sin(angle), Math.cos(tilt)];
      let [near, far] = [0, 1.7];
      for (let step = 0; step < 24; step += 1) {
        const middle = (near + far) / 2;
        if (fieldAt(dx * middle, dy * middle, dz * middle) < 0) near = middle;
        else far = middle;
      }
      const [x, y, z] = [dx * near, dy * near, dz * near];
      vertices.push(x, y, z, ...normalAt(x, y, z));
      if (ring === rings || turn === turns) continue;
      const corner = ring * (turns + 1) + turn;
      indices.push(corner, corner + turns + 1, corner + 1, corner + 1, corner + turns + 1, corner + turns + 2);
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
};
