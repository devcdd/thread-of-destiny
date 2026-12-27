import type { IGrade } from "@/features/booth/looks";

const VERTEX = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const HEAD = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_img;
`;

// 피부 보정. 경계는 남기고 비슷한 색끼리만 섞는 바이래터럴 필터를 네 겹 고리로 어림잡고,
// YCbCr로 고른 피부색 자리를 더 세게 문질러서 눈썹과 머리카락, 배경은 덜 뭉갠다.
const SMOOTH = `${HEAD}
uniform vec2 u_px;
uniform float u_radius;
uniform float u_amount;
uniform float u_range;
float skinOf(vec3 c) {
  float y = dot(c, vec3(0.299, 0.587, 0.114));
  float cb = 0.5 - 0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b;
  float cr = 0.5 + 0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b;
  float inCb = smoothstep(0.27, 0.31, cb) * (1.0 - smoothstep(0.49, 0.53, cb));
  float inCr = smoothstep(0.50, 0.54, cr) * (1.0 - smoothstep(0.67, 0.71, cr));
  return inCb * inCr * smoothstep(0.1, 0.22, y);
}
void main() {
  vec3 c = texture2D(u_img, v_uv).rgb;
  vec3 sum = c;
  float total = 1.0;
  for (int ring = 1; ring <= 4; ring++) {
    float r = u_radius * float(ring) / 4.0;
    float near = 1.0 - 0.17 * float(ring);
    for (int k = 0; k < 12; k++) {
      float a = 6.2831853 * (float(k) + 0.5 * float(ring)) / 12.0;
      vec3 s = texture2D(u_img, v_uv + vec2(cos(a), sin(a)) * r * u_px).rgb;
      vec3 d = s - c;
      float w = near * exp(-dot(d, d) * u_range);
      sum += s * w;
      total += w;
    }
  }
  float mask = 0.25 + 0.75 * skinOf(c);
  gl_FragColor = vec4(mix(c, sum / total, u_amount * mask), 1.0);
}`;

// 4분의 1로 줄인다. 이중선형 보간 네 번이 4×4 칸을 고르게 덮는다.
const DOWN = `${HEAD}
uniform vec2 u_px;
void main() {
  vec3 s = texture2D(u_img, v_uv + u_px * vec2(-1.0, -1.0)).rgb + texture2D(u_img, v_uv + u_px * vec2(1.0, -1.0)).rgb
    + texture2D(u_img, v_uv + u_px * vec2(-1.0, 1.0)).rgb + texture2D(u_img, v_uv + u_px * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(s * 0.25, 1.0);
}`;

// 이중선형 보간을 써서 다섯 번 읽고 9탭 가우시안을 낸다.
const BLUR = `${HEAD}
uniform vec2 u_dir;
void main() {
  vec3 s = texture2D(u_img, v_uv).rgb * 0.2270270270;
  s += (texture2D(u_img, v_uv + u_dir * 1.3846153846).rgb + texture2D(u_img, v_uv - u_dir * 1.3846153846).rgb) * 0.3162162162;
  s += (texture2D(u_img, v_uv + u_dir * 3.2307692308).rgb + texture2D(u_img, v_uv - u_dir * 3.2307692308).rgb) * 0.0702702703;
  gl_FragColor = vec4(s, 1.0);
}`;

const GRADE = `${HEAD}
uniform sampler2D u_blur;
uniform vec2 u_size;
uniform float u_exposure, u_bright, u_contrast, u_saturation, u_warmth, u_tint, u_fade, u_split, u_gray, u_glow, u_soft, u_vignette, u_grain, u_seed;
uniform vec3 u_shadow, u_highlight, u_grayMix;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
vec3 lift(vec3 c) {
  // 2의 exposure 제곱만큼 밝히되 밝은 곳은 눌러서 하얗게 날아가지 않게 한다.
  return 1.0 - pow(1.0 - clamp(c, 0.0, 1.0), vec3(exp2(u_exposure)));
}
void main() {
  vec3 blur = texture2D(u_blur, v_uv).rgb;
  vec3 c = mix(texture2D(u_img, v_uv).rgb, blur, u_soft);
  c = pow(lift(c), vec3(1.0 / (1.0 + u_bright)));
  vec3 halo = lift(blur);
  c = 1.0 - (1.0 - c) * (1.0 - halo * halo * u_glow * 0.75);
  c *= vec3(1.0 + 0.08 * u_warmth + 0.03 * u_tint, 1.0 + 0.01 * u_warmth - 0.05 * u_tint, 1.0 - 0.08 * u_warmth + 0.03 * u_tint);
  c = clamp(c, 0.0, 1.0);
  vec3 curve = c * c * (3.0 - 2.0 * c);
  c = u_contrast >= 0.0 ? mix(c, curve, u_contrast * 1.6) : mix(c, 0.5 + (c - 0.5) * 0.6, -u_contrast * 1.4);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.0 + u_saturation);
  c += ((u_shadow - 0.5) * (1.0 - l) + (u_highlight - 0.5) * l) * u_split * 0.5;
  c = mix(c, vec3(dot(c, u_grayMix)), u_gray);
  c = c * (1.0 - 0.16 * u_fade) + 0.1 * u_fade;
  vec2 d = (v_uv - 0.5) * u_size / max(u_size.x, u_size.y);
  c *= 1.0 - u_vignette * 0.6 * smoothstep(0.2, 0.75, length(d) * 1.2);
  // 사진 크기와 상관없이 알갱이 크기가 같아 보이게 긴 변의 1000분의 1 칸으로 나눠 흩뿌린다.
  vec2 grainAt = floor(v_uv * 1000.0 * u_size / max(u_size.x, u_size.y));
  c += (hash(mod(grainAt, 1024.0) + u_seed) - 0.5) * 0.14 * u_grain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

interface ITarget {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  w: number;
  h: number;
}

type TProgram = { program: WebGLProgram; uniforms: Map<string, WebGLUniformLocation | null> };
type TProgramName = "smooth" | "down" | "blur" | "grade";

/** 사진 보정을 칠하는 WebGL 하나. 컨텍스트를 여럿 만들면 브라우저가 오래된 것부터 끊어서 하나만 두고 돌려 쓴다 */
class FilterEngine {
  readonly canvas = document.createElement("canvas");
  private readonly gl: WebGLRenderingContext;
  private readonly programs: Record<TProgramName, TProgram>;
  private readonly source: WebGLTexture;
  private readonly targets = new Map<string, ITarget>();
  private readonly resizer = document.createElement("canvas");
  readonly maxSide: number;
  isLost = false;

  constructor() {
    const gl = this.canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error("WebGL을 쓸 수 없어요");
    this.gl = gl;
    this.canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      this.isLost = true;
    });
    this.maxSide = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.programs = { smooth: this.compile(SMOOTH), down: this.compile(DOWN), blur: this.compile(BLUR), grade: this.compile(GRADE) };
    this.source = this.texture();
  }

  private compile(fragment: string): TProgram {
    const gl = this.gl;
    const shaderOf = (type: number, text: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "셰이더를 만들지 못했어요");
      return shader;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shaderOf(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shaderOf(gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(program, 0, "a_pos");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "셰이더를 잇지 못했어요");
    return { program, uniforms: new Map() };
  }

  private texture() {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // 크기가 2의 거듭제곱이 아닌 텍스처는 WebGL 1에서 가장자리를 늘이고 밉맵 없이 써야 한다.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return texture;
  }

  private target(name: string, w: number, h: number): ITarget {
    const gl = this.gl;
    const old = this.targets.get(name);
    if (old && old.w === w && old.h === h) return old;
    const texture = old?.texture ?? this.texture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const framebuffer = old?.framebuffer ?? gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const made = { texture, framebuffer, w, h };
    this.targets.set(name, made);
    return made;
  }

  private draw(name: TProgramName, to: ITarget | { w: number; h: number }, inputs: WebGLTexture[], set: (uniform: (key: string) => WebGLUniformLocation | null) => void) {
    const gl = this.gl;
    const { program, uniforms } = this.programs[name];
    gl.useProgram(program);
    const uniform = (key: string) => {
      if (!uniforms.has(key)) uniforms.set(key, gl.getUniformLocation(program, key));
      return uniforms.get(key)!;
    };
    inputs.forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.uniform1i(uniform("u_img"), 0);
    if (inputs.length > 1) gl.uniform1i(uniform("u_blur"), 1);
    set(uniform);
    gl.bindFramebuffer(gl.FRAMEBUFFER, "framebuffer" in to ? to.framebuffer : null);
    gl.viewport(0, 0, to.w, to.h);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** 사진을 w×h로 줄여 보정을 칠하고 그 그림을 담은 canvas를 돌려준다. 다음 render가 덮어쓰기 전에 바로 그려 가야 한다 */
  render(image: CanvasImageSource, imageSize: { w: number; h: number }, w: number, h: number, grade: IGrade) {
    const gl = this.gl;
    let upload: TexImageSource = image as TexImageSource;
    // 큰 사진을 텍스처에서 바로 줄이면 계단이 생겨서, 캔버스가 고르게 줄인 것을 올린다.
    if (imageSize.w !== w || imageSize.h !== h) {
      this.resizer.width = w;
      this.resizer.height = h;
      const ctx = this.resizer.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, w, h);
      upload = this.resizer;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.resizer.width = 0;
    this.resizer.height = 0;

    const side = Math.max(w, h);
    let base = this.source;
    if (grade.smooth > 0) {
      const smooth = this.target("smooth", w, h);
      this.draw("smooth", smooth, [this.source], uniform => {
        gl.uniform2f(uniform("u_px"), 1 / w, 1 / h);
        // 잡티보다 넓게 읽어야 잡티 바깥의 피부색으로 덮인다.
        gl.uniform1f(uniform("u_radius"), side * 0.007 * (0.5 + grade.smooth));
        gl.uniform1f(uniform("u_amount"), 0.9 * grade.smooth);
        // 세게 할수록 색 차이가 큰 잡티까지 섞는다. 머리카락과 눈 테두리는 차이가 훨씬 커서 그대로 남는다.
        gl.uniform1f(uniform("u_range"), 36 - 24 * grade.smooth);
      });
      base = smooth.texture;
    }
    let blur = base;
    if (grade.glow > 0 || grade.soft > 0) {
      const sw = Math.max(1, Math.round(w / 4));
      const sh = Math.max(1, Math.round(h / 4));
      const a = this.target("blurA", sw, sh);
      const b = this.target("blurB", sw, sh);
      this.draw("down", a, [base], uniform => gl.uniform2f(uniform("u_px"), 1 / w, 1 / h));
      // 번지는 폭을 사진의 긴 변에 맞춰서 미리보기와 저장본이 같아 보이게 한다.
      const reach = (side / 4) * 0.006;
      for (const step of [reach, reach * 2.2]) {
        this.draw("blur", b, [a.texture], uniform => gl.uniform2f(uniform("u_dir"), step / sw, 0));
        this.draw("blur", a, [b.texture], uniform => gl.uniform2f(uniform("u_dir"), 0, step / sh));
      }
      blur = a.texture;
    }
    this.canvas.width = w;
    this.canvas.height = h;
    this.draw("grade", { w, h }, [base, blur], uniform => {
      gl.uniform2f(uniform("u_size"), w, h);
      for (const key of ["exposure", "bright", "contrast", "saturation", "warmth", "tint", "fade", "split", "gray", "glow", "soft", "vignette", "grain"] as const) gl.uniform1f(uniform(`u_${key}`), grade[key]);
      gl.uniform1f(uniform("u_seed"), 17);
      gl.uniform3fv(uniform("u_shadow"), grade.shadow);
      gl.uniform3fv(uniform("u_highlight"), grade.highlight);
      gl.uniform3fv(uniform("u_grayMix"), grade.grayMix);
    });
    return this.canvas;
  }
}

let engine: FilterEngine | null | undefined;

/** WebGL을 못 쓰는 기기면 undefined. 그때는 보정 없이 원본을 쓴다 */
export const filterEngine = () => {
  if (engine?.isLost) engine = undefined;
  if (engine === undefined) {
    try {
      engine = new FilterEngine();
    } catch {
      engine = null;
    }
  }
  return engine ?? undefined;
};
