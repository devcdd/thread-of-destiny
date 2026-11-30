import { useEffect, useState } from "react";

// 화면을 주소로 나눠서, 앱의 자체 탭바도 같은 주소를 열어 화면을 바꿀 수 있게 한다.
// 화면이 몇 개 안 돼서 라우터 라이브러리 없이 history API만 쓴다.

export type TRoute =
  | { name: "diary" }
  | { name: "decide" }
  | { name: "decide-new" }
  | { name: "question"; id: string }
  | { name: "question-chat"; id: string }
  | { name: "kakao-callback" }
  | { name: "invite" };

export const parseRoute = (path: string): TRoute => {
  if (path === "/decide" || path === "/decide/") return { name: "decide" };
  if (path === "/decide/new") return { name: "decide-new" };
  if (path === "/auth/kakao") return { name: "kakao-callback" };
  if (path === "/invite") return { name: "invite" };
  const match = /^\/decide\/([0-9a-f-]{36})(\/chat)?\/?$/.exec(path);
  if (match) return match[2] ? { name: "question-chat", id: match[1]! } : { name: "question", id: match[1]! };
  return { name: "diary" };
};

const listeners = new Set<() => void>();

/** 쿼리스트링까지 붙여 넘길 수 있다(예: /invite?code=…) */
export const navigate = (path: string, { replace = false } = {}) => {
  if (path === location.pathname + location.search) return;
  if (replace) history.replaceState(null, "", path);
  else history.pushState(null, "", path);
  listeners.forEach(listener => listener());
};

export const useRoute = () => {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    listeners.add(update);
    window.addEventListener("popstate", update);
    return () => {
      listeners.delete(update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return parseRoute(path);
};
