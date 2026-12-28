export interface ITexture {
  texture: WebGLTexture;
  /** gl.TEXTURE_2D나 gl.TEXTURE_3D */
  kind: GLenum;
}

export interface ITarget extends ITexture {
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
  /** 픽셀을 여러 번 나눠 칠해 가장자리를 다듬는 버퍼. 있으면 여기에 그리고 resolve로 텍스처에 옮긴다 */
  multisample?: WebGLFramebuffer;
  buffers: readonly WebGLRenderbuffer[];
}

export type TUniforms = Record<string, number | readonly number[] | Float32Array | ITexture>;

export interface IProgram {
  handle: WebGLProgram;
  uniforms: Map<string, { location: WebGLUniformLocation; type: GLenum; isArray: boolean; unit: number }>;
}

export interface IMesh {
  vao: WebGLVertexArrayObject;
  mode: GLenum;
  count: number;
  /** 0이면 인스턴스 없이 한 번 그린다 */
  instances: number;
  isIndexed: boolean;
}

/** under는 이미 그려진 것 뒤에 깔고, behind는 새로 그리는 것이 통과시키는 만큼만 뒤를 남긴다 */
export type TBlend = "none" | "add" | "over" | "under" | "behind";

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
`;

/** 버퍼 없이 꼭짓점 번호만으로 화면을 덮는 삼각형 하나를 그린다 */
export const SCREEN_VERTEX = `out vec2 v_uv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v_uv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/** WebGL2로 장면을 그리는 도우미. 셰이더와 버퍼를 만들고, 끝나면 한꺼번에 버린다 */
export class Gpu {
  readonly gl: WebGL2RenderingContext;
  private readonly programs: IProgram[] = [];
  private readonly empty: WebGLVertexArrayObject;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    // 밝기가 1을 넘는 빛을 담지 못하면 번지는 빛이 사라져서 장면이 죽는다. GPU 없이 도는 기기도 함께 걸러진다.
    if (!gl || !(gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("WebGL2로 그릴 수 없는 기기예요");
    this.gl = gl;
    this.empty = gl.createVertexArray();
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

  /** 셰이더가 다 만들어질 때까지 화면을 멈추지 않고 기다린다 */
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
    gl.useProgram(handle);
    const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
    for (let index = 0; index < count; index += 1) {
      const { name, type } = gl.getActiveUniform(handle, index)!;
      const location = gl.getUniformLocation(handle, name);
      if (!location) continue;
      const isSampler = type === gl.SAMPLER_2D || type === gl.SAMPLER_3D;
      uniforms.set(name.replace("[0]", ""), { location, type, isArray: name.endsWith("[0]"), unit });
      // 2차원과 3차원 샘플러가 같은 자리를 가리키면 그리기가 통째로 실패해서, 값을 넣기 전에 자리부터 나눠 둔다.
      if (isSampler) gl.uniform1i(location, unit++);
    }
  }

  private setUniforms(program: IProgram, values: TUniforms) {
    const gl = this.gl;
    for (const [name, value] of Object.entries(values)) {
      const uniform = program.uniforms.get(name);
      if (!uniform) continue;
      const { location, type, isArray, unit } = uniform;
      if (typeof value === "number") {
        if (type === gl.INT) gl.uniform1i(location, value);
        else gl.uniform1f(location, value);
      } else if ("texture" in value) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(value.kind, value.texture);
      } else if (type === gl.FLOAT_VEC2) gl.uniform2fv(location, value);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(location, value);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(location, value);
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(location, false, value);
      else if (isArray) gl.uniform1fv(location, value);
    }
  }

