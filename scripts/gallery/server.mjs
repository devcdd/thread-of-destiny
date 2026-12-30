import { existsSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DRAFTS, HERE, WEB } from "./paths.mjs";

const PET = path.join(WEB, "src/features/pet");
const PET_ALIAS = "@/features/pet/";
const CODE = /\.[jt]sx?$/;

const isFile = file => existsSync(file) && statSync(file).isFile();

export const draftNames = () => (existsSync(DRAFTS) ? readdirSync(DRAFTS).filter(name => statSync(path.join(DRAFTS, name)).isDirectory()) : []);

/**
 * `?draft=<이름>`이 붙은 모듈과 그 모듈이 불러오는 features/pet의 코드를 통째로 한 벌 더 만든다.
 * drafts/<이름>에 같은 경로의 파일이 있으면 그 파일로 바꿔 끼워서, 한 화면에서 지금 그림과 시안을 같이 그린다
 */
const draftOverlay = () => ({
  name: "gallery-drafts",
  enforce: "pre",
  async resolveId(source, importer) {
    const queryOf = id => new URLSearchParams(id?.split("?")[1] ?? "").get("draft");
    const draft = queryOf(source) ?? queryOf(importer);
    if (!draft) return null;
    const folder = path.join(DRAFTS, draft);
    if (!draftNames().includes(draft)) throw new Error(`${folder} 폴더가 없어요`);
    const [bare] = source.split("?");
    // 시안 파일은 features/pet의 제자리에 있는 것처럼 다른 파일을 부른다.
    const from = importer?.split("?")[0].replace(folder + path.sep, PET + path.sep);
    const wanted = bare.startsWith(".") && from ? path.resolve(path.dirname(from), bare) : bare.startsWith(PET_ALIAS) ? path.join(PET, bare.slice(PET_ALIAS.length)) : undefined;
    if (wanted?.startsWith(PET + path.sep)) {
      const own = path.join(folder, path.relative(PET, wanted));
      const found = [own, ...[".ts", ".tsx", ".js"].map(end => own + end)].find(isFile);
      if (found) return `${found}?draft=${draft}`;
    }
    const resolved = await this.resolve(bare, from, { skipSelf: true });
    if (!resolved) return null;
    const file = resolved.id.split("?")[0];
    if (!file.startsWith(PET + path.sep) || !CODE.test(file)) return resolved;
    const own = path.join(folder, path.relative(PET, file));
    return `${isFile(own) ? own : file}?draft=${draft}`;
  },
});

const HTML = () => `<!doctype html>
<html lang="ko">
  <head><meta charset="utf-8"><link rel="icon" href="data:,"><title>그림 갤러리</title></head>
  <body>
    <script type="application/json" id="drafts">${JSON.stringify(draftNames())}</script>
    <script type="module" src="/@fs${path.join(HERE, "page/main.ts")}"></script>
  </body>
</html>`;

const galleryPage = () => ({
  name: "gallery-page",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (new URL(req.url, "http://x").pathname !== "/gallery") return next();
      try {
        const html = await server.transformIndexHtml(req.url, HTML());
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(html);
      } catch (error) {
        next(error);
      }
    });
  },
});

/** isLive면 파일을 고칠 때마다 화면이 새로 고쳐진다. 찍을 때는 도중에 새로 고쳐지지 않게 끈다 */
export const startGallery = async ({ isLive }) => {
  const { createServer } = await import(pathToFileURL(createRequire(path.join(WEB, "package.json")).resolve("vite")).href);
  const server = await createServer({
    root: WEB,
    configFile: path.join(WEB, "vite.config.ts"),
    // 개발 서버와 캐시를 같이 쓰면 서로의 묶음을 지운다.
    cacheDir: path.join(WEB, "node_modules/.vite-gallery"),
    plugins: [draftOverlay(), galleryPage()],
    // 쓸 패키지를 뒤늦게 찾으면 묶음을 다시 만들면서 화면을 새로 고친다.
    optimizeDeps: { noDiscovery: true, include: ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom"] },
    server: { port: 5270, host: "localhost", ...(isLive ? {} : { hmr: false, watch: null }) },
    logLevel: "error",
  });
  await server.listen();
  return { url: `http://localhost:${server.httpServer.address().port}/gallery`, close: () => server.close() };
};
