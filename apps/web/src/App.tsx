import { useCallback, useEffect, useState } from "react";
import { acceptInvite, ApiError, devSignIn, getMe, getProviders, loadSession, signOut, type IMe, type IProviders } from "./api";
import { colorsOf } from "./colors";
import { BottomBar } from "./components/BottomBar";
import { DecideList } from "./components/decide/DecideList";
import { NewQuestion } from "./components/decide/NewQuestion";
import { QuestionChat } from "./components/decide/QuestionChat";
import { QuestionDetail } from "./components/decide/QuestionDetail";
import { DevModeFab, type TDevMode } from "./components/DevModeFab";
import { Diary } from "./components/Diary";
import { LoginScreen } from "./components/LoginScreen";
import { InviteCreate } from "./components/onboarding/InviteCreate";
import { InviteLanding } from "./components/onboarding/InviteLanding";
import { KakaoCallback } from "./components/onboarding/KakaoCallback";
import { NicknameSetup } from "./components/onboarding/NicknameSetup";
import { SettingsDialog } from "./components/SettingsDialog";
import { ToastProvider, useToast } from "./components/Toast";
import { haptic } from "./haptics";
import { pendingInvite } from "./kakaoLogin";
import { navigate, useRoute } from "./router";
import { useFont, useHandFont, useTheme } from "./settings";
import { HAS_NATIVE_BRIDGE, IS_NATIVE_SHELL, notifyNative } from "./shell";

export const App = () => (
  <ToastProvider>
    <AppBody />
  </ToastProvider>
);

const AppBody = () => {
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
  const [joinError, setJoinError] = useState<string>();
  const toast = useToast();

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
    // 받은 초대를 들고 있다가 다른 계정으로 들어와 엉뚱하게 연결되지 않게 버린다.
    pendingInvite.set(null);
    haptic("medium");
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

  // 받은 초대가 있고 로그인과 닉네임 설정까지 마쳤으면 연결한다. 실패하면 초대를 버리고 내 초대 화면으로 간다.
  const pendingCode = me && !me.couple && me.user.nickname ? pendingInvite.get() : null;
  useEffect(() => {
    if (!pendingCode) return;
    pendingInvite.set(null);
    acceptInvite(pendingCode)
      .then(async () => {
        await reloadMe();
        toast("연결됐어요. 이제 우리 둘의 실이 이어졌어요");
        navigate("/", { replace: true });
      })
      .catch(reason => setJoinError(reason instanceof Error ? reason.message : String(reason)));
  }, [pendingCode]);

  // 초대를 받기로 했으면 초대 화면을 떠나 닉네임 설정과 연결 순서로 넘어간다.
  const continueJoin = useCallback(() => navigate("/", { replace: true }), []);

  // 상대가 내 초대를 받으면 couple이 생긴다. 그때 알려 준다.
  const watchPartner = useCallback(async () => {
    const next = await getMe().catch(() => undefined);
    if (next?.couple) {
      setMe(next);
      toast(`${next.partner?.nickname ?? "상대"}님과 연결됐어요`);
    }
  }, [toast]);

  const handleSignedIn = () => {
    setDevKey(undefined);
    void reloadMe();
  };

  const isOnboarding = !me || route.name === "invite" || !me.user.nickname.trim() || !me.couple;

  // 앱의 자체 탭바가 지금 화면과 배지를 따라가고, 탭을 누르면 새로 고치지 않고 화면만 바꾼다.
  // 탭바는 웹 하단 앱바와 같이 로그인과 연결을 마친 뒤에만 보인다.
  const showTabs = me === undefined ? undefined : !isOnboarding;
  const waiting = me?.waitingQuestions ?? 0;
  useEffect(() => {
    if (!HAS_NATIVE_BRIDGE || showTabs === undefined) return;
    notifyNative({ type: "state", path: location.pathname, showTabs, waiting });
  }, [route, showTabs, waiting]);
  useEffect(() => {
    if (!HAS_NATIVE_BRIDGE) return;
    const target = window as { todNavigate?: (path: string) => void };
    target.todNavigate = path => navigate(path);
    return () => {
      delete target.todNavigate;
    };
  }, []);

  const renderPage = (current: IMe) => {
    const { user, partner, couple } = current;
    if (route.name === "invite") {
      return <InviteLanding me={current} providers={providers} onConfirm={continueJoin} onSignedIn={handleSignedIn} />;
    }
    if (!user.nickname.trim()) return <NicknameSetup onDone={reloadMe} onSignOut={handleSignOut} />;
    if (!partner || !couple) {
      if (pendingCode) return <main className="grid min-h-dvh place-items-center text-muted">연결하는 중</main>;
      return (
        <>
          {joinError && <p className="mx-auto max-w-sm px-6 pt-6 text-center text-[0.9rem] text-thread">{joinError}</p>}
          <InviteCreate user={user} onPartnerJoined={watchPartner} onSignOut={handleSignOut} />
        </>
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

  if (route.name === "kakao-callback") return <KakaoCallback onSignedIn={reloadMe} />;

  return (
    <>
      {error && (
        <p className="fixed inset-x-0 top-0 z-50 bg-thread px-4 py-2 text-center font-sans text-[13px] text-white">{error}</p>
      )}
      {me === null &&
        (route.name === "invite" ? (
          <InviteLanding me={null} providers={providers} onConfirm={continueJoin} onSignedIn={handleSignedIn} />
        ) : (
          <LoginScreen providers={providers} onSignedIn={handleSignedIn} />
        ))}
      {me && (
        // 사람이 바뀌면 화면 상태를 처음부터 다시 만든다.
        <div key={me.user.id}>
          {renderPage(me)}
          {!IS_NATIVE_SHELL && !isOnboarding && <BottomBar route={route} waiting={me.waitingQuestions} />}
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
          raise={isOnboarding ? 0 : (IS_NATIVE_SHELL ? 0 : 1) + (route.name === "question-chat" ? 1 : 0)}
        />
      )}
    </>
  );
};
