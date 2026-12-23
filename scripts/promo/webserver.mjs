// 빌드한 웹을 내주고 /api는 홍보용 서버로 넘긴다.
// 앱 웹뷰에는 로그인 세션을 밖에서 넣을 방법이 없어서, HTML을 내줄 때 장면을 따라가는 스크립트를 끼운다.

import { createReadStream, existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".ico": "image/x-icon" };

/**
 * 페이지가 뜰 때 지금 장면(scene)을 동기로 받아 온다. 처음 보는 장면이면 세션을 바꾸고 그 주소로 다시 읽는다.
 * 앱은 웹이 뜬 뒤에는 주소만 바꾸고 페이지를 다시 읽지 않아서, 장면이 바뀌었는지 계속 확인해 직접 다시 읽는다.
 * scene.fill이 있으면 placeholder로 찾은 입력칸에 글자를 넣고, scene.clickText가 있으면 그 글자나 aria-label이 든 버튼을 누른다.
 * scene.hold는 그 글자나 aria-label이 든 버튼을 꾹 누른 채로 두고, scene.emit은 앱이 웹에 보내는 이벤트({ type, payload, delay })이고, scene.scrollY가 있으면 그만큼 내려 둔다.
 * 화면에 글자가 보이면 /__promo/ready로 알려서, 막 켠 시뮬레이터처럼 웹이 늦게 뜰 때 빈 화면을 찍지 않게 한다.
 */
const INJECTION = `<script>
(() => {
  const fetchScene = () => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", "/__promo/scene", false);
    xhr.send();
    return JSON.parse(xhr.responseText);
  };
  const scene = fetchScene();
  if (sessionStorage.getItem("promo.scene") !== String(scene.id)) {
    sessionStorage.setItem("promo.scene", String(scene.id));
    if (scene.session) localStorage.setItem("tod.session", JSON.stringify(scene.session));
    else localStorage.removeItem("tod.session");
    localStorage.setItem("tod.theme", "light");
    // 찌르기를 본 시각이 앞 장면이나 지난 실행에서 남아 있으면 새로 넣은 찌르기를 알리지 않는다.
    localStorage.removeItem("tod.pokeSeenAt");
    // 연인 키우기에서 손짓을 알려 주는 말이 장면에 나오지 않게 모두 알려 준 것으로 둔다.
    localStorage.setItem("tod.petHint", "2000-01-01 99");
    location.replace(scene.path);
    return;
  }
  // 알림 권한 창이 화면을 가리지 않게 앱에 알림 등록을 맡기지 않는다. simctl privacy는 알림 권한을 주지 못한다.
  const ready = setInterval(() => {
    const root = document.getElementById("root");
    if (!root || root.innerText.trim().length < 10) return;
    clearInterval(ready);
    // 화면이 다 그려지기 전에 내리면 아직 짧은 페이지라서 끝까지 못 내려간다.
    if (scene.scrollY) setTimeout(() => window.scrollTo(0, scene.scrollY), 800);
    fetch("/__promo/ready?id=" + scene.id).catch(() => {});
  }, 200);
  const style = document.createElement("style");
  // 개발 모드의 남녀 전환 버튼
  style.textContent = ".fixed.right-4.z-40.font-sans { display: none !important; }";
  document.head.append(style);
  // 글자 없이 아이콘만 있는 버튼은 aria-label로 찾는다.
  const findButton = text =>
    [...document.querySelectorAll("button, [role=button]")].find(b => b.textContent.includes(text) || (b.getAttribute("aria-label") ?? "").includes(text));
  // React가 관리하는 입력칸은 value만 바꾸면 무시해서, 원래 setter로 넣고 input 이벤트를 보낸다.
  const fillInput = ({ placeholder, value }) => {
    const input = [...document.querySelectorAll("input, textarea")].find(el => (el.placeholder ?? "").includes(placeholder));
    if (!input) return false;
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.scrollIntoView({ block: "center" });
    return true;
  };
  if (scene.fill || scene.clickText) {
    let tries = 0;
    let filled = !scene.fill;
    const timer = setInterval(() => {
      if (!filled) filled = fillInput(scene.fill);
      const button = filled && scene.clickText ? findButton(scene.clickText) : undefined;
      if (button) button.click();
      const done = filled && (!scene.clickText || button);
      if (done || ++tries > 50) clearInterval(timer);
    }, 200);
  }
  // 꾹 누르기는 누름 이벤트만 보내고 떼지 않는다. 같은 이름의 버튼이 여럿이면 나중에 뜬 팝업 안의 것을 누른다.
  if (scene.hold) {
    let tries = 0;
    const holdTimer = setInterval(() => {
      const matches = [...document.querySelectorAll("button, [role=button]")].filter(b => (b.getAttribute("aria-label") ?? b.textContent).includes(scene.hold));
      const target = matches.length > (scene.clickText ? 1 : 0) ? matches.at(-1) : undefined;
      if (target) {
        clearInterval(holdTimer);
        setTimeout(() => target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1, isPrimary: true, pointerType: "touch" })), 600);
      } else if (++tries > 50) clearInterval(holdTimer);
    }, 200);
  }
  // 네이티브 지도 마커처럼 웹에 없는 것을 누른 효과는 앱이 보내는 이벤트를 그대로 흉내 낸다.
  if (scene.emit) {
    const emitWhenReady = setInterval(() => {
      if (!window.todNative) return;
      clearInterval(emitWhenReady);
      setTimeout(() => window.todNative.emit(scene.emit.type, scene.emit.payload), scene.emit.delay ?? 2500);
    }, 200);
  }
  setInterval(() => {
    fetch("/__promo/scene").then(r => r.json()).then(next => {
      if (String(next.id) !== String(scene.id)) location.reload();
    }, () => {});
  }, 500);
})();
</script>`;

