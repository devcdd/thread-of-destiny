import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { acceptInvite } from "@/features/onboarding/api";
import { deleteAccount } from "@/features/account/api";
import { devSignIn, signOut } from "@/features/auth/api";
import { questionExampleOf } from "@/features/questions/questionExamples";
import { loadSession } from "@/shared/api/client";
import { type IMe, type TPushKind } from "@/shared/api/types";
import { ChangeWatcher } from "./changes";
import { setDeviceOwner } from "./deviceOwner";
import { colorsOf } from "@/shared/lib/colors";
import { clearAllDrafts } from "@/shared/lib/drafts";
import { handleBackButton } from "@/app/backButton";
import { isBarMinimized, setBarMinimized, useIsBarMinimized } from "@/app/barMinimize";
import { APP_TABS, BottomBar, MiniBar, tabBadgeOf } from "@/app/components/BottomBar";
import { activeTabOf, appTabPathOf } from "./tabs";
import { CalendarPage } from "@/features/calendar/components/CalendarPage";
import { EditSchedulePage, NewSchedulePage } from "@/features/calendar/components/SchedulePage";
import { BalancePage } from "@/features/balance/components/BalancePage";
import { ChatScreen } from "@/features/chat/components/ChatScreen";
import { chatQuery } from "@/features/chat/queries";
import { useWorkMode } from "@/features/chat/workMode";
import { BucketList } from "@/features/bucket/components/BucketList";
import { DecideList } from "@/features/decide/components/DecideList";
import { FoodDex } from "@/features/foods/components/FoodDex";
import { FoodEdit } from "@/features/foods/components/FoodEdit";
import { FoodPost } from "@/features/foods/components/FoodPost";
import { PlayDex } from "@/features/plays/components/PlayDex";
import { NewQuestion } from "@/features/questions/components/NewQuestion";
import { QuestionDetail } from "@/features/questions/components/QuestionDetail";
import { DevModeFab, type TDevMode } from "@/app/components/DevModeFab";
import { AdminPage } from "@/features/admin/components/AdminPage";
import { PatchNotes } from "@/features/patch-notes/components/PatchNotes";
import { PolicyPage } from "@/features/account/components/PolicyPage";
import { QuietVignette } from "@/features/account/components/QuietVignette";
import { GiftBoxPage } from "@/features/gifts/components/GiftBoxPage";
import { GiftShopPage } from "@/features/gifts/components/GiftShopPage";
import { GiftsPage } from "@/features/gifts/components/GiftsPage";
import { AttendanceWatcher } from "@/features/gifts/components/AttendanceWatcher";
import { GiftWatcher } from "@/features/gifts/components/GiftWatcher";
import { clearScanScripts } from "@/features/calendar/scanScripts";
import { forgetLiveShareAllowed } from "@/features/map/liveSharePermission";
import { InboxWatcher } from "@/features/inbox/components/InboxWatcher";
import { WidgetSync } from "@/features/widget/components/WidgetSync";
import { PokeWatcher } from "@/features/poke/components/PokeWatcher";
import { SuperPokeWatcher } from "@/features/poke/components/SuperPokeWatcher";
import { Diary } from "@/features/diary/components/Diary";
import { LoginScreen } from "@/features/auth/components/LoginScreen";
import { InviteCreate, type IJoinError } from "@/features/onboarding/components/InviteCreate";
import { InviteLanding } from "@/features/onboarding/components/InviteLanding";
import { KakaoCallback } from "@/features/onboarding/components/KakaoCallback";
import { LeavingScreen } from "@/features/onboarding/components/LeavingScreen";
import { LinkedScreen } from "@/features/onboarding/components/LinkedScreen";
import { NicknameSetup } from "@/features/onboarding/components/NicknameSetup";
import { SettingsPage } from "@/features/account/components/SettingsPage";
import { StatsAnswersPage, StatsEntriesPage, StatsPhotosPage, StatsVoicesPage } from "@/features/stats/components/StatsCollections";
import { StatsPage } from "@/features/stats/components/StatsPage";
import { ToastProvider, useToast } from "@/shared/ui/Toast";
import { LoadState } from "@/shared/ui/LoadState";
import { cx, useIsOverlayOpen, useTopOverlay, type TOverlayKind } from "@/shared/ui/ui";
import { haptic } from "@/shared/lib/haptics";
import { HAS_KAKAO_MAP } from "@/shared/lib/kakaoMap";
import { pendingInvite } from "@/features/auth/kakaoLogin";
import { nativeApp, onNativeEvent, supports } from "@/shared/lib/nativeApp";
import { dropDeniedPush, registerPush, registerPushIfDecided, unregisterPush } from "@/features/account/push";
import { isTimeToAskPush } from "@/features/account/pushTiming";
import { queryKeys } from "@/shared/api/queryClient";
import { useMe } from "@/features/account/queries";
import { useProviders } from "@/features/auth/queries";
import { useUnseenGifts } from "@/features/gifts/queries";
import {
  canGoBack,
  historyDepth,
  isTabRoot,
  lastLeavingScrollY,
  navigate,
  openTab,
  parseRoute,
  rememberedTabScroll,
  useHasLeaveGuard,
  useRoute,
  type TRoute,
} from "./router";
import { nextScreens, SLIDE_MOTION, underScreenOf, type IScreenEntry } from "./screenStack";
import { ScreenStack } from "@/app/components/ScreenStack";
import { BoothArchivePage, BoothJamPage, BoothPage, MapPage, MeetPage, PetPage, preloadFrom, preloadScreensWhenIdle } from "@/app/components/lazyPages";
import { useFont, useHandFont, useTextSize, useTheme } from "@/shared/lib/settings";
import { clearWidget } from "@/features/widget/widget";
import { HAS_NATIVE_BRIDGE, HAS_NATIVE_TAB_BAR, IS_ANDROID_SHELL, IS_NATIVE_SHELL, notifyNative } from "@/shared/lib/shell";
import { TAB_ICON_STROKE, TAB_ICONS } from "./tabIcons";
import { errorText } from "@/shared/lib/errorText";
import { useLatestRef } from "@/shared/hooks/useLatestRef";

