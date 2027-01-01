import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DRAFTS, HERE, WEB } from "./paths.mjs";

const PET = path.join(WEB, "src/features/pet");
const PET_ALIAS = "@/features/pet/";
const CODE = /\.[jt]sx?$/;

const isFile = file => existsSync(file) && statSync(file).isFile();

export const draftNames = () => (existsSync(DRAFTS) ? readdirSync(DRAFTS).filter(name => statSync(path.join(DRAFTS, name)).isDirectory()) : []);

/** 시안 폴더와, 그 시안이 draft.json의 extends로 바탕 삼은 시안들의 폴더. 앞에 있는 폴더의 파일을 먼저 쓴다 */
const foldersOf = draft => {
  const folders = [];
  for (let name = draft; name; ) {
    const folder = path.join(DRAFTS, name);
    if (!draftNames().includes(name)) throw new Error(`${folder} 폴더가 없어요`);
    if (folders.includes(folder)) throw new Error(`${draft} 시안의 extends가 돌고 돌아요`);
    folders.push(folder);
    const about = path.join(folder, "draft.json");
    name = isFile(about) ? JSON.parse(readFileSync(about, "utf8")).extends : undefined;
  }
  return folders;
};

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
    const folders = foldersOf(draft);
    const ownOf = file => folders.flatMap(folder => [file, ...[".ts", ".tsx", ".js"].map(end => file + end)].map(each => path.join(folder, each))).find(isFile);
    const [bare] = source.split("?");
    // 시안 파일은 features/pet의 제자리에 있는 것처럼 다른 파일을 부른다.
    const asked = importer?.split("?")[0];
    const home = folders.find(folder => asked?.startsWith(folder + path.sep));
    const from = home ? asked.replace(home + path.sep, PET + path.sep) : asked;
    const wanted = bare.startsWith(".") && from ? path.resolve(path.dirname(from), bare) : bare.startsWith(PET_ALIAS) ? path.join(PET, bare.slice(PET_ALIAS.length)) : undefined;
    if (wanted?.startsWith(PET + path.sep)) {
      const found = ownOf(path.relative(PET, wanted));
      if (found) return `${found}?draft=${draft}`;
    }
    const resolved = await this.resolve(bare, from, { skipSelf: true });
    if (!resolved) return null;
    const file = resolved.id.split("?")[0];
    if (!file.startsWith(PET + path.sep) || !CODE.test(file)) return resolved;
    return `${ownOf(path.relative(PET, file)) ?? file}?draft=${draft}`;
  },
});

const labelOf = name => {
  const about = path.join(DRAFTS, name, "draft.json");
  return (isFile(about) && JSON.parse(readFileSync(about, "utf8")).label) || name;
};

const HTML = entry => `<!doctype html>
<html lang="ko">
  <head><meta charset="utf-8"><link rel="icon" href="data:,"><title>그림 갤러리</title></head>
  <body>
    <script type="application/json" id="drafts">${JSON.stringify(draftNames())}</script>
    <script type="application/json" id="draft-labels">${JSON.stringify(Object.fromEntries(draftNames().map(name => [name, labelOf(name)])))}</script>
    <script type="module" src="/@fs${path.join(HERE, "page", entry)}"></script>
  </body>
</html>`;

const galleryPage = entry => ({
  name: "gallery-page",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (new URL(req.url, "http://x").pathname !== "/gallery") return next();
      try {
        const html = await server.transformIndexHtml(req.url, HTML(entry));
        res.setHeader("content-type", "text/html; charset=utf-8");
        res.end(html);
      } catch (error) {
        next(error);
      }
    });
  },
});

/**
 * isLive면 파일을 고칠 때마다 화면이 새로 고쳐진다. 찍을 때는 도중에 새로 고쳐지지 않게 끈다.
 * web에 다른 체크아웃의 apps/web을 주면 이 폴더의 화면(entry)이 그 체크아웃의 코드를 돌린다
 */
export const startGallery = async ({ isLive, web = WEB, entry = "main.ts" }) => {
  const { createServer } = await import(pathToFileURL(createRequire(path.join(web, "package.json")).resolve("vite")).href);
  const server = await createServer({
    root: web,
    configFile: path.join(web, "vite.config.ts"),
    // 개발 서버와 캐시를 같이 쓰면 서로의 묶음을 지운다.
    cacheDir: path.join(web, "node_modules/.vite-gallery"),
    plugins: [draftOverlay(), galleryPage(entry)],
    // 쓸 패키지를 뒤늦게 찾으면 묶음을 다시 만들면서 화면을 새로 고친다.
    optimizeDeps: { noDiscovery: true, include: ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom"] },
    server: { port: 5270, host: "localhost", fs: { strict: web === WEB }, ...(isLive ? {} : { hmr: false, watch: null }) },
    logLevel: "error",
  });
  await server.listen();
  return { url: `http://localhost:${server.httpServer.address().port}/gallery`, close: () => server.close() };
};
