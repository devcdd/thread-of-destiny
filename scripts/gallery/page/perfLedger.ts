/** canvas와 텍스처가 차지하는 메모리와, 프레임마다 GPU에 보내는 명령의 수를 센다 */

const BYTES: Record<number, number> = {
  [WebGL2RenderingContext.RGBA16F]: 8,
  [WebGL2RenderingContext.R8]: 1,
};

/** 장면을 열기 전에 불러야 한다. 돌려주는 함수는 지금 남아 있는 canvas와 텍스처의 크기(MB)를 준다 */
export const startLedger = () => {
  const canvases: WeakRef<HTMLCanvasElement>[] = [];
  const create = document.createElement.bind(document);
  document.createElement = ((tag: string, options?: ElementCreationOptions) => {
    const made = create(tag, options);
    if (made instanceof HTMLCanvasElement) canvases.push(new WeakRef(made));
    return made;
  }) as typeof document.createElement;

  const textures = new Map<WebGLTexture, number>();
  const bound = new WeakMap<WebGL2RenderingContext, WebGLTexture | null>();
  const proto = WebGL2RenderingContext.prototype;
  const { bindTexture, texStorage2D, texImage2D, deleteTexture } = proto;
  const note = (gl: WebGL2RenderingContext, bytes: number) => {
    const texture = bound.get(gl);
    if (texture) textures.set(texture, bytes);
  };
  proto.bindTexture = function (target, texture) {
    bound.set(this, texture);
    bindTexture.call(this, target, texture);
  };
  proto.texStorage2D = function (target, levels, format, width, height) {
    note(this, width * height * (BYTES[format] ?? 4));
    texStorage2D.call(this, target, levels, format, width, height);
  };
  proto.texImage2D = function (this: WebGL2RenderingContext, ...args: unknown[]) {
    const [, , format] = args as number[];
    const source = args[5] as HTMLCanvasElement | undefined;
    // canvas를 올린 그림은 줄여 볼 때 쓰는 단계까지 3분의 1을 더 쓴다.
    const [width, height, more] = args.length === 6 ? [source!.width, source!.height, 4 / 3] : [args[3] as number, args[4] as number, 1];
    note(this, width * height * (BYTES[format!] ?? 4) * more);
    (texImage2D as (...all: unknown[]) => void).apply(this, args);
  } as typeof proto.texImage2D;
  proto.deleteTexture = function (texture) {
    if (texture) textures.delete(texture);
    deleteTexture.call(this, texture);
  };
  const MB = 1024 * 1024;
  return () => {
    const live = canvases.flatMap(ref => ref.deref() ?? []);
    return {
      canvases: live.filter(({ width, height }) => width * height > 1).length,
      canvasMb: live.reduce((sum, { width, height }) => sum + width * height * 4, 0) / MB,
      textures: textures.size,
      textureMb: [...textures.values()].reduce((sum, bytes) => sum + bytes, 0) / MB,
    };
  };
};

/** work를 하는 동안 부른 canvas와 WebGL 명령을 프레임마다 몇 번인지로 센다 */
export const countDraws = async (work: () => Promise<unknown>, frames: number) => {
  const counts: Record<string, number> = {};
  const undo: (() => void)[] = [];
  for (const proto of [WebGL2RenderingContext.prototype, CanvasRenderingContext2D.prototype] as unknown as Record<string, unknown>[])
    for (const name of Object.getOwnPropertyNames(proto)) {
      const own = Object.getOwnPropertyDescriptor(proto, name)!;
      if (typeof own.value !== "function" || name === "constructor") continue;
      const original = own.value as (...args: unknown[]) => unknown;
      proto[name] = function (this: unknown, ...args: unknown[]) {
        counts[name] = (counts[name] ?? 0) + 1;
        return original.apply(this, args);
      };
      undo.push(() => (proto[name] = original));
    }
  await work();
  for (const back of undo) back();
  return Object.fromEntries(Object.entries(counts).map(([name, count]) => [name, +(count / frames).toFixed(1)] as const).sort(([, a], [, b]) => b - a));
};
