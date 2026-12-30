import { useState } from "react";
import { storage } from "@/shared/lib/storage";

/** 저장해 둘 수 있는 요청 글의 수 */
export const SCAN_SCRIPTS_MAX = 10;

const keyOf = (userId: string) => `tod.scanScripts.${userId}`;

export const readScanScripts = (userId: string): string[] => {
  const stored = storage.getJson<unknown>(keyOf(userId));
  return Array.isArray(stored) ? stored.filter((script): script is string => typeof script === "string" && script !== "").slice(0, SCAN_SCRIPTS_MAX) : [];
};

/** 새로 저장한 글이 앞에 온다. 비었거나 이미 있거나 자리가 없으면 그대로 돌려준다 */
export const addScanScript = (scripts: string[], script: string): string[] => {
  const text = script.trim();
  return !text || scripts.includes(text) || scripts.length >= SCAN_SCRIPTS_MAX ? scripts : [text, ...scripts];
};

/** 탈퇴하거나 상대와 연결이 끊겼을 때 이 기기에서 지운다. 요청 글에는 상대 이름이 들어가기 쉽다 */
export const clearScanScripts = (userId: string) => storage.remove(keyOf(userId));

/** 사진으로 일정 등록에 저장해 둔 요청 글. 서버에 남기지 않기로 한 글이라 이 기기에만 두고, 같은 기기를 쓰는 다른 사람에게 보이지 않게 사람마다 나눈다 */
export const useScanScripts = (userId: string) => {
  const [scripts, setScripts] = useState(() => readScanScripts(userId));
  const update = (next: string[]) => {
    storage.setJson(keyOf(userId), next);
    // 저장을 막은 브라우저에서 저장한 것처럼 보이지 않게, 실제로 남은 것을 다시 읽는다.
    const kept = readScanScripts(userId);
    setScripts(kept);
    return kept;
  };
  return {
    scripts,
    /** 기기에 남았으면 true */
    save: (script: string) => update(addScanScript(scripts, script)).includes(script.trim()),
    forget: (script: string) => void update(scripts.filter(other => other !== script)),
  };
};
