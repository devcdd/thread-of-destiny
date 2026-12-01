import { useEffect, useState } from "react";
import { reloadIfUpdated } from "./appVersion";

// 화면을 주소로 나눠서, 앱의 자체 탭바도 같은 주소를 열어 화면을 바꿀 수 있게 한다.
// 화면이 몇 개 안 돼서 라우터 라이브러리 없이 history API만 쓴다.

export type TRoute =
  | { name: "diary"; day?: string }
  | { name: "decide"; archived: boolean }
  | { name: "decide-new" }
  | { name: "question"; id: string }
  | { name: "question-chat"; id: string }
  | { name: "kakao-callback" }
  | { name: "invite" }
  | { name: "patch-notes" };

/** path에 쿼리스트링이 붙어 있어도 된다. 일상 기록은 ?day=YYYY-MM-DD로 날짜를, 질문 목록은 ?view=archived로 보관함을 받는다 */
export const parseRoute = (url: string): TRoute => {
  const [path = "", search = ""] = url.split("?");
  if (path === "/decide" || path === "/decide/") return { name: "decide", archived: new URLSearchParams(search).get("view") === "archived" };
  if (path === "/decide/new") return { name: "decide-new" };
  if (path === "/auth/kakao") return { name: "kakao-callback" };
  if (path === "/invite") return { name: "invite" };
  if (path === "/patch-notes") return { name: "patch-notes" };
  const match = /^\/decide\/([0-9a-f-]{36})(\/chat)?\/?$/.exec(path);
  if (match) return match[2] ? { name: "question-chat", id: match[1]! } : { name: "question", id: match[1]! };
  const day = new URLSearchParams(search).get("day");
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? { name: "diary", day } : { name: "diary" };
};

const listeners = new Set<() => void>();

/** 쿼리스트링까지 붙여 넘길 수 있다(예: /invite?code=…) */
export const navigate = (path: string, { replace = false } = {}) => {
  if (path === location.pathname + location.search) return;
  if (reloadIfUpdated(path)) return;
  if (replace) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  listeners.forEach(listener => listener());
};

export const useRoute = () => {
  const [path, setPath] = useState(location.pathname + location.search);
  useEffect(() => {
    const update = () => setPath(location.pathname + location.search);
    listeners.add(update);
    window.addEventListener("popstate", update);
    return () => {
      listeners.delete(update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return parseRoute(path);
};