// 매번 새 빈 배열을 넘기면 InboxWatcher가 받을 때마다 다시 견준다.
const NO_MUTED: TPushKind[] = [];

const isDarkTheme = () => {
  const { theme } = document.documentElement.dataset;
  return theme === "dark" || (theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
};

/** 앱이 탭바에 덮을 막의 농도. Modal의 bg-black/40, dark:bg-black/60과 사진 뷰어의 bg-black/90에 맞춘다 */
const overlayDimOf = (kind: TOverlayKind | undefined) => {
  if (kind === "photo") return 0.9;
  if (kind === "modal") return isDarkTheme() ? 0.6 : 0.4;
  return 0;
};

export const App = () => (
  <ToastProvider>
    <AppBody />
  </ToastProvider>
);

/** 내 정보를 처음 받는 동안. 금방 끝나면 글자가 번쩍이지 않게 조금 늦게 띄운다 */
const Loading = () => {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
      <img src="/logo.svg" alt="운명의 실" className="w-full max-w-64" />
      <p className={cx("text-muted", !isSlow && "invisible")}>불러오는 중</p>
    </main>
  );
};

// 지도와 연인 키우기는 페이지 스크롤을 잠가서 숨겨 둔 채로 두면 다른 화면을 건드린다.
// 지도는 웹 밑에 네이티브 지도까지 떠 있다. 이 화면들은 떠날 때 버리고 돌아올 때 새로 그린다.
const UNKEPT_SCREENS = new Set<TRoute["name"]>(["map", "pet", "pet-meet", "kakao-callback", "invite"]);
const keepsScreen = (path: string) => !UNKEPT_SCREENS.has(parseRoute(path).name);

// 연인 키우기와 만나기, 지도 화면은 화면 전체를 쓴다.
const isFullScreenRoute = (route: TRoute) => route.name === "pet" || route.name === "pet-meet" || route.name === "map";

// 네컷 만들기의 조작판과 먹도감 게시글의 댓글 칸은 탭 자리까지 쓴다. 소곤소곤은 채팅의 나가기 버튼으로 나가고, 안쪽 화면에서만 앱바가 다시 나오지 않게 모두 숨긴다.
const hidesTabBarOn = (route: TRoute) => isFullScreenRoute(route) || route.name === "booth-new" || route.name === "food" || activeTabOf(route) === "/decide";

/**
 * 앱은 상태 표시줄 밑까지 웹을 펼쳐서, 스크롤한 글이 시계 뒤로 지나가지 않게 그 자리를 덮는다. 브라우저에서는 높이가 0이다.
 * 바로 밑에 붙는 페이지 머리와 한 덩어리로 보이게 같은 색으로 채운다. iOS 26 앱의 가장자리 효과는 state에 edge를 보내지 않아서 꺼져 있다
 */
const StatusBarCover = () => <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top)] bg-paper" />;

// 이 화면들은 main을 화면에 고정해 시계 자리까지 종이색으로 칠하고 안쪽만 스크롤해서 띠가 없어도 된다.
// 고정한 main은 쌓임 맥락을 만들어서, 띠를 두면 그 안에서 연 팝업의 어두운 막이 띠 밑에 깔린다.
const PINNED_SCREENS = new Set<TRoute["name"]>(["chat", "calendar-new", "calendar-edit", "booth-new"]);
const needsStatusBarCover = (route: TRoute) => !isFullScreenRoute(route) && !PINNED_SCREENS.has(route.name);

let nextScreenId = 1;

/** 주소가 바뀔 때마다 화면 스택을 맞춘다. 그리기 전에 바로 맞춰서 새 주소와 예전 스택이 한 번도 같이 그려지지 않는다 */
const useScreens = (path: string) => {
  const depth = historyDepth();
  const [screens, setScreens] = useState<IScreenEntry[]>(() => [{ id: nextScreenId++, path, depth, scrollY: 0 }]);
  const active = screens.at(-1);
  if (active?.path !== path || active.depth !== depth) {
    const newId = nextScreenId;
    const next = nextScreens(screens, { path, depth, leavingScrollY: lastLeavingScrollY(), newId, keep: keepsScreen });
    const added = next.at(-1);
    if (added?.id === newId) {
      nextScreenId += 1;
      // 탭을 옮기면 앞 탭의 화면을 버려서, 그 탭 첫 화면을 다시 그릴 때 떠날 때의 스크롤에서 시작하게 한다.
      if (isTabRoot(parseRoute(path))) next[next.length - 1] = { ...added, scrollY: rememberedTabScroll(path) };
    }
    setScreens(next);
  }
  return screens;
};

