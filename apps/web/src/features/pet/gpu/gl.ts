import { NoWebGlError } from "@/features/pet/keepGpu";

export interface ITexture {
  texture: WebGLTexture;
}

export interface ITarget extends ITexture {
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
}

/** 한 번에 두 장을 그리는 target. texture가 0번, second가 1번 출력이다 */
export interface ITwinTarget extends ITarget {
  second: ITexture;
}

/** 왼쪽 위부터 한 줄씩 담은 값. 칸마다 값이 하나이거나 넷이다 */
export interface ICells<T> {
  width: number;
  height: number;
  data: T;
}

/** 배열은 같은 것을 고쳐 쓰지 않고 새로 만들어 넘긴다. 앞에 넘긴 배열과 같으면 바뀌지 않은 것으로 본다 */
export type TUniforms = Record<string, number | readonly number[] | Float32Array | ITexture>;

export interface IProgram {
  handle: WebGLProgram;
  uniforms: Map<string, { location: WebGLUniformLocation; type: GLenum; unit: number; last?: TUniforms[string] }>;
}

interface IMesh {
  vao: WebGLVertexArrayObject;
  mode: GLenum;
  count: number;
  isIndexed: boolean;
}

/** 버퍼를 갈아 끼우고 버릴 수 있는 메시 */
export interface IOwnMesh extends IMesh {
  update: (buffer: number, data: Float32Array) => void;
  drop: () => void;
}

/** 메시에서 그릴 만큼. 꼭짓점이나 index의 시작과 수다 */
export type TRange = readonly [from: number, count: number];

