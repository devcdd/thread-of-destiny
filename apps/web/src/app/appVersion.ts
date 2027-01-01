import { isTextField } from "@/shared/lib/keyboard";

// 배포가 바뀌었는지 보고 화면을 새로 불러온다. 앱 웹뷰는 며칠씩 켜 둔 채로 쓰여서 새 배포가 늦게 반영된다.
// 입력하던 글이 날아가지 않게, 새 버전을 알아채도 쓰던 것이 없을 때 앱으로 돌아오거나 화면을 옮길 때만 새로 불러온다.

const CURRENT = import.meta.env.VITE_APP_VERSION as string | undefined;
const CHECK_INTERVAL_MS = 5 * 60 * 1000;
/** 연결이 바뀐 직후에는 요청이 실패하지도 않고 멈춰 있다. 이만큼 답이 없으면 닿지 않는 것으로 본다 */
const VERSION_TIMEOUT_MS = 5000;

let hasUpdate = false;

const fetchVersion = async () => {
  try {
    const response = await fetch("/version.json", { cache: "no-store", signal: AbortSignal.timeout(VERSION_TIMEOUT_MS) });
    if (!response.ok) return undefined;
    const { version } = (await response.json()) as { version?: string };
    return version;
  } catch {
    return undefined;
  }
};

const check = async () => {
  const latest = await fetchVersion();
  if (latest && CURRENT && latest !== CURRENT) hasUpdate = true;
};

const RELOADED_KEY = "tod.reloadedFor";

/** 이 버전 때문에 새로 불러오는 것이 처음인지. 저장소를 못 쓰면 끝없이 새로 불러올 수 있어서 처음이 아닌 것으로 본다 */
const isFirstReloadFor = (version: string) => {
  try {
    if (sessionStorage.getItem(RELOADED_KEY) === version) return false;
    sessionStorage.setItem(RELOADED_KEY, version);
    return true;
  } catch {
    return false;
  }
};

/**
 * 따로 받는 화면의 파일을 받지 못했을 때 부른다. 켜 둔 사이에 배포해서 그 파일이 서버에서 사라진 것이면 새로 불러오고 true를 준다.
 * 저절로 새로 불러오는 것은 배포마다 한 번뿐이다. isAsked는 사용자가 다시 시도를 누른 것이라 횟수를 따지지 않는다.
 * 서버에 닿지 않을 때는 새로 불러오면 화면까지 잃어서 그대로 둔다.
 * 버전을 받는 몇 초 사이에 사용자가 다른 화면으로 갈 수 있어서, 받은 뒤에 canReload로 새로 불러와도 되는지 묻는다
 */
export const reloadForMissingFile = async ({ isAsked, canReload }: { isAsked: boolean; canReload: () => boolean }) => {
  const latest = await fetchVersion();
  if (!latest || !canReload()) return false;
  if (!isAsked && (latest === CURRENT || !isFirstReloadFor(latest))) return false;
  location.reload();
  return true;
};

/** 새 배포를 알아챘는지. router의 navigate가 화면을 옮기는 김에 새로 불러온다 */
export const hasNewVersion = () => hasUpdate;

/**
 * 앱으로 돌아올 때 새 배포가 있으면 바로 새로 불러온다. 입력칸에 초점이 있거나 isBusy가 true면 미루고 다음 화면 이동에 맡긴다.
 * 다른 앱에 다녀오면 iOS가 입력칸의 초점을 풀어서, 팝업이나 이탈 확인이 걸린 화면은 isBusy로 따로 알려야 쓰던 폼이 사라지지 않는다
 */
export const startVersionWatch = (isBusy: () => boolean) => {
  if (!import.meta.env.PROD || !CURRENT) return;
  setInterval(() => void check(), CHECK_INTERVAL_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    void check().then(() => {
      if (hasUpdate && !isTextField(document.activeElement) && !isBusy()) location.reload();
    });
  });
};
