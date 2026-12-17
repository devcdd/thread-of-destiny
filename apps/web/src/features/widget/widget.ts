import { issueWidgetToken, revokeWidgetToken } from "./api";
import { nativeApp } from "@/shared/lib/nativeApp";

// 홈 화면 위젯은 웹뷰의 로그인 정보를 못 읽는다. 그래서 위젯만 쓰는 토큰을 따로 받아 앱에 넘긴다.
// 로그아웃할 때 서버에서 지우려고 누구의 토큰인지와 함께 여기에도 적어 둔다.
const TOKEN_KEY = "tod.widgetToken";

interface ISavedToken {
  userId: string;
  token: string;
}

const savedToken = (): ISavedToken | undefined => {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    return raw ? (JSON.parse(raw) as ISavedToken) : undefined;
  } catch {
    return undefined;
  }
};

const saveToken = (saved: ISavedToken | undefined) => {
  try {
    if (saved) localStorage.setItem(TOKEN_KEY, JSON.stringify(saved));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // 저장소를 못 쓰면 로그아웃할 때 서버의 토큰을 못 지운다. 토큰은 사람마다 최근 몇 개만 남아서 그대로 둔다.
  }
};

/**
 * 앱이 이 사람의 위젯 토큰을 갖고 있게 한다. 앱이 가진 그림의 key를 돌려주고, 위젯을 모르는 앱이나 브라우저면 undefined다.
 * 위젯이 토큰을 거절당하면 앱에서 지워 두므로, 다음에 앱을 열 때 여기서 새로 받는다
 */
export const syncWidgetSession = async (userId: string) => {
  const state = await nativeApp.widgetState();
  if (!state) return undefined;
  const saved = savedToken();
  if (state.hasToken && saved?.userId === userId) return state.assetsKey;
  if (saved) void revokeWidgetToken(saved.token).catch(() => undefined);
  const { token } = await issueWidgetToken();
  saveToken({ userId, token });
  await nativeApp.setWidgetSession(token);
  return "";
};

/** 로그아웃할 때 부른다. 위젯에 앞사람의 것이 남지 않게 토큰과 그림을 지운다 */
export const clearWidget = async () => {
  const saved = savedToken();
  saveToken(undefined);
  if (saved) await revokeWidgetToken(saved.token).catch(() => undefined);
  const state = await nativeApp.widgetState().catch(() => undefined);
  if (state?.hasToken) await nativeApp.setWidgetSession(null).catch(() => undefined);
};