/**
 * getScene()은 { id, session, path, clickText, fill, hold, emit, scrollY }를 돌려준다. id가 바뀌면 앱 화면이 그 장면으로 바뀐다.
 * getScene()이 던지면 직전 장면을 내준다. 장면을 파일에서 읽을 때 쓰는 중인 파일을 만나도 서버가 죽지 않는다.
 * 돌려주는 서버의 readyScene()은 앱이 마지막으로 그렸다고 알린 장면의 id다.
 */
export const startWebServer = ({ root, port, apiPort, getScene }) =>
  new Promise(resolve => {
    let readyScene = -1;
    let lastScene = { id: -1, session: null, path: "/" };
    const server = http.createServer(async (req, res) => {
      if (req.url.startsWith("/__promo/ready")) {
        readyScene = Number(new URL(req.url, "http://x").searchParams.get("id"));
        res.writeHead(204);
        res.end();
        return;
      }
      if (req.url === "/__promo/scene") {
        res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
        try {
          lastScene = getScene();
        } catch {}
        res.end(JSON.stringify(lastScene));
        return;
      }
      if (req.url.startsWith("/api/")) {
        const upstream = http.request({ host: "localhost", port: apiPort, path: req.url, method: req.method, headers: req.headers }, up => {
          res.writeHead(up.statusCode, up.headers);
          up.pipe(res);
        });
        upstream.on("error", error => {
          res.writeHead(502);
          res.end(String(error));
        });
        req.pipe(upstream);
        return;
      }
      const pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const file = path.join(root, pathname);
      if (file.startsWith(root) && existsSync(file) && statSync(file).isFile() && !file.endsWith(".html")) {
        res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
        createReadStream(file).pipe(res);
        return;
      }
      // 끝나고 작업 폴더를 지운 뒤에도 앱이 페이지를 다시 달라고 할 수 있다. 그때 던지면 스크립트가 오류로 끝난다.
      const html = await readFile(path.join(root, "index.html"), "utf8").catch(() => undefined);
      if (html === undefined) {
        res.writeHead(503);
        res.end();
        return;
      }
      res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-store" });
      res.end(html.replace("<head>", `<head>${INJECTION}`));
    });
    server.listen(port, () => resolve(Object.assign(server, { readyScene: () => readyScene })));
  });
