import { useCallback, useEffect, useState } from "react";
import { ApiError, devSignIn, getMe, getProviders, loadSession, signOut, type IMe, type IProviders } from "./api";
import { DevModeFab, type TDevMode } from "./components/DevModeFab";
import { Diary } from "./components/Diary";
import { LoginScreen } from "./components/LoginScreen";
import { useFont, useHandFont } from "./settings";

export const App = () => {
  const [font, setFont] = useFont();
  const [handFont, setHandFont] = useHandFont();
  const [providers, setProviders] = useState<IProviders>();
  // undefined는 확인하는 중, null은 로그인하지 않은 상태다.
  const [me, setMe] = useState<IMe | null>();
  const [devKey, setDevKey] = useState(() => loadSession()?.devKey);
  const [error, setError] = useState<string>();

  const reloadMe = useCallback(() => {
    if (!loadSession()) {
      setMe(null);
      return Promise.resolve();
    }
    return getMe()
      .then(next => {
        setMe(next);
        setError(undefined);
      })
      .catch(reason => {
        if (reason instanceof ApiError && reason.status === 401) setMe(null);
        else setError(reason instanceof Error ? reason.message : String(reason));
      });
  }, []);

  useEffect(() => {
    getProviders()
      .then(setProviders)
      .catch(() => setError("서버에 연결하지 못했어요. 서버가 켜져 있는지 확인해 주세요."));
    void reloadMe();
  }, [reloadMe]);

  const switchMode = async (mode: TDevMode) => {
    if (mode === "guest") {
      await signOut();
      setDevKey(undefined);
      setMe(null);
      return;
    }
    try {
      await devSignIn(mode);
      setDevKey(mode);
      // 모드를 바꾸면 보던 날짜와 입력 중이던 글을 버리고 그 사람의 오늘부터 다시 본다.
      setMe(undefined);
      await reloadMe();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  return (
    <>
      {error && (
        <p className="fixed inset-x-0 top-0 z-50 bg-thread px-4 py-2 text-center font-sans text-[13px] text-white">{error}</p>
      )}
      {me === null && <LoginScreen providers={providers} />}
      {me && (
        <Diary
          key={me.user.id}
          me={me}
          devKey={devKey}
          font={font}
          onFontChange={setFont}
          onMeChange={() => void reloadMe()}
          onSignOut={() => {
            void signOut().then(() => {
              setDevKey(undefined);
              setMe(null);
            });
          }}
        />
      )}
      {providers?.dev && (
        <DevModeFab
          current={me ? devKey : me === null ? "guest" : undefined}
          onSelect={switchMode}
          fontId={font === "hand" ? handFont.id : "sans"}
          onFontSelect={id => {
            if (id === "sans") {
              setFont("sans");
              return;
            }
            setHandFont(id);
            setFont("hand");
          }}
        />
      )}
    </>
  );
};