  /** 색과 투명도를 담는 텍스처. levels를 주면 작게 줄인 단계까지 자리를 잡는다 */
  target(width: number, height: number, { samples = 0, hasDepth = false, levels = 1 }: { samples?: number; hasDepth?: boolean; levels?: number } = {}): ITarget {
    const gl = this.gl;
    const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
    const format = gl.RGBA16F;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    this.filter(gl.TEXTURE_2D, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const buffers: WebGLRenderbuffer[] = [];
    const made: ITarget = { texture, kind: gl.TEXTURE_2D, framebuffer, width: w, height: h, buffers };
    const most = (gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) as Int32Array | null)?.[0] ?? 0;
    const count = Math.min(samples, most);
    const attach = (attachment: GLenum, kind: GLenum) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, count, kind, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
      buffers.push(buffer);
    };
    if (count > 0) {
      made.multisample = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, made.multisample);
      attach(gl.COLOR_ATTACHMENT0, format);
    }
    if (hasDepth) attach(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24);
    // 기기가 이 조합을 받지 않으면 오류 없이 검은 화면만 나온다. 던져서 효과를 띄우지 않게 한다.
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error("이 기기에서 쓸 수 없는 버퍼예요");
    return made;
  }

  drop(target: ITarget | undefined) {
    if (!target) return;
    const gl = this.gl;
    gl.deleteFramebuffer(target.framebuffer);
    gl.deleteTexture(target.texture);
    if (target.multisample) gl.deleteFramebuffer(target.multisample);
    target.buffers.forEach(buffer => gl.deleteRenderbuffer(buffer));
  }

  private filter(kind: GLenum, min: GLenum, wrap: GLenum) {
    const gl = this.gl;
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap);
    if (kind === gl.TEXTURE_3D) gl.texParameteri(kind, gl.TEXTURE_WRAP_R, wrap);
  }

  /** 투명한 곳이 있는 그림은 isPremultiplied를 켜야 가장자리가 검게 비치지 않는다 */
  imageTexture(image: ImageBitmap | HTMLCanvasElement, isPremultiplied = false): ITexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, isPremultiplied);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.filter(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.CLAMP_TO_EDGE);
    return { texture, kind: gl.TEXTURE_2D };
  }

  /** 이어 붙여도 이음매가 없는 3차원 무늬를 한 겹씩 그려서 만든다. program은 u_depth(0~1)를 받는다 */
  volume(program: IProgram, size: number): ITexture {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.texStorage3D(gl.TEXTURE_3D, Math.log2(size) + 1, gl.RGBA8, size, size, size);
    this.filter(gl.TEXTURE_3D, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    for (let layer = 0; layer < size; layer += 1) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, layer);
      this.run(program, { u_depth: (layer + 0.5) / size }, framebuffer, size, size, "none");
    }
    gl.deleteFramebuffer(framebuffer);
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.generateMipmap(gl.TEXTURE_3D);
    return { texture, kind: gl.TEXTURE_3D };
  }

  /** 꼭짓점 값 묶음. layout은 [자리 번호, 값 개수] 순서이고 instanced는 인스턴스마다 하나씩 읽는다 */
  mesh({
    mode,
    vertices,
    layout = [],
    indices,
    instanced,
    instancedLayout = [],
    count,
    isDynamic = false,
  }: {
    mode?: GLenum;
    vertices?: Float32Array;
    layout?: readonly (readonly [number, number])[];
    indices?: Uint16Array;
    instanced?: Float32Array;
    instancedLayout?: readonly (readonly [number, number])[];
    count?: number;
    isDynamic?: boolean;
  }): IMesh & { update: (data: Float32Array) => void } {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const attach = (data: Float32Array, items: readonly (readonly [number, number])[], divisor: number, usage: GLenum) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      const stride = items.reduce((sum, [, size]) => sum + size, 0);
      let offset = 0;
      for (const [location, size] of items) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4);
        gl.vertexAttribDivisor(location, divisor);
        offset += size;
      }
      return { buffer, stride };
    };
    const base = vertices && attach(vertices, layout, 0, isDynamic && !instanced ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    const each = instanced && attach(instanced, instancedLayout, 1, isDynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    if (indices) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    const dynamic = each ?? base;
    return {
      vao,
      mode: mode ?? gl.TRIANGLES,
      count: count ?? indices?.length ?? (vertices && base ? vertices.length / base.stride : 0),
      instances: instanced && each ? instanced.length / each.stride : 0,
      isIndexed: Boolean(indices),
      update: data => {
        gl.bindBuffer(gl.ARRAY_BUFFER, dynamic!.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      },
    };
  }

  /** target을 비우고 그리기 시작한다. undefined면 화면에 그린다 */
  clear(target: ITarget | undefined, hasDepth = false) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.multisample ?? target?.framebuffer ?? null);
    gl.clearColor(0, 0, 0, 0);
    if (hasDepth) gl.depthMask(true);
    gl.clear(hasDepth ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.COLOR_BUFFER_BIT);
  }

  draw(program: IProgram, target: ITarget | undefined, uniforms: TUniforms, { blend = "none", mesh, hasDepth = false }: { blend?: TBlend; mesh?: IMesh; hasDepth?: boolean } = {}) {
    const framebuffer = target?.multisample ?? target?.framebuffer ?? null;
    this.run(program, uniforms, framebuffer, target?.width ?? this.canvas.width, target?.height ?? this.canvas.height, blend, mesh, hasDepth);
  }

  private run(program: IProgram, uniforms: TUniforms, framebuffer: WebGLFramebuffer | null, width: number, height: number, blend: TBlend, mesh?: IMesh, hasDepth = false) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program.handle);
    this.setUniforms(program, uniforms);
    if (blend === "none") gl.disable(gl.BLEND);
    else {
      gl.enable(gl.BLEND);
      if (blend === "add") gl.blendFunc(gl.ONE, gl.ONE);
      else if (blend === "over") gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else if (blend === "under") gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      else gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE);
    }
    if (hasDepth) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
    if (!mesh) {
      gl.bindVertexArray(this.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    gl.bindVertexArray(mesh.vao);
    if (mesh.isIndexed) {
      if (mesh.instances > 0) gl.drawElementsInstanced(mesh.mode, mesh.count, gl.UNSIGNED_SHORT, 0, mesh.instances);
      else gl.drawElements(mesh.mode, mesh.count, gl.UNSIGNED_SHORT, 0);
    } else if (mesh.instances > 0) gl.drawArraysInstanced(mesh.mode, 0, mesh.count, mesh.instances);
    else gl.drawArrays(mesh.mode, 0, mesh.count);
  }

  /** 다 그린 것을 읽을 수 있는 텍스처로 옮긴다. 다시 쓰지 않을 버퍼는 버려서 GPU가 메모리에 되쓰지 않게 한다 */
  resolve({ multisample, framebuffer, width, height }: ITarget) {
    const gl = this.gl;
    if (!multisample) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
      return;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, multisample);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, framebuffer);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }

  mipmap({ texture }: ITexture) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /** 시킨 그리기가 다 끝날 때까지 멈춰 있는다. 픽셀을 읽어야 브라우저가 정말로 기다린다 */
  finish() {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** 다음 효과가 새 컨텍스트를 만들 수 있게 GPU 메모리를 바로 돌려준다 */
  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
