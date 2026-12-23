import { APP_KIND } from "./appIntro";
import { formatWrittenAt } from "./dates";

// 카카오톡 공유. 카카오 JavaScript SDK를 처음 쓸 때만 불러온다.
// 카카오 개발자 콘솔의 [플랫폼 > Web]에 이 사이트 도메인을 등록해야 공유 창이 열린다.

const SDK_URL = "https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js";
const SDK_INTEGRITY = "sha384-v6JKY3z4FUkWq21oZDHZe74YvuPk/WUrVLrDHTBojHXClOSa3iXy7sCXPY1jkFbj";

interface IKakaoSdk {
  init: (key: string) => void;
  isInitialized: () => boolean;
  Share: { sendDefault: (settings: unknown) => void };
}

declare global {
  interface Window {
    Kakao?: IKakaoSdk;
  }
}

export const KAKAO_JS_KEY: string | undefined = import.meta.env.VITE_KAKAO_JAVASCRIPT_KEY || undefined;

let loading: Promise<IKakaoSdk> | undefined;

const loadSdk = () => {
  loading ??= new Promise<IKakaoSdk>((resolve, reject) => {
    if (!KAKAO_JS_KEY) {
      reject(new Error("카카오 JavaScript 키가 없어요."));
      return;
    }
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.integrity = SDK_INTEGRITY;
    script.crossOrigin = "anonymous";
    script.onload = () => {
      const kakao = window.Kakao;
      if (!kakao) return reject(new Error("카카오 SDK를 불러오지 못했어요."));
      if (!kakao.isInitialized()) kakao.init(KAKAO_JS_KEY);
      resolve(kakao);
    };
    script.onerror = () => {
      loading = undefined;
      reject(new Error("카카오 SDK를 불러오지 못했어요."));
    };
    document.head.append(script);
  });
  return loading;
};

/**
 * 초대 카드를 카카오톡 친구에게 보낸다. 카드에 보낸 사람 닉네임과 초대가 닫히는 시각을 넣는다.
 * 카카오톡 인앱 브라우저는 Universal Link로 앱을 열지 않아서 앱 실행 버튼을 따로 둔다.
 * 앱이 없는 사람도 받을 수 있게 웹 버튼을 앞에 둔다.
 */
export const shareInviteToKakao = async (url: string, inviterName: string, expiresAt: string) => {
  const kakao = await loadSdk();
  const link = { mobileWebUrl: url, webUrl: url };
  const parsed = new URL(url);
  const appLink = { iosExecutionParams: new URLSearchParams({ path: parsed.pathname + parsed.search }).toString(), mobileWebUrl: url, webUrl: url };
  kakao.Share.sendDefault({
    objectType: "feed",
    content: {
      title: `${inviterName}님이 운명의 실로 초대했어요`,
      // 카카오톡은 제목과 설명을 합쳐 네 줄까지만 보여 준다. 잘려도 되는 문장을 맨 뒤에 둔다.
      description: `${APP_KIND} 초대는 ${formatWrittenAt(expiresAt)}까지 열려 있어요. 같이 있지 않아도 우리는 연결되어 있어.`,
      imageUrl: `${location.origin}/og-image.png`,
      imageWidth: 1200,
      imageHeight: 630,
      link,
    },
    buttons: [
      { title: "초대 받기", link },
      { title: "앱에서 받기", link: appLink },
    ],
  });
};
