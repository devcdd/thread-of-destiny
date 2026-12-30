import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
export const WEB = path.join(REPO, "apps/web");
export const DRAFTS = path.join(HERE, "drafts");

export const git = (...args) => execFileSync("git", args, { cwd: REPO, encoding: "utf8" }).trim();

/** 워크트리를 지워도 찍어 둔 그림이 남고 다른 워크트리와 견줄 수 있게, 어디서 찍든 main 체크아웃의 dist에 둔다 */
const SHOTS = path.join(path.dirname(git("rev-parse", "--path-format=absolute", "--git-common-dir")), "dist/gallery");

/** 이름이면 SHOTS 아래 폴더고, 경로를 주면 그대로 쓴다 */
export const shotsOf = name => (name.includes("/") ? path.resolve(name) : path.join(SHOTS, name));
