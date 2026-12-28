/** 정수로 섞는 난수. sin으로 만든 난수는 휴대폰 GPU마다 값이 달라서 무늬가 뭉개진다 */
export const HASH = `
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash3(ivec3 p) { return vec3(pcg(uvec3(p))) / 4294967295.0; }
`;

/** 이어 붙여도 이음매가 없는 구름 무늬. r은 펄린과 워리를 섞은 큰 덩어리, gba는 갈수록 잔 뭉게뭉게한 결이다 */
export const CLOUD_NOISE = `in vec2 v_uv;
out vec4 o_color;
uniform float u_depth;
${HASH}
vec3 gradientAt(ivec3 p, int period) { return hash3((p % period + period) % period + period * 31) * 2.0 - 1.0; }
float perlin(vec3 p, int period) {
  p *= float(period);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p), w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n[8];
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    n[k] = dot(gradientAt(i + o, period), f - vec3(o));
  }
  vec4 x = mix(vec4(n[0], n[2], n[4], n[6]), vec4(n[1], n[3], n[5], n[7]), w.x);
  vec2 y = mix(x.xz, x.yw, w.y);
  return mix(y.x, y.y, w.z);
}
float worley(vec3 p, int period) {
  p *= float(period);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float near = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 d = vec3(o) + hash3((i + o + period) % period + period * 57) - f;
    near = min(near, dot(d, d));
  }
  return 1.0 - sqrt(near);
}
void main() {
  vec3 p = vec3(v_uv, u_depth);
  float base = 0.0, amount = 0.55;
  for (int octave = 0; octave < 4; octave++) {
    base += perlin(p, 4 << octave) * amount;
    amount *= 0.5;
  }
  float w4 = worley(p, 4), w8 = worley(p, 8), w16 = worley(p, 16);
  float billow = w4 * 0.625 + w8 * 0.25 + w16 * 0.125;
  float cloud = clamp((base * 0.9 + 0.5 - (billow - 1.0) * -0.55) / (1.0 - (billow - 1.0) * -0.55), 0.0, 1.0);
  o_color = vec4(cloud, w4, w8, w16);
}`;
