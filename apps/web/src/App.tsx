import { useCallback, useEffect, useState } from "react";
import { ApiError, devSignIn, getMe, getProviders, loadSession, signOut, type IMe, type IProviders } from "./api";
import { colorsOf } from "./colors";
import { BottomBar } from "./components/BottomBar";
import { DecideList } from "./components/decide/DecideList";
import { NewQuestion } from "./components/decide/NewQuestion";
import { QuestionChat } from "./components/decide/QuestionChat";
import { QuestionDetail } from "./components/decide/QuestionDetail";
import { DevModeFab, type TDevMode } from "./components/DevModeFab";
import { Diary } from "./components/Diary";
import { LoginScreen } from "./components/LoginScreen";
import { SettingsDialog } from "./components/SettingsDialog";
import { ToastProvider } from "./components/Toast";
import { useRoute } from "./router";
import { useFont, useHandFont, useTheme } from "./settings";
import { IS_NATIVE_SHELL } from "./shell";

export const App = () => {
  const [font, setFont] = useFont();
  const [handFont, setHandFont] = useHandFont();
  const [theme, setTheme] = useTheme();
  const route = useRoute();
  const [providers, setProviders] = useState<IProviders>();
  // undefined는 확인하는 중, null은 로그인하지 않은 상태다.
  const [me, setMe] = useState<IMe | null>();
  const [devKey, setDevKey] = useState(() => loadSession()?.devKey);
  const [error, setError] = useState<string>();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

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

  const handleSignOut = () => {
    setIsSettingsOpen(false);
    void signOut().then(() => {
      setDevKey(undefined);
      setMe(null);
    });
  };

  const switchMode = async (mode: TDevMode) => {
    if (mode === "guest") {
      handleSignOut();
      return;
    }
    try {
      await devSignIn(mode);
      setDevKey(mode);
      // 모드를 바꾸면 보던 날짜와 입력 중이던 글을 버리고 그 사람의 화면을 처음부터 다시 그린다.
      setMe(undefined);
      await reloadMe();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const openSettings = () => setIsSettingsOpen(true);
  const refreshMe = () => void reloadMe();

  const renderPage = (current: IMe) => {
    const { user, partner, couple } = current;
    if (!partner || !couple) {
      return (
        <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6 text-center text-muted">
          아직 상대와 연결되지 않았어요. 연결 화면은 곧 만들 예정이에요.
        </main>
      );
    }
    const colors = colorsOf(user, partner, devKey);
    switch (route.name) {
      case "decide":
        return <DecideList partnerName={partner.nickname} onOpenSettings={openSettings} />;
      case "decide-new":
        return <NewQuestion onOpenSettings={openSettings} onCreated={refreshMe} />;
      case "question":
        return (
          <QuestionDetail
            key={route.id}
            id={route.id}
            user={user}
            partner={partner}
            colors={colors}
            onOpenSettings={openSettings}
            onChanged={refreshMe}
          />
        );
      case "question-chat":
        return (
          <QuestionChat key={route.id} id={route.id} user={user} partner={partner} colors={colors} onOpenSettings={openSettings} />
        );
      default:
        return <Diary me={current} colors={colors} onMeChange={refreshMe} onOpenSettings={openSettings} />;
    }
  };

  return (
    <ToastProvider>
      {error && (
        <p className="fixed inset-x-0 top-0 z-50 bg-thread px-4 py-2 text-center font-sans text-[13px] text-white">{error}</p>
      )}
      {me === null && <LoginScreen providers={providers} />}
      {me && (
        // 사람이 바뀌면 화면 상태를 처음부터 다시 만든다.
        <div key={me.user.id}>
          {renderPage(me)}
          {!IS_NATIVE_SHELL && <BottomBar route={route} waiting={me.waitingQuestions} />}
          {isSettingsOpen && (
            <SettingsDialog
              user={me.user}
              color={colorsOf(me.user, me.partner, devKey).mine}
              font={font}
              onFontChange={setFont}
              theme={theme}
              onThemeChange={setTheme}
              onUserChange={refreshMe}
              onSignOut={handleSignOut}
              onClose={() => setIsSettingsOpen(false)}
            />
          )}
        </div>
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
          raise={!me ? 0 : (IS_NATIVE_SHELL ? 0 : 1) + (route.name === "question-chat" ? 1 : 0)}
        />
      )}
    </ToastProvider>
  );
};