const AppBody = () => {
  const [font, setFont] = useFont();
  const [handFont, setHandFont] = useHandFont();
  const [textSize, setTextSize] = useTextSize();
  const [theme, setTheme] = useTheme();
  const route = useRoute();
  const screens = useScreens(location.pathname + location.search);
  const queryClient = useQueryClient();
  const providersQuery = useProviders();
  const providers = providersQuery.data;
  const meQuery = useMe();
  // undefined는 확인하는 중, null은 로그인하지 않은 상태다.
  const me = meQuery.data;
  setDeviceOwner(me?.user.id);
  const [devKey, setDevKey] = useState(() => loadSession()?.devKey);
  // 내 정보를 처음부터 못 받았으면 가운데에 다시 시도 버튼을 그린다.
  const isMeFailed = me === undefined && meQuery.isError;
  // 로그인 화면은 로그인 방법(providers)을 받아야 버튼을 그려서, 못 받으면 위에 띠를 띄우고 누르면 다시 받는다.
  // 로그인한 뒤에는 개발 모드 버튼에만 쓰여서 알리지 않는다.
  const isProvidersFailed = me === null && providersQuery.isError;
  const [joinError, setJoinError] = useState<IJoinError>();
  const toast = useToast();

  // 화면을 그린 뒤에 내 정보를 다시 받다 실패하면 머리와 팝업을 가리는 띠 대신 토스트로 한 번만 알린다. 다시 받으면 다음 실패를 또 알린다.
  const isMeRefreshFailed = me !== undefined && meQuery.isError;
  const refetchMe = meQuery.refetch;
  const hasWarnedRef = useRef(false);
  useEffect(() => {
    if (!isMeRefreshFailed) {
      hasWarnedRef.current = false;
      return;
    }
    if (hasWarnedRef.current) return;
    hasWarnedRef.current = true;
    toast("최신 정보를 받지 못했어요. 누르면 다시 받아요", "warning", undefined, () => void refetchMe());
  }, [isMeRefreshFailed, refetchMe, toast]);

  const reloadMe = useCallback(() => queryClient.invalidateQueries({ queryKey: queryKeys.me }), [queryClient]);
  // 사람이 바뀌면(로그인, 로그아웃, 테스트 모드 전환) 앞사람의 캐시가 남지 않게 모든 쿼리를 처음부터 다시 받는다.
  const resetAll = useCallback(() => queryClient.resetQueries(), [queryClient]);

  /** 앞사람의 캐시를 다 비운 뒤에 끝나서, 그동안 부르는 쪽이 진행 중으로 보여 줄 수 있다 */
  const handleSignOut = async () => {
    // 받은 초대를 들고 있다가 다른 계정으로 들어와 엉뚱하게 연결되지 않게 버린다.
    pendingInvite.set(null);
    clearAllDrafts();
    haptic("medium");
    await unregisterPush();
    await clearWidget().catch(() => undefined);
    await signOut();
    setDevKey(undefined);
    setJoinError(undefined);
    await resetAll();
    // 다시 로그인했을 때 설정 화면에서 시작하지 않게 끄적끄적으로 돌려 둔다. 먼저 옮기면 로그아웃이 끝날 때까지 로그인된 끄적끄적이 보인다.
    if (["settings", "stats", "stats-entries", "stats-answers", "stats-photos", "stats-voices", "map", "gifts", "gift-box", "gift-shop", "pet", "pet-meet", "booth", "booth-new", "booth-jam"].includes(route.name)) navigate("/", { replace: true });
  };

  const handleDeleteAccount = async () => {
    await deleteAccount();
    // 서버의 기기 토큰은 탈퇴를 신청할 때 모두 지워진다.
    await nativeApp.unregisterPush().catch(() => undefined);
    pendingInvite.set(null);
    clearAllDrafts();
    if (me) clearScanScripts(me.user.id);
    haptic("heavy");
    setDevKey(undefined);
    setJoinError(undefined);
    await resetAll();
    navigate("/", { replace: true });
    toast("탈퇴를 신청했어요. 지워지기 전에 다시 로그인하면 되돌릴 수 있어요", "warning");
  };

  const switchMode = async (mode: TDevMode) => {
    if (mode === "guest") {
      await handleSignOut();
      return;
    }
    try {
      await devSignIn(mode);
      setDevKey(mode);
      // 모드를 바꾸면 보던 날짜와 입력 중이던 글을 버리고 그 사람의 화면을 처음부터 다시 그린다.
      clearAllDrafts();
      await resetAll();
    } catch (reason) {
      toast(errorText(reason), "error");
    }
  };

  // 관리자가 아니면 어드민 화면이 있는 줄 모르게 첫 화면으로 보낸다. 로그인 전이면 로그인 화면이 된다.
  const isAdminRoute = route.name === "admin";
  const isAdmin = me?.isAdmin === true;
  const isMeLoaded = me !== undefined;
  useEffect(() => {
    if (isAdminRoute && isMeLoaded && !isAdmin) navigate("/", { replace: true });
  }, [isAdminRoute, isMeLoaded, isAdmin]);

  // 받은 초대가 있고 로그인과 닉네임 설정까지 마쳤으면 연결한다. 실패하면 초대를 버리고 내 초대 화면으로 간다.
  // 초대 화면에서는 로그인한 사람이 보낸 초대는 아닌지 InviteLanding이 먼저 본다.
  const pendingCode = me && !me.couple && me.user.nickname && route.name !== "invite" ? pendingInvite.get() : null;
  useEffect(() => {
    if (!pendingCode) return;
    const inviterName = pendingInvite.inviterName();
    pendingInvite.set(null);
    acceptInvite(pendingCode)
      .then(async () => {
        await reloadMe();
        navigate("/", { replace: true });
      })
      .catch(reason => setJoinError({ message: errorText(reason), inviterName }));
  }, [pendingCode]);

  // 연결이 끊긴 순간이나 끊긴 뒤 처음 열었을 때, 예전 상대와 쓰던 것이 새 상대와 이어진 뒤에 나오지 않게 이 기기에서도 비운다.
  const hasLostPartner = Boolean(me && !me.couple && me.user.partnerLeftOn);
  useEffect(() => {
    if (!hasLostPartner) return;
    clearAllDrafts();
    if (me) clearScanScripts(me.user.id);
    forgetLiveShareAllowed();
    queryClient.removeQueries({ type: "inactive" });
    // 새 상대와 이어졌을 때 예전 질문이나 설정 화면이 아니라 끄적끄적에서 시작하게 한다.
    if (!["invite", "policy", "admin", "kakao-callback"].includes(route.name)) navigate("/", { replace: true });
  }, [hasLostPartner]);

  const clearJoinError = useCallback(() => setJoinError(undefined), []);

  // 초대를 받기로 했으면 초대 화면을 떠나 닉네임 설정과 연결 순서로 넘어간다.
  const continueJoin = useCallback(() => navigate("/", { replace: true }), []);

  const handleSignedIn = () => {
    setDevKey(undefined);
    void resetAll();
  };

  // 이어지고 처음 여는 화면을 볼 차례인지. 봤다고 남길 때까지 다른 화면과 팝업보다 먼저 보여 주고, 링크로 바로 여는 화면만 가리지 않는다.
  const isLinkedScreen = Boolean(me?.partner && me.couple?.justLinked && !me.user.leavingOn) && !["invite", "policy", "admin"].includes(route.name);
  // 탈퇴를 신청한 계정도 되돌리기 전까지는 온보딩처럼 탭바와 푸시 등록을 건너뛴다.
  const isOnboarding = !me || route.name === "invite" || !me.user.nickname.trim() || !me.couple || Boolean(me.user.leavingOn) || isLinkedScreen;

  // 연인 키우기와 지도 화면은 화면 전체를 쓰려고 하단 탭을 숨긴다.
  const isFullScreen = isFullScreenRoute(route);
  // 업무모드로 채팅하는 동안에는 찌르기, 소식, 선물, 출석을 화면에 알리지 않는다. 푸시는 ChangeWatcher가 연 스트림을 보고 서버가 막는다.
  const workMode = useWorkMode();
  const isWorking = workMode.isOn && route.name === "chat";
  const topOverlay = useTopOverlay();
  // 아래에서 올라오는 시트는 탭 자리까지 쓴다.
  const hidesTabBar = isOnboarding || hidesTabBarOn(route) || topOverlay === "sheet";

  const isOverlayOpen = useIsOverlayOpen();
  const hasLeaveGuard = useHasLeaveGuard();
  // 연결까지 마친 사람의 화면만 쌓는다. 온보딩 화면은 주소와 상관없이 정해져서 쌓을 것이 없다.
  const isStacked = Boolean(me?.partner && me.couple && !me.user.leavingOn && me.user.nickname.trim()) && route.name !== "invite" && !isLinkedScreen;
  // 앱에서는 앞 화면을 쌓아 뒀으면 WKWebView의 스와이프 대신 그 화면을 밑에 깔고 밀어서 뒤로 간다. 지도와 연인 키우기는 아래 canSwipeBack과 함께 밀어서 뒤로 가기를 아예 끈다.
  const webSwipe = IS_NATIVE_SHELL && isStacked && underScreenOf(screens) !== undefined && !isFullScreen && !isTabRoot(route);
  // 웹뷰는 웹이 옮기는 화면을 60Hz로만 그려서, 할 줄 아는 앱에는 움직임을 맡긴다.
  // swipeBack을 아는 앱은 왼쪽 끝에서 미는 손짓을 받아 지금 화면의 그림을 직접 밀고, slideIn과 slideBack을 아는 앱은 들어오는 것과 버튼으로 나가는 것도 옮긴다.
  const [appMoves, setAppMoves] = useState({ swipes: false, slides: false });
  useEffect(() => {
    void Promise.all([supports("swipeBack"), supports("slideIn"), supports("slideBack")]).then(([swipes, slidesIn, slidesBack]) =>
      setAppMoves({ swipes, slides: swipes && slidesIn && slidesBack }),
    );
  }, []);
  const slideBack = appMoves.swipes && webSwipe && !isOverlayOpen && !hasLeaveGuard;
  // 앱에서는 한 단계 들어간 화면이 오른쪽에서 들어온다. 탭 첫 화면은 알림을 눌러 열릴 때 스스로 스크롤을 옮기고,
  // 남겨 두지 않는 화면은 스크롤을 잠그거나 직접 내려서 붙잡아 둘 수 없다.
  const webSlideIn = IS_NATIVE_SHELL && !isTabRoot(route) && keepsScreen(location.pathname + location.search);
  // 앱의 자체 탭바가 지금 화면과 배지를 따라가고, 탭을 누르면 새로 고치지 않고 화면만 바꾼다.
  // 탭바는 웹 하단 앱바와 같이 로그인과 연결을 마친 뒤에만 보인다.
  // 1.0.6 이하 앱은 showTabs만 알아서 팝업이 열린 동안 탭바를 숨긴다. 1.1.1 이하 앱은 tabBar와 overlayDim을 보고 탭바에 막을 덮는다.
  const showTabs = me === undefined ? undefined : !hidesTabBar && !isOverlayOpen;
  // 1.1.2부터 앱은 웹 위에 뜬 iOS 탭바를 쓰고 bar만 본다. 탭 첫 화면에서만 보이고 한 단계 들어가거나 팝업이 열리면 내린다.
  const isNativeBarScreen = !hidesTabBar && isTabRoot(route);
  // 자체 탭바를 웹 위에 띄우지 않는 1.1.1 이하 앱은 탭바를 내릴 수 없어서 줄이지 않는다. swipeBack은 그 뒤에 나온 앱만 안다.
  const canMinimizeBar = !HAS_NATIVE_TAB_BAR || appMoves.swipes;
  const isMinimized = useIsBarMinimized();
  const isBarMini = isMinimized && canMinimizeBar && route.name === "calendar" && !hidesTabBar;
  const activeTab = activeTabOf(route);
  // 캘린더에 들어오면 바로 줄이고, 다른 탭으로 가면 편다. 채팅은 캘린더 위에 쌓였다가 돌아와서 그대로 둔다.
  // 앱바가 펴진 채로 한 번 그려졌다가 줄지 않게 화면을 그리기 전에 바꾼다.
  useLayoutEffect(() => {
    if (activeTab !== "/decide") setBarMinimized(activeTab === "/calendar");
  }, [activeTab]);
  const nativeBar = isNativeBarScreen && !isOverlayOpen && !isBarMini ? "shown" : "hidden";
  // 1.1.2 앱은 웹뷰가 떠 있는 탭바 밑까지 깔리고, 탭바 높이가 safe area 아래 여백에 들어온다.
  // 그만큼 내용 끝을 비우고, 화면 높이를 채우는 main은 맨 아래 푸터가 탭바 위에 오게 그만큼 줄인다.
  // 1.1.1 이하 앱은 웹뷰가 탭바 위에서 끝나서 이 값이 0이다.
  // 캘린더는 달력이 화면을 꽉 채우게 탭바 자리까지 스스로 나눈다.
  const tabSpace = HAS_NATIVE_TAB_BAR && isNativeBarScreen && route.name !== "calendar" ? "pb-[env(safe-area-inset-bottom)] [&_main]:min-h-[calc(100dvh-env(safe-area-inset-bottom))]" : undefined;
  // 채팅을 보고 있으면 읽었다고 알리기까지의 잠깐 동안 배지가 번쩍이지 않게 새 메시지는 세지 않는다.
  const waiting = (me?.waitingQuestions ?? 0) + (route.name === "chat" ? 0 : (me?.unreadChats ?? 0));
  // 선물 탭 배지. 머리줄 선물 버튼, 받은 선물 팝업과 같은 쿼리를 쓴다.
  const unopenedData = useUnseenGifts(Boolean(me?.partner && me.couple)).data;
  const unopened = (unopenedData?.gifts.length ?? 0) + (unopenedData?.grants?.length ?? 0) + (unopenedData?.petGifts?.length ?? 0);
  const renderBar = (shown: TRoute) => {
    const Bar = isMinimized && shown.name === "calendar" ? MiniBar : BottomBar;
    return <Bar route={shown} waiting={waiting} unopened={unopened} />;
  };
  // 화면을 다시 그릴 때마다 같은 내용을 보내면 앱 탭바도 매번 다시 그려져서 바뀐 때만 보낸다.
  const lastStateRef = useRef("");
  const nativeBarRef = useLatestRef(nativeBar);
  // 화면이 옆으로 빠지며 탭 첫 화면으로 돌아갈 때는 다 빠지기를 기다리지 않고 손을 떼거나 뒤로 가기를 누른 순간 탭바를 올려서 두 움직임이 이어지게 한다.
  // 앱이 직접 밀 때는 밀기 시작할 때 불러서, 미는 동안 탭바가 앞 화면과 같이 보인다.
  // 소곤소곤에서 나갈 때는 고른 탭도 바뀌어서 path를 같이 보낸다. 뒤로 가지 못하면 지금 화면의 탭바 상태로 되돌린다.
  const raiseTabBarEarly = useCallback((path: string) => {
    if (!HAS_NATIVE_BRIDGE || nativeBarRef.current === "shown" || !isTabRoot(parseRoute(path))) return undefined;
    if (isBarMinimized() && parseRoute(path).name === "calendar") return undefined;
    const tabPathOf = (url: string) => appTabPathOf(parseRoute(url), url.split("?")[0]!);
    notifyNative({ type: "state", path: tabPathOf(path), bar: "shown" });
    return () => notifyNative({ type: "state", path: tabPathOf(location.pathname + location.search), bar: nativeBarRef.current });
  }, []);
  // 팝업이 열린 그 프레임 안에 앱이 탭바를 숨기도록 화면을 그리기 전에 보낸다.
  useLayoutEffect(() => {
    if (!HAS_NATIVE_BRIDGE || showTabs === undefined) return;
    // tabs를 모르는 예전 앱은 waiting으로 정하자 배지만 바꾼다.
    const tabs = APP_TABS.map(({ path, label, symbol, activeSymbol }) => ({
      path,
      title: label,
      symbol,
      activeSymbol,
      icon: TAB_ICONS[path].map(({ d, width }) => ({ d, width: width ?? TAB_ICON_STROKE })),
      badge: tabBadgeOf(path, { waiting, unopened }),
    }));
    // 앱은 이 값으로 가장자리 스와이프 뒤로 가기를 켜고 끈다. 탭 첫 화면에서 밀면 앞 탭이나 로그인 페이지로 가 버린다.
    // 웹이 직접 밀 때는 둘이 같이 움직이지 않게 끈다. 쓰던 내용이 있는 화면은 밀어서 나가면 물어볼 틈이 없어서 머리의 뒤로 가기로만 나가게 한다.
    // 지도와 연인 키우기는 화면을 끌고 문지르는 손짓이 많아서 가장자리에서 밀다가 뒤로 가 버리지 않게 막는다. 나가기 버튼으로만 나간다.
    const canSwipeBack = !webSwipe && !isFullScreen && canGoBack() && !isTabRoot(route) && !isOverlayOpen && !hasLeaveGuard;
    const message = {
      type: "state",
      path: appTabPathOf(route, location.pathname),
      showTabs,
      tabBar: hidesTabBar ? "hidden" : "shown",
      bar: nativeBar,
      overlayDim: overlayDimOf(topOverlay),
      waiting,
      tabs,
      canSwipeBack,
      slideBack,
      motion: SLIDE_MOTION,
    };
    const key = JSON.stringify(message);
    if (key === lastStateRef.current) return;
    lastStateRef.current = key;
    notifyNative(message);
  }, [route, showTabs, hidesTabBar, nativeBar, topOverlay, waiting, unopened, isOverlayOpen, webSwipe, hasLeaveGuard, slideBack]);
  // 상대를 기다리는 사람은 초대 화면(InviteWaiting)에서 알림을 받을지 고른다. 물을 때가 아니어도 이미 허락한 기기는 등록해 둬야 소식이 간다.
  const pushUserId = me && me.user.nickname.trim() && !me.user.leavingOn ? me.user.id : undefined;
  const asksPush = Boolean(me && isTimeToAskPush(me));
  useEffect(() => {
    if (pushUserId) void (asksPush ? registerPush() : registerPushIfDecided());
  }, [pushUserId, asksPush]);
  const linkedUserId = me && !isOnboarding ? me.user.id : undefined;
  useEffect(() => {
    if (!linkedUserId) return;
    // 소곤소곤 탭을 처음 열 때 "불러오는 중"이 번쩍이지 않게 대화를 미리 받아 둔다.
    void queryClient.prefetchQuery(chatQuery);
  }, [linkedUserId, queryClient]);
  useEffect(() => (linkedUserId ? preloadScreensWhenIdle() : undefined), [linkedUserId]);
  useEffect(() => {
    if (linkedUserId) void preloadFrom(route.name);
  }, [linkedUserId, route.name]);
  useEffect(() => {
    if (!pushUserId || !HAS_NATIVE_BRIDGE) return;
    const sync = () => {
      if (document.visibilityState === "visible") void dropDeniedPush();
    };
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [pushUserId]);
  // 세션이 만료돼 로그인 화면으로 나왔을 때도 위젯에 앞사람의 것이 남지 않게 한다.
  useEffect(() => {
    if (me === null && HAS_NATIVE_BRIDGE) void clearWidget();
  }, [me]);
  // 앱 아이콘에 소곤소곤 탭 배지와 같은 수를 띄운다. 로그아웃하면 지운다.
  const badge = me ? waiting : me === null ? 0 : undefined;
  useEffect(() => {
    if (badge !== undefined) void nativeApp.setBadge(badge).catch(() => undefined);
  }, [badge]);
  // 앱을 보고 있을 때 온 푸시는 배너만 뜨고 화면은 그대로라서, 보고 있는 데이터를 새로 받는다.
  // 알림을 눌러 들어올 때도 같은 화면에 머물면 예전 데이터가 남아 있어서 새로 받는다.
  useEffect(() => {
    const invalidateAll = () => void queryClient.invalidateQueries();
    const offPush = onNativeEvent("push", invalidateAll);
    const offOpened = onNativeEvent("pushOpened", invalidateAll);
    return () => {
      offPush();
      offOpened();
    };
  }, [queryClient]);
  useEffect(() => {
    if (!HAS_NATIVE_BRIDGE) return;
    const target = window as { todNavigate?: (path: string) => void; todBack?: () => boolean };
    // 앱 탭바가 여는 탭 주소는 웹 하단 앱바처럼 탭으로 열고, 알림이나 링크가 여는 주소는 쌓는다.
    target.todNavigate = path => (APP_TABS.some(tab => tab.path === path) ? openTab(path) : navigate(path));
    target.todBack = handleBackButton;
    return () => {
      delete target.todNavigate;
      delete target.todBack;
    };
  }, []);

  const renderPage = (current: IMe, route: TRoute) => {
    const { user, partner, couple } = current;
    if (route.name === "policy") return <PolicyPage page={route.page} />;
    if (route.name === "admin") return current.isAdmin ? <AdminPage /> : null;
    if (route.name === "invite") {
      return <InviteLanding me={current} providers={providers} onConfirm={continueJoin} onSignedIn={handleSignedIn} />;
    }
    if (user.leavingOn) return <LeavingScreen user={user} leavingOn={user.leavingOn} hasPartner={Boolean(partner && couple)} unlinkOn={couple?.unlink?.on} onSignOut={handleSignOut} />;
    if (!user.nickname.trim()) return <NicknameSetup onSignOut={handleSignOut} onDeleteAccount={handleDeleteAccount} />;
    if (!partner || !couple) {
      if (pendingCode) return <main className="grid min-h-dvh place-items-center text-muted">연결하는 중</main>;
      return <InviteCreate user={user} onSignOut={handleSignOut} onDeleteAccount={handleDeleteAccount} joinError={joinError} onJoinErrorDone={clearJoinError} />;
    }
    const colors = colorsOf(user, partner, devKey);
    switch (route.name) {
      case "chat":
        return <ChatScreen me={current} partner={partner} colors={colors} focusMessageId={route.message} attachedQuestionId={route.question} />;
      case "decide":
        return <DecideList archived={route.archived} partnerName={partner.nickname} colors={colors} />;
      case "balance":
        return <BalancePage view={route.view} myId={user.id} myName={user.nickname} partnerName={partner.nickname} colors={colors} />;
      case "bucket":
        return <BucketList partnerName={partner.nickname} colors={colors} focusItemId={route.item} />;
      case "calendar":
        return <CalendarPage key={route.day ?? "calendar"} initialDay={route.day} focusScheduleId={route.schedule} initialSubscribe={route.subscribe} isSearching={route.search} me={current} colors={colors} />;
      case "calendar-new":
        return <NewSchedulePage day={route.day ?? current.today} endsOn={route.until} questionId={route.question} isPhoneEvent={route.fromPhone} />;
      case "calendar-edit":
        return <EditSchedulePage key={route.id} id={route.id} openedOn={route.day} />;
      case "settings":
        return (
          <SettingsPage
            section={route.section}
            focus={route.focus}
            user={user}
            partner={partner}
            color={colors.mine}
            partnerColor={colors.partner}
            display={{
              font,
              onFontChange: setFont,
              handFontId: handFont.id,
              onHandFontChange: setHandFont,
              textSize,
              onTextSizeChange: setTextSize,
              theme,
              onThemeChange: setTheme,
            }}
            startedOn={couple.startedOn}
            today={current.today}
            unlink={couple.unlink}
            location={current.location?.label}
            partnerLocation={current.partnerLocation?.label}
            hasMap={HAS_KAKAO_MAP && Boolean(current.location ?? current.partnerLocation)}
            distanceKm={current.distanceKm}
            onSignOut={handleSignOut}
            onDeleteAccount={handleDeleteAccount}
            isAdmin={current.isAdmin === true}
          />
        );
      case "stats":
        return <StatsPage me={current} colors={colors} />;
      case "stats-entries":
        return <StatsEntriesPage me={current} colors={colors} who={route.who} />;
      case "stats-answers":
        return <StatsAnswersPage me={current} colors={colors} who={route.who} />;
      case "stats-photos":
        return <StatsPhotosPage me={current} colors={colors} who={route.who} />;
      case "stats-voices":
        return <StatsVoicesPage me={current} colors={colors} who={route.who} />;
      case "map":
        return <MapPage me={current} colors={colors} focusFoodId={route.food} focusPlayId={route.play} focusFlagId={route.flag} focusSchedulePlaceId={route.place} opensTravel={route.travel} opensRegister={route.register} />;
      case "gifts":
        return <GiftsPage me={current} colors={colors} />;
      case "gift-box":
        return <GiftBoxPage me={current} colors={colors} focusGiftId={route.item} />;
      case "gift-shop":
        return <GiftShopPage me={current} colors={colors} startsAtPass={route.pass} />;
      case "foods":
        return <FoodDex me={current} colors={colors} focusItemId={route.item} />;
      case "food":
        return <FoodPost key={route.id} id={route.id} me={current} colors={colors} focusCommentId={route.comment} />;
      case "food-edit":
        return <FoodEdit key={route.id} id={route.id} me={current} />;
      case "plays":
        return <PlayDex me={current} colors={colors} focusItemId={route.item} />;
      case "booth":
        return <BoothArchivePage me={current} colors={colors} focusSheetId={route.sheet} />;
      case "booth-new":
        return (
          <BoothPage key={route.edit ?? route.jam ?? route.preset ?? route.draft ?? "new"} me={current} editId={route.edit} jamId={route.jam} presetId={route.preset} draftId={route.draft} />
        );
      case "booth-jam":
        return <BoothJamPage key={route.id} me={current} colors={colors} jamId={route.id} />;
      case "pet":
        return <PetPage key={route.mine ? "mine" : "partner"} me={current} startMine={route.mine} />;
      case "pet-meet":
        return <MeetPage key={route.at ?? "home"} me={current} startAt={route.at} />;
      case "patch-notes":
        return <PatchNotes />;
      case "decide-new":
        return <NewQuestion key={route.example} example={questionExampleOf(route.example)} />;
      case "question":
        return (
          <QuestionDetail
            key={route.id}
            id={route.id}
            user={user}
            partner={partner}
            colors={colors}
          />
        );
      default: {
        const day = route.name === "diary" ? route.day : undefined;
        const side = route.name === "diary" ? route.side : undefined;
        const comment = route.name === "diary" ? route.comment : undefined;
        const write = route.name === "diary" && route.write === true;
        const answers = route.name === "diary" && route.answers === true;
        return (
          <Diary me={current} initialDay={day} initialSide={side} focusComment={comment} initialWrite={write} initialAnswers={answers} colors={colors} />
        );
      }
    }
  };

  if (route.name === "kakao-callback") return <KakaoCallback onSignedIn={async () => void (await resetAll())} />;
  // 앱 심사와 로그인 전 이용자도 읽을 수 있게 로그인 없이 연다.
  if (route.name === "policy" && !me) return <PolicyPage page={route.page} />;

  return (
    <>
      {/* 연인 키우기 방과 지도는 시계 뒤까지 채우고 스크롤되지 않아서 덮지 않는다. */}
      {/* 쌓아 둔 화면은 저마다 띠를 따로 둔다. 띠가 화면 밖에 하나만 있으면 밀어서 뒤로 갈 때 띠만 제자리에 남아 화면 가장자리 그림자가 거기서 끊긴다. */}
      {!isFullScreen && !(me && isStacked) && <StatusBarCover />}
      {isProvidersFailed && (
        <button
          type="button"
          disabled={providersQuery.isFetching}
          onClick={() => void providersQuery.refetch()}
          className="fixed inset-x-0 top-0 z-50 bg-thread px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 text-center font-sans text-[13px] text-paper enabled:active:opacity-80"
        >
          {providersQuery.isFetching ? "다시 연결하는 중" : "서버에 연결하지 못했어요. 누르면 다시 연결해요"}
        </button>
      )}
      {me === undefined &&
        (isMeFailed ? (
          <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-16">
            <LoadState query={meQuery} className="" />
          </main>
        ) : (
          <Loading />
        ))}
      {me === null &&
        (route.name === "invite" ? (
          <InviteLanding me={null} providers={providers} onConfirm={continueJoin} onSignedIn={handleSignedIn} />
        ) : (
          <LoginScreen providers={providers} onSignedIn={handleSignedIn} />
        ))}
      {isLinkedScreen && me?.partner && me.couple && (
        <LinkedScreen user={me.user} partner={me.partner} startedOn={me.couple.startedOn} today={me.today} colors={colorsOf(me.user, me.partner, devKey)} />
      )}
      {me && !isLinkedScreen && (
        // 사람이 바뀌면 화면 상태를 처음부터 다시 만든다.
        <div key={me.user.id} className={tabSpace}>
          {isStacked ? (
            <ScreenStack
              screens={screens}
              swipeEnabled={webSwipe && !isOverlayOpen && !hasLeaveGuard}
              // Android는 왼쪽 끝에서 미는 손짓을 시스템이 받아 뒤로 가기로 넘긴다.
              touchSwipe={!appMoves.swipes && !IS_ANDROID_SHELL}
              appSlides={appMoves.slides}
              slidesIn={webSlideIn}
              slidesUp={IS_NATIVE_SHELL}
              render={path => {
                const screenRoute = parseRoute(path);
                return (
                  <>
                    {needsStatusBarCover(screenRoute) && <StatusBarCover />}
                    {renderPage(me, screenRoute)}
                    {/* 앱바를 숨기는 화면이 옆으로 들어오고 나가는 동안, 밑에 깔린 앞 화면에는 앱바가 그대로 보이게 한다. */}
                    {IS_ANDROID_SHELL && hidesTabBarOn(route) && !hidesTabBarOn(screenRoute) && renderBar(screenRoute)}
                  </>
                );
              }}
              onBackDecided={raiseTabBarEarly}
            />
          ) : (
            renderPage(me, route)
          )}
          {me.partner && me.couple && !isWorking && (
            <PokeWatcher myId={me.user.id} partnerName={me.partner.nickname} isQuiet={me.quietMode ?? false} muted={me.pushMuted?.includes("poke") ?? false} />
          )}
          {me.partner && me.couple && !isWorking && (
            <SuperPokeWatcher partnerName={me.partner.nickname} isQuiet={me.quietMode ?? false} muted={me.pushMuted?.includes("poke") ?? false} />
          )}
          {me.partner && me.couple && !me.user.leavingOn && !isWorking && (
            <InboxWatcher partnerName={me.partner.nickname} isQuiet={me.quietMode ?? false} muted={me.pushMuted ?? NO_MUTED} nightQuiet={me.nightQuiet ?? false} />
          )}
          {me.partner && me.couple && !me.user.leavingOn && <ChangeWatcher isWorking={isWorking} isHeld={isWorking && !workMode.isSyncOn} />}
          {me.partner && me.couple && !me.user.leavingOn && !isWorking && (
            <GiftWatcher partnerName={me.partner.nickname} partnerColor={colorsOf(me.user, me.partner, devKey).partner} />
          )}
          {me.partner && me.couple && !me.user.leavingOn && <AttendanceWatcher isHeld={isWorking} />}
          {me.partner && me.couple && !me.user.leavingOn && me.quietMode && !isWorking && <QuietVignette />}
          {HAS_NATIVE_BRIDGE && <WidgetSync userId={me.user.id} isLinked={Boolean(me.partner && me.couple) && !me.user.leavingOn} />}
          {!HAS_NATIVE_TAB_BAR && !hidesTabBar && !isOverlayOpen && renderBar(route)}
          {HAS_NATIVE_TAB_BAR && isBarMini && !isOverlayOpen && <MiniBar route={route} waiting={waiting} unopened={unopened} />}
        </div>
      )}
      {providers?.dev && (
        <DevModeFab
          current={me ? devKey : me === null ? "guest" : undefined}
          onSelect={switchMode}
          // 연인 키우기는 오른쪽 아래에 기록 버튼이, 채팅은 입력칸이 있어서 한 칸 올린다.
          raise={["pet", "pet-meet", "chat"].includes(route.name) || !(hidesTabBar || HAS_NATIVE_TAB_BAR) ? 1 : 0}
        />
      )}
    </>
  );
};