/** over는 앞에 얹기, add는 빛 더하기, shade는 아래 색에 곱하기다. screen은 빛을 더하되 1을 넘지 않아서 밝은 데의 무늬가 남는다 */
export type TBlend = "none" | "over" | "add" | "screen" | "shade";

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/** 버퍼 없이 꼭짓점 번호만으로 화면을 덮는 삼각형 하나를 그린다 */
const SCREEN_VERTEX = `out vec2 v_uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/** WebGL2로 그리는 도우미. 셰이더와 버퍼를 만들고, 끝나면 한꺼번에 버린다 */
export class Gpu {
  readonly gl: WebGL2RenderingContext;
  /** 밝기가 1을 넘는 빛을 담을 수 있는지. 못 담는 기기는 8비트로 그려서 번지는 빛이 약하다 */
  readonly isHdr: boolean;
  /** 버퍼 없이 꼭짓점 번호 0에서 3으로 그리는 네모. 자리는 셰이더가 정한다 */
  readonly quad: IMesh;
  private readonly programs: IProgram[] = [];
  private readonly empty: WebGLVertexArrayObject;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    if (!gl) throw new NoWebGlError("WebGL2를 쓸 수 없어요");
    this.gl = gl;
    this.isHdr = Boolean(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"));
    this.empty = gl.createVertexArray();
    this.quad = { vao: this.empty, mode: gl.TRIANGLE_STRIP, count: 4, isIndexed: false };
  }

  /** 컴파일만 걸어 둔다. ready가 끝난 뒤에 쓸 수 있다 */
  program(fragment: string, vertex = SCREEN_VERTEX): IProgram {
    const gl = this.gl;
    const handle = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, HEAD + source);
      gl.compileShader(shader);
      gl.attachShader(handle, shader);
    }
    gl.linkProgram(handle);
    const program = { handle, uniforms: new Map() };
    this.programs.push(program);
    return program;
  }

  /** 셰이더가 다 만들어질 때까지 화면을 멈추지 않고 기다린다. 만들지 못하면 던진다 */
  async ready() {
    const gl = this.gl;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    while (parallel && !gl.isContextLost() && this.programs.some(({ handle }) => !gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR))) await nextFrame();
    for (const program of this.programs) this.reflect(program);
  }

  private reflect({ handle, uniforms }: IProgram) {
    const gl = this.gl;
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(handle)?.map(shader => gl.getShaderInfoLog(shader)) ?? [];
      throw new Error([gl.getProgramInfoLog(handle), ...logs].filter(Boolean).join("\n") || "셰이더를 만들지 못했어요");
    }
    let unit = 0;
    const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
    for (let index = 0; index < count; index += 1) {
      const { name, type } = gl.getActiveUniform(handle, index)!;
      const location = gl.getUniformLocation(handle, name);
      if (location) uniforms.set(name.replace("[0]", ""), { location, type, unit: type === gl.SAMPLER_2D ? unit++ : -1 });
    }
  }

  private setUniforms(program: IProgram, values: TUniforms) {
    const gl = this.gl;
    for (const [name, uniform] of program.uniforms) {
      const { location, type, unit } = uniform;
      const value = values[name];
      // 한 프레임에 같은 값을 수십 번 넘긴다. 바뀌지 않은 값은 다시 보내지 않는다.
      if (unit < 0 && value !== undefined) {
        if (value === uniform.last) continue;
        uniform.last = value;
      }
      if (value === undefined) {
        // 넘기지 않은 텍스처 자리에 지금 그릴 target이 남아 있으면 그리기가 통째로 실패한다.
        if (unit >= 0) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, null);
        }
      } else if (typeof value === "number") {
        if (type === gl.INT) gl.uniform1i(location, value);
        else gl.uniform1f(location, value);
      } else if ("texture" in value) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value.texture);
        gl.uniform1i(location, unit);
      } else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, value);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, value);
      else gl.uniform1fv(location, value);
    }
  }

  private filter(min: GLenum) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /** isHdr를 끄면 화소마다 메모리를 절반만 쓰는 대신 1을 넘는 빛을 못 담는다 */
  target(width: number, height: number, isHdr = this.isHdr): ITarget {
    const gl = this.gl;
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // 8비트에 선형 색을 담으면 어두운 데가 띠로 끊긴다. sRGB로 담으면 GPU가 읽고 쓸 때 바꿔 준다.
    gl.texStorage2D(gl.TEXTURE_2D, 1, isHdr ? gl.RGBA16F : gl.SRGB8_ALPHA8, w, h);
    this.filter(gl.LINEAR);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, framebuffer, width: w, height: h };
  }

  /** 값을 그대로 담는 8비트 두 장 */
  twin(width: number, height: number): ITwinTarget {
    const gl = this.gl;
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    const [texture, second] = [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1].map(slot => {
      const made = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, made);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
      this.filter(gl.LINEAR);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, made, 0);
      return made;
    }) as [WebGLTexture, WebGLTexture];
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    return { texture, second: { texture: second }, framebuffer, width: w, height: h };
  }

  dropTarget(target: ITarget | undefined) {
    if (!target) return;
    if ("second" in target) this.dropTexture((target as ITwinTarget).second);
    this.gl.deleteFramebuffer(target.framebuffer);
    this.gl.deleteTexture(target.texture);
  }

  dropTexture({ texture }: ITexture) {
    this.gl.deleteTexture(texture);
  }

  /** canvas에 그린 그림. 가장자리가 어두워지지 않게 알파를 곱한 채로 올린다 */
  picture(image: HTMLCanvasElement): ITexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(gl.LINEAR_MIPMAP_LINEAR);
    // 접은 아래팔처럼 한쪽으로만 눌린 그림은 이것이 없으면 다른 쪽까지 흐린 단계에서 읽어 잉크 선이 번진다.
    const squeezed = gl.getExtension("EXT_texture_filter_anisotropic");
    if (squeezed) gl.texParameterf(gl.TEXTURE_2D, squeezed.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { texture };
  }

  /** 매 프레임 다시 그리는 canvas. into가 있으면 그 자리에 덮어 올린다. picture와 달리 줄여 볼 때 쓰는 mipmap을 만들지 않는다 */
  repicture(image: HTMLCanvasElement, into?: ITexture): ITexture {
    const gl = this.gl;
    const texture = into?.texture ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.filter(gl.LINEAR);
    return into ?? { texture };
  }

  /** 계산한 값. 실수 배열은 반정밀도로, 바이트 배열은 채널 수에 맞춰 올린다 */
  values({ width, height, data }: ICells<Float32Array | Uint8Array>): ITexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (data instanceof Float32Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.FLOAT, data);
    else if (data.length === width * height) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.filter(gl.LINEAR);
    return { texture };
  }

  /** 버퍼마다 sizes대로 칸을 나눠 차례로 0번 자리부터 붙인다. 매 프레임 바꾸는 값은 버퍼를 따로 둔다 */
  mesh(buffers: { data: Float32Array; sizes: readonly number[]; isDynamic?: boolean }[], indices?: Uint16Array): IOwnMesh {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    let slot = 0;
    const handles = buffers.map(({ data, sizes, isDynamic }) => {
      const handle = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, handle);
      gl.bufferData(gl.ARRAY_BUFFER, data, isDynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      const stride = sizes.reduce((sum, size) => sum + size, 0) * 4;
      let offset = 0;
      for (const size of sizes) {
        gl.enableVertexAttribArray(slot);
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, stride, offset);
        slot += 1;
        offset += size * 4;
      }
      return handle;
    });
    const elements = indices && gl.createBuffer();
    if (elements) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    const [first] = buffers;
    return {
      vao,
      mode: gl.TRIANGLES,
      count: indices?.length ?? first!.data.length / first!.sizes.reduce((sum, size) => sum + size, 0),
      isIndexed: !!indices,
      update: (index, data) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, handles[index]!);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      },
      drop: () => {
        gl.deleteVertexArray(vao);
        for (const handle of handles) gl.deleteBuffer(handle);
        if (elements) gl.deleteBuffer(elements);
      },
    };
  }

  /** target을 비운다. undefined면 화면이다 */
  clear(target: ITarget | undefined) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** target이 undefined면 화면에 그린다. mesh가 없으면 화면을 덮는 삼각형이다 */
  draw(program: IProgram, target: ITarget | undefined, uniforms: TUniforms, { blend = "none", mesh, range = [0, mesh?.count ?? 0] }: { blend?: TBlend; mesh?: IMesh; range?: TRange } = {}) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
    gl.viewport(0, 0, target?.width ?? this.canvas.width, target?.height ?? this.canvas.height);
    gl.useProgram(program.handle);
    this.setUniforms(program, uniforms);
    if (blend === "none") gl.disable(gl.BLEND);
    else {
      gl.enable(gl.BLEND);
      if (blend === "add") gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      else if (blend === "screen") gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
      else if (blend === "over") gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // 색을 곱해서 그늘에도 색조가 남는다. 투명한 자리는 색이 0이라 그대로다.
      else gl.blendFuncSeparate(gl.ZERO, gl.SRC_COLOR, gl.ZERO, gl.ONE);
    }
    gl.bindVertexArray(mesh?.vao ?? this.empty);
    if (!mesh) gl.drawArrays(gl.TRIANGLES, 0, 3);
    else if (mesh.isIndexed) gl.drawElements(mesh.mode, range[1], gl.UNSIGNED_SHORT, range[0] * 2);
    else gl.drawArrays(mesh.mode, ...range);
  }

  /** 다음에 새 컨텍스트를 만들 수 있게 GPU 메모리를 바로 돌려준다 */
  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
