# 운명의 실 iOS 앱

SwiftUI로 만든 껍데기 앱이다. 화면은 모두 웹(`apps/web`)이 그리고, 앱은 탭바와 애플 로그인과 햅틱처럼 웹이 못 하는 일만 맡는다.

탭바는 iOS 기본 탭바(`UITabBarController`, `ShellTabBar.swift`)라서 iOS 26부터 리퀴드 글래스로 그려진다. 웹뷰 하나가 고른 탭의 빈 화면으로 옮겨 다니며 화면 끝까지 깔리고, 탭바는 그 위에 뜬다. 웹뷰를 탭 화면 밖에 두면 WebKit이 safe area를 웹에 넘기지 않는다. 탭 화면 안에서는 보이는 탭바 높이가 `env(safe-area-inset-bottom)`에 들어와서, 웹은 앱의 탭 첫 화면에서 그만큼 아래를 비운다.

## 열기와 실행

```bash
open apps/ios/ThreadOfDestiny.xcodeproj
```

- 서명 팀(`S45V953HK5`)은 프로젝트에 들어 있다. 다른 팀으로 빌드하려면 Signing & Capabilities에서 Team을 바꾼다.
- Debug와 Release 모두 운영 웹(`https://thread-of-destiny.cdd.co.kr`)을 연다. 주소는 `Config/Debug.xcconfig`, `Config/Release.xcconfig`의 `TOD_BASE_URL`이다.
- 맥의 `pnpm dev`를 보려면 Debug의 `TOD_BASE_URL`을 바꾼다. 시뮬레이터는 `http://localhost:5173`, 실제 기기는 맥의 내부 IP(`http://192.168.x.x:5173`)를 적는다. http 로컬 주소를 여는 ATS 예외(`NSAllowsLocalNetworking`)는 `Config/Info.plist`의 `#ifdef`로 Debug 빌드에만 들어간다.
- 소스 폴더(`ThreadOfDestiny/`)는 Xcode의 폴더 동기화 그룹이라 파일을 더하거나 지워도 프로젝트 파일을 고칠 필요가 없다.

## 애플 로그인 준비

- 번들 ID는 `kr.co.cdd.threadofdestiny`다. Apple Developer의 App ID에 Sign in with Apple을 켜고(Enable as a primary App ID), 서버 `.env`의 `APPLE_CLIENT_IDS`에 이 번들 ID를 넣는다.
- 웹용 Services ID(`kr.co.cdd.threadofdestiny.web`)는 Primary App ID로 이 App ID를 골라 묶는다. 그래야 앱과 웹에서 같은 사람이 같은 계정으로 들어간다.
- 시뮬레이터에서 애플 로그인을 하려면 시뮬레이터 설정 앱에서 Apple 계정에 로그인해 둔다.

## 카카오 로그인 준비

- 카카오 iOS SDK(`KakaoSDKAuth`, `KakaoSDKUser`)를 Swift Package로 쓴다. 네이티브 앱 키는 `Config/Shared.xcconfig`의 `KAKAO_NATIVE_APP_KEY`이고, Info.plist의 URL scheme(`kakao<키>`)으로도 들어간다.
- Kakao Developers의 플랫폼 > iOS에 번들 ID `kr.co.cdd.threadofdestiny`를 등록해야 SDK 로그인이 된다.
- 서버 `.env`에 `KAKAO_APP_ID`가 있어야 웹이 앱 로그인을 쓴다(`/api/auth/providers`의 `kakaoNative`). 없으면 앱 안에서 카카오 웹 로그인 페이지를 연다.

## 앱에서 열기

웹의 "앱에서 열기" 버튼(초대 확인 화면, 초대 보내는 화면)은 `threadofdestiny://open?path=<우리 주소>`로 앱을 연다. 주소 스킴은 `Config/Info.plist`의 `CFBundleURLTypes`에 있고, `WebShell.open(url:)`이 path를 앱 안에서 연다. 앱이 없어서 1.6초 안에 화면이 넘어가지 않으면 웹이 App Store로 보낸다(`apps/web/src/features/onboarding/appLink.ts`). 1.0.6 이하 앱은 이 스킴을 몰라서 App Store 페이지가 열린다.

## 웹과 주고받는 메시지

웹은 `window.webkit.messageHandlers.tod.postMessage({ type, ... })`로 부르고, 답은 Promise로 받는다(`apps/web/src/shared/lib/shell.ts`). 앱에서는 `WebShell.handle`이 받고, 아래 표에 없는 것은 `NativeFeatures.handle`이 받는다. 메인 프레임이면서 출처(scheme, host, port)가 `TOD_BASE_URL`과 같은 메시지만 받는다. 앱 안에서 연 카카오 페이지나 iframe이 보낸 메시지는 오류로 reject한다.

앱 버전마다 되는 기능이 달라서 웹은 `appInfo`의 `capabilities`에 있는 메시지만 보낸다(`apps/web/src/shared/lib/nativeApp.ts`). 앱을 다시 내지 않고 웹 배포만으로 기능을 붙이려고 범용 기능을 미리 열어 둔다.

| type | 보내는 값 | 앱이 하는 일 |
| --- | --- | --- |
| `appleSignIn` | `nonce`: 원문 nonce의 sha256(hex) | 네이티브 애플 로그인을 띄우고 `{ idToken, code }`를 돌려준다. 예전 앱은 id_token 문자열만 돌려준다. 사용자가 닫으면 `canceled`로 reject한다 |
| `kakaoSignIn` | 없음 | 카카오톡(없으면 카카오 계정 창)으로 로그인하고 액세스 토큰을 돌려준다. 사용자가 그만두면 `canceled`로 reject한다 |
| `state` | `path`, `bar`, `edge`, `tabs`, `canSwipeBack`, `slideBack`, `motion`, `barMinimize` (예전 앱용 `tabBar`, `overlayDim`, `showTabs`, `waiting`) | 탭바의 탭 목록과 선택 탭과 배지를 맞춘다. `tabs[].icon`은 웹 하단 앱바와 같은 아이콘의 SVG 경로(`d`, `width`)이고, 앱이 직접 그린다. 못 그리면 `symbol`의 SF Symbol을 쓴다. 탭바는 `bar`가 `shown`일 때만, 곧 탭 첫 화면에서 팝업이 없을 때만 보이고 아니면 아래로 내린다. 캘린더에서는 달력을 만지는 동안에도 내리고, 줄어든 앱바 버튼은 웹이 그린다. iOS 탭바는 손가락으로 스크롤할 때만 줄고 코드로는 줄일 수 없기 때문이다. 소곤소곤은 탭으로 열어도 앞 화면 위에 쌓이는 화면이라 내린다. `edge`가 `shown`이면 상태 표시줄 밑을 지나가는 내용을 iOS 26의 가장자리 효과로 흐리게 가린다. 지금 웹은 페이지 머리를 상태 표시줄 밑에 붙여 두고 그 자리를 불투명한 띠로 덮어서 `edge`를 보내지 않는다. 그래서 효과는 꺼져 있다. 1.1.1 이하 앱은 `bar`를 몰라서 `tabBar`(연결 전 화면에서 숨김)와 `overlayDim`(팝업 동안 덮는 막)을, 1.1.0 (2) 이하 앱은 `showTabs`를 본다. `motion`은 화면이 옆으로 움직이는 빠르기와 뒤로 갈지 정하는 기준이고(웹 `screenStack.ts`의 `SLIDE_MOTION`), `barMinimize`(`onScrollDown` `onScrollUp` `never` `automatic`)는 iOS 26에서 스크롤할 때 탭바를 줄이는 방식이다. 보내지 않으면 `onScrollDown`이다 |
| `slideIn`, `slideBack` | 없음 | 새 화면이 들어오는 것과 뒤로 가기 버튼으로 나가는 것을 앱이 옮긴다. 앱이 맡았으면 `true`를 돌려준다. 아래 "화면이 들어오고 나가는 움직임"을 본다 |
| `haptic` | `kind`: `success` `warning` `error` `selection` `light` `medium` `heavy` `soft` `rigid` | 같은 이름의 iOS 햅틱을 울린다 |
| `pushRegister` | 없음 | 알림 권한을 묻고 APNs 토큰과 환경(`sandbox`, `production`)을 돌려준다 |
| `appInfo` | 없음 | 앱 버전, 빌드, iOS 버전, `capabilities`, 알림 권한 상태를 돌려준다 |
| `setBadge` | `count` | 앱 아이콘 숫자를 바꾼다. 0이면 지운다 |
| `scheduleLocal` | `id`, `at`(밀리초), `title`, `body`, `path`, `repeats`, `thread`, `present` | 기기 안 알림을 예약한다. 같은 id면 바꾼다. `present`는 아래 "보고 있을 때 온 알림"을 본다 |
| `cancelLocal`, `listLocal` | `ids` 또는 `all` | 예약한 알림을 지우거나 id 목록을 돌려준다 |
| `openSettings` | `target`: `app` `notifications` | 설정 앱의 해당 화면을 연다 |
| `share` | `text`, `url`, `imageUrl` | 공유 창을 띄우고 실제로 보냈는지 돌려준다 |
| `saveImage` | `url` | 사진 보관함에 저장한다. 권한이 없으면 `denied`로 reject한다 |
| `copy` | `text` | 클립보드에 넣는다 |
| `openInApp`, `openExternal` | `url` | 앱 안 Safari 화면이나 시스템 브라우저로 연다 |
| `requestReview` | 없음 | 앱스토어 평가 창을 띄운다. iOS가 횟수를 제한한다 |
| `setTheme` | `theme`: `system` `light` `dark`, `colors` | 상태 표시줄과 탭바 색을 맞추고 다음 실행을 위해 저장한다. `colors`는 앱이 직접 칠하는 색(`paper` `thread` `line`)마다 `light`와 `dark`의 `#rrggbb`를 담고, 앱은 저장해 두었다가 다음 실행부터 쓴다. 웹은 `colors.ts`의 `SHELL_COLORS`를 보낸다 |
| `shake` | `durationMs`, `amplitude`, `frames`, `beatMs`, `intensity` | 탭바까지 창 전체를 흔들고 진동을 울린다. `frames`는 창이 고르게 지나갈 자리(`[x, y]` pt), `beatMs`는 진동 간격, `intensity`는 진동 세기(0~1)다. `frames`가 없으면 `amplitude` 폭으로 앱이 만든 모양대로 흔든다 |
| `location` | `action`: `start`(`prompt`, `accuracy`, `distanceFilter`, `headingFilter`) `stop` | 기기 위치와 방향을 받기 시작하거나 멈춘다. `start`는 권한 상태(`granted` `pending` `denied` `undetermined`)를 돌려준다. `accuracy`와 `distanceFilter`는 m, `headingFilter`는 도이고, 보내지 않으면 10m, 10m, 1도다 |
| `calendar` | `action`: `status` `request` `list` `events`(`from`, `to`, `calendarIds`) `create`(`calendarId`, `title`, `location`, `memo`, `url`, 때) `update`(`id`, `span`, 바꿀 값) `delete`(`id`, `span`) | 휴대폰 캘린더를 읽고 고친다. `status`는 묻지 않고, `request`는 권한을 묻고 상태(`granted` `denied` `undetermined`)를 돌려준다. `list`는 캘린더의 `id` `title` `account` `color` `isWritable`을, `events`는 반복 일정을 회차로 푼 일정을 `title` `location` `memo` `url` 등과 함께 돌려준다. `memo`와 `url`을 읽고 `url`을 저장하는 것은 `capabilities`에 `calendarDetails`가 있는 앱부터다. 시각이 있으면 `startAt`과 `endAt`(밀리초 epoch), 종일이면 마지막 날을 포함한 `startsOn`과 `endsOn`이 들어 있다. 앞뒤로 하루쯤 넘치는 일정도 섞여 와서 웹이 거른다. `create`와 `update`의 때는 `isAllDay`와 함께 `events`와 같은 꼴로 보낸다. `update`는 보낸 값만 바꾸고, 반복 일정은 `span`이 `future`면 그 회차부터 모두 바꾼다. `delete`는 `capabilities`에 `calendarDelete`가 있는 앱부터 되고, `span`은 `update`와 같다. 지우면 `deleted`를, 이미 없는 일정이면 `gone`을 돌려준다. `update`와 `delete`는 `isEditable`이 아닌 일정을 거절한다. 웹은 `isWritable`과 `isEditable`이 있을 때만 추가와 수정을 보여서, 읽기만 하는 1.3.6 (1)에서는 나오지 않는다. 캘린더가 바뀌면 `calendar` 이벤트로 `changed`를 보낸다 |
| `widgetState` | 없음 | 위젯에 넘겨 둔 것을 돌려준다. `hasToken`은 위젯 토큰이 있는지, `assetsKey`는 갖고 있는 그림의 key다 |
| `widgetSession` | `token`: 위젯 토큰이나 `null` | 위젯이 서버를 부를 때 쓸 토큰을 App Group에 둔다. 앞의 토큰과 다르면 그림과 받아 둔 요약을 지우고, `null`이면 모두 지운다 |
| `widgetAssets` | `key`, `images`: 이름과 PNG data URL의 짝 | 위젯에 그릴 그림을 App Group 폴더에 통째로 바꿔 넣는다 |
| `widgetCalendars` | `ids`: 휴대폰 캘린더의 id 목록 | 캘린더 위젯에 겹쳐 보일 휴대폰 캘린더를 App Group에 둔다. 앞의 값과 다를 때만 위젯을 다시 그린다 |
| `widgetLabelScale` | `scale`: 0.5에서 1.5 사이의 수 | 캘린더 위젯의 일정 이름에 곱할 배율을 App Group에 둔다. 앞의 값과 다를 때만 위젯을 다시 그린다 |
| `widgetWeekStart` | `start`: 일요일이면 0, 월요일이면 1 | 캘린더 위젯의 한 주를 시작하는 요일을 App Group에 둔다. 앞의 값과 다를 때만 위젯을 다시 그린다 |
| `map` | `action`: `show` `hide` `head` `scene` `trips` `fit` `focus` `follow` `me` `flags` `markers` `camera` `gestures`와 그 값 | 지도 화면의 네이티브 카카오 지도를 다룬다. 아래 "네이티브 지도"를 본다 |
| `setInAppHosts` | `hosts`: 도메인 목록 | 앱 안에서 열 외부 도메인을 바꾼다(하위 도메인 포함). 카카오 도메인은 기본으로 들어 있다. 앱에 박아 둔 후보(`kakao.com` `kakao.co.kr` `daum.net` `apple.com`와 그 하위 도메인) 밖의 도메인은 버린다 |

앱에서 웹으로는 네 가지를 부른다.

- `window.todNavigate(path)`: 탭을 누르거나 알림, 링크로 들어왔을 때 웹이 새로 고치지 않고 화면만 바꾼다.
- `window.todSwipeBack(phase)`: 화면이 빠지는 단계를 알리고 답(Promise)을 기다린다. 아래 "화면이 들어오고 나가는 움직임"을 본다.
- `window.todSlideIn()`: 새 화면을 밀어 넣기 전에 웹이 그 화면을 그리게 하고 답(Promise)을 기다린다.
- `window.todNative.emit(type, payload)`: 앱에서 생긴 일을 알린다. 웹은 `onNative`(`shell.ts`)로 듣는다. 웹이 첫 `state`를 보내기 전에 생긴 이벤트는 모아 두었다가 그때 보낸다.

| 이벤트 | payload | 언제 |
| --- | --- | --- |
| `push` | 푸시의 userInfo(`aps`, `path` 등) | 앱을 보고 있을 때 푸시가 왔다 |
| `pushOpened` | 같음 | 사용자가 알림을 눌렀다 |
| `map` | `event`: `ready`, `error`(`message`), `tap`(`id`: `pin:mine` `pin:partner` `trip:<id>` `<층>:<id>`), `unfollow`, `camera`(`lat` `lng` `level` `rotation` `byUser`), `press`(`kind`: `tap` `long`, `lat` `lng`) | 네이티브 지도가 떴거나 못 떴거나 마커를 눌렀거나, 카메라가 멈췄거나 빈 곳을 눌렀다 |

앱의 User-Agent에는 `ThreadOfDestinyApp`이 붙어서 웹이 자기 하단 앱바를 숨긴다.

우리 웹의 메인 프레임이 마이크나 카메라를 쓸 때는 웹뷰가 다시 묻지 않고, iOS 권한 창만 처음에 한 번 뜬다. 카메라는 `capabilities`에 `camera`가 있는 앱에서만 된다.

### 보고 있을 때 온 알림

앱을 보고 있을 때 온 원격 푸시는 배너와 소리 없이 알림 센터에만 남기고, 기기가 예약한 알림은 배너와 소리로 알린다. 알림에 `present`가 실려 있으면 그 목록(`banner` `sound` `list` `badge`)대로 띄운다. 빈 목록이면 아무것도 띄우지 않는다. 원격 푸시는 서버가 payload의 맨 위에 `path`와 나란히 넣고, 예약 알림은 웹이 `scheduleLocal`에 넣는다. 웹이 받는 `push` 이벤트의 payload에도 `present`가 그대로 실린다.

서버는 일정 알림에 `present`를 실어서 보고 있어도 배너와 소리로 알린다(`core.PresentBanner`). `present`는 1.3.4 (3)부터 따르고 `capabilities`에는 따로 없어서, 웹은 앱 버전으로 배너가 뜨는 앱을 가려 토스트를 겹쳐 띄우지 않는다(`inboxToast.ts`의 `followsPushPresent`).

## 화면이 들어오고 나가는 움직임

WKWebView는 웹이 옮기는 화면을 60Hz로만 그려서, 화면이 옆으로 들어오고 나가는 움직임은 앱이 직접 그린다(`ScreenSlide.swift`, 웹은 `ScreenStack.tsx`). 웹은 앞 화면을 지우지 않고 숨겨 두기 때문에 화면마다 웹뷰를 따로 띄우지 않는다.

iPhone은 `Info.plist`의 `CADisableMinimumFrameDurationOnPhone`이 있어야 앱의 움직임을 60Hz 넘게 보여 준다. 움직임마다 `SlideMotion.frameRate`로 120Hz를 바란다고 적는다.

밀어서 뒤로 갈 때:

- 웹은 돌아갈 앞 화면을 쌓아 뒀을 때 `state`의 `slideBack`을 켠다. 탭 첫 화면, 팝업이 열린 동안, 쓰던 내용이 있는 화면, 지도와 연인 키우기에서는 끈다.
- 밀기 시작하면 앱은 지금 화면을 그림으로 떠서 탭바까지 덮고 `todSwipeBack("begin")`을 부른다. 웹은 그 밑에 앞 화면을 보여 주고, 앞 화면이 탭 첫 화면이면 `bar`를 `shown`으로, 그 탭의 주소를 `path`로 보낸다. 화면을 옮기는 동안 앱은 탭바를 움직임 없이 바로 보이고 숨긴다.
- 앱은 그림을 손가락에 맞춰 밀고, 밑의 웹뷰와 탭바는 30%만큼 덜 움직인다. 손을 떼면 웹과 같은 기준으로 뒤로 갈지 정한다. 이 비율과 기준, 걸리는 시간과 곡선은 웹이 `state`의 `motion`으로 보낸 값이라, 웹 `screenStack.ts`의 `SLIDE_MOTION`만 고치면 앱도 따라온다. 앱의 `SlideMotion`에 있는 값은 `motion`을 보내지 않는 예전 웹에서만 쓰인다.
- 뒤로 가면 `todSwipeBack("back")`으로 웹이 `history.back()`을 하고, 아니면 그림이 제자리로 돌아온 뒤 `todSwipeBack("stay")`로 원래 화면을 다시 보여 준다. 웹이 다시 그렸다고 답한 뒤에 그림을 걷는다.

뒤로 가기 버튼으로 나갈 때는 웹이 `slideBack`을 보낸다. 앱은 손을 뗀 뒤와 같은 순서로 그림을 끝까지 뺀다. 앱이 맡지 못해 `false`를 돌려주면 웹이 움직임 없이 돌아간다.

새 화면이 들어올 때:

- 웹은 새 화면을 보이지 않게 깔고 앞 화면을 그대로 보여 준 채 `slideIn`을 보낸다.
- 앱은 그 모습을 그림으로 떠서 밑에 깔고, 웹뷰와 탭바를 오른쪽 화면 밖으로 옮긴 뒤 `todSlideIn()`을 부른다. 웹이 새 화면으로 바꿔 그렸다고 답하면 웹뷰를 통째로 밀어 넣는다. 웹뷰가 살아 있는 채로 움직여서 들어오는 도중에 받은 데이터도 그대로 보인다.
- 앱이 `todSlideIn()`을 부르지 않으면 웹은 0.6초 뒤 움직임 없이 새 화면을 보여 준다.

`capabilities`에 `swipeBack`이 없는 예전 앱에서는 웹이 터치를 직접 받아 화면을 밀고, `slideIn`과 `slideBack`이 없는 앱에서는 들어오고 버튼으로 나가는 움직임을 웹이 CSS로 그린다.

## 네이티브 지도

지도 화면은 `capabilities`에 `map`이 있으면 카카오 JavaScript 지도 대신 카카오맵 iOS SDK(`KakaoMapsSDK-SPM`)로 그린다(`NativeMap.swift`, 웹은 `NativeMapLayer.tsx`).

- 지도 뷰는 웹뷰 안 맨 아래에 깔리고, 웹은 지도 칸과 문서 배경을 비워서 지도가 비쳐 보이게 한다. 뒤로 가기 같은 버튼은 웹이 그대로 그린다. 웹은 버튼 자리(`data-map-block`)를 `show`로 알리고, `ShellWebView`는 그 밖의 지도 칸 터치를 지도로 넘긴다.
- 핀, 수단, 이름표, 하트의 생김새는 웹 컴포넌트(`mapMarkers.tsx`)가 정한다. 웹이 HTML을 보내면 `MapSprites.swift`가 화면에 붙이지 않은 웹뷰에서 웹과 같은 스타일시트와 글꼴(`head`)로 그려 그림으로 뜬다. CSS 애니메이션은 시각을 옮겨 가며 여러 장으로 떠서 차례로 바꿔 보여 준다.
- 움직이지 않는 마커는 `markers`(`capabilities`의 `mapMarkers`)로 보낸다. 웹이 층 이름(`layer`)과 그리는 순서(`z`), 마커마다 `id` `lat` `lng` `sprite` `rank` `clickable` `transform` `rotation`을 정하고, 앱은 그 층을 통째로 그 목록에 맞춘다. 앱이 정한 층의 순서는 me 10, pins 20, trips 30, tripLabels 40, meeting 50이라 `z`로 그 사이에 끼울 수 있다. 새 마커 종류는 앱을 고치지 않고 이 통로로 그린다.
- 카메라는 `camera`(`capabilities`의 `mapCamera`)로 옮긴다. `at` `level` `rotation` `tilt` `durationMs` 중 준 것만 바꾸고, `at`을 주지 않으면 따라가던 것을 계속 따라간다. 손짓은 `gestures`로 `pan` `zoom` `rotate` `tilt` 같은 SDK 손짓 이름마다 켜고 끈다. `fit`은 `level`과 `edge`, `focus`와 `follow`는 `level`로 앱에 정해 둔 확대 단계와 여백을 바꿀 수 있다.
- 수단의 자리는 웹이 계산해서 1초마다(1분 안에 닿거나 부스터를 쓰는 동안은 0.1초마다) 보내고, 앱은 다음 소식까지 그 빠르기로 옮긴다.
- 지도가 인증에 실패하거나 뜨지 못하면 `map` 이벤트의 `error`를 보내고, 웹은 카카오 JavaScript 지도로 돌아간다.
- Kakao Developers의 앱에서 카카오맵을 켜야 네이티브 앱 키(`KAKAO_NATIVE_APP_KEY`)로 지도가 뜬다. 번들 ID는 카카오 로그인과 같이 플랫폼 > iOS에 등록한 것을 쓴다.

## 홈 화면 위젯

위젯은 `ThreadWidgetsExtension` 타깃(`ThreadWidgets/`)에 있고, 앱과는 App Group `group.kr.co.cdd.threadofdestiny`로 토큰과 그림을 나눈다. 둘이 같이 쓰는 코드는 `Shared/`에 둔다.

- 위젯은 웹뷰의 로그인 정보를 못 읽는다. 그래서 웹이 서버에서 위젯 토큰을 따로 받아 `widgetSession`으로 앱에 넘긴다(`apps/web/src/features/widget/widget.ts`). 이 토큰으로는 `GET /api/widget`의 요약 읽기와 `POST /api/widget/poke`만 된다.
- 캐릭터는 웹의 `parts.js`가 SVG로 그려서 위젯이 직접 그리지 못한다. 웹이 PNG로 만들어 `widgetAssets`로 넘기고(`apps/web/src/features/widget/components/widgetAssets.tsx`), 위젯은 그 파일을 읽는다. 캐릭터 모습이 바뀔 때만 다시 보낸다.
- 그림 이름은 `mine-full-normal`, `partner-head`, `poke-idle`, `traveler-rabbit`, `icon-foodbook` 같은 꼴이다. `mine`은 상대가 돌보는 내 캐릭터, `partner`는 내가 돌보는 상대 캐릭터다. 웹에서 이름이나 크기를 바꾸면 위젯의 `WidgetAssets.image("…")` 쪽도 같이 고친다.
- 캘린더 위젯(`CalendarWidget.swift`)의 꾸미기 무늬는 웹이 색 없는 틀(`apps/web/src/features/widget/decoMasks.ts`)을 `deco-tape2-check-100` 같은 이름의 그림으로 넘기고, 위젯이 서버가 준 색을 입힌다. 끝의 수는 불투명도에 곱할 비율(%)이다. 테이프는 날짜 숫자 위쪽인 칸 맨 위에 높이 6pt로 붙인다. `deco-tape-…`는 테이프를 숫자 뒤에 높이 9pt로 깔던 앱이 찾는 이름이라, 웹이 같은 틀을 그 크기로 키워 함께 넘긴다. 무늬를 더할 때는 웹의 `decos.ts`와 `decoMasks.ts`만 고치고 `ASSETS_VERSION`을 올리면 되고, 앱은 다시 내지 않는다. 아직 받지 못한 무늬는 색만 칠한다.
- 캘린더 위젯의 폰 일정은 위젯이 `Shared/PhoneCalendar.swift`로 직접 읽는다(`PhoneItems.swift`). 앱의 캘린더 권한을 같이 쓰고, 읽은 일정은 파일에 남기지 않는다. 날짜로 바꾸고 거르는 규칙은 웹의 `phoneEvents.ts`와 맞춘다.
- 위젯마다 서버를 따로 부르지 않게, 20초 안에 받은 요약은 App Group의 파일에서 읽는다. 연결이 끊기면 마지막으로 받은 요약을 그린다.
- 문구와 누르면 열 주소는 위젯 코드에 있고, 서버가 요약의 `texts`와 `links`에 같은 key로 보낸 것이 있으면 그것을 쓴다(`WidgetCopy.swift`, 서버 `widget.go`의 `widgetTexts`와 `widgetLinks`). 문구나 주소만 바꿀 때는 서버만 배포한다. key와 원래 값은 위젯 코드에서 `text("`와 `link("`로 찾는다. 문구의 `{count}` 같은 자리는 위젯이 채우고, `{partner:이/가}`는 값 뒤에 받침에 맞는 조사를 붙인다.
- 화면에 음식 카테고리를 더하면 서버 `widgetTexts`에 `food.category.<id>`로 이름을 넣는다. 넣지 않으면 위젯에 id가 그대로 보인다.
- 위젯 고르기 화면의 이름과 설명, 요약을 못 받았을 때의 안내(`WidgetNotice`)는 서버가 바꿀 수 없다.
- 요약을 다시 받는 간격은 서버가 `refreshSeconds`로 정한다. 위젯은 5분에서 6시간 사이의 값만 따르고, 값이 없으면 15분이다.
- 위젯 타깃은 App Group capability가 필요하다. 자동 서명이 App ID `kr.co.cdd.threadofdestiny.widgets`와 App Group을 만들어 준다.
- 글꼴은 `ThreadWidgets/KyoboHand.otf`다. 글꼴 가족 이름이 없는 파일은 iOS가 등록하지 않아서 이름을 채운 파일을 쓴다.

## 앱 아이콘

`AppIcon.svg`는 웹의 `logo-square.svg`에서 그림자와 접힌 모서리를 빼고 종이를 꽉 채운 것이다. 다시 뽑을 때는 아래처럼 1024px로 렌더링하고 알파 채널을 없앤다.

```bash
qlmanage -t -s 1024 -o /tmp apps/ios/AppIcon.svg
sips -s format jpeg -s formatOptions 100 /tmp/AppIcon.svg.png --out /tmp/icon.jpg
sips -s format png /tmp/icon.jpg --out apps/ios/ThreadOfDestiny/Assets.xcassets/AppIcon.appiconset/icon-1024.png
```

## 앱스토어에 내기 전에

- 앱에 가입이 있어서 앱 안에서 회원 탈퇴를 할 수 있어야 한다. 애플 로그인 사용자는 탈퇴할 때 애플 토큰도 revoke해야 해서, 서버에 Sign in with Apple 키(`.p8`)가 필요하다.

## 앱스토어 배포

아카이브, 업로드, 스토어 이미지 교체, 심사 제출은 개인 도구인 `cdd-asc`로 한다. App Store Connect API 키와 설정은 `~/.config/appstoreconnect/`에 있고 저장소에는 두지 않는다. 처음 쓰는 맥이면 `cdd-asc doctor`로 키와 Xcode를 먼저 확인한다.

1. `Config/Shared.xcconfig`의 버전을 올리고 커밋한다. 스토어에 보이는 버전은 `MARKETING_VERSION`이고, 같은 버전으로 빌드만 다시 올릴 때는 `CURRENT_PROJECT_VERSION`을 올린다. `MARKETING_VERSION`을 올릴 때는 `CURRENT_PROJECT_VERSION`을 1로 되돌려서 빌드 번호를 버전마다 1부터 센다. 1.3.0까지는 버전이 바뀌어도 이어서 세서 10까지 갔다.
2. 화면이 바뀌었으면 스토어 이미지를 다시 뽑는다. DeviceHub에서 iPhone Duo를 펼쳐 둔 채로 저장소 루트에서 `pnpm promo`를 돌린다. 끝나면 `dist/promo` 아래 이미지를 열어서 빈 화면이나 팝업에 가린 장이 없는지 본다.
3. 사전 검사 결과와 실행할 일을 미리 본다. 이미 출시된 버전이거나 같은 빌드가 올라가 있으면 여기서 알려 준다. 이미지를 바꾸지 않는 배포에서는 `--screenshots`를 뺀다.

   ```bash
   cd apps/ios
   cdd-asc release --whats-new "새로운 기능 문구" --screenshots screenshots.json --dry-run
   ```

4. `--dry-run`을 빼고 실행한다. 아카이브, 업로드, 빌드 처리 대기, 버전 만들기, 문구 넣기, 스토어 이미지 교체, 심사 제출을 이어서 한다. Apple이 빌드를 처리하는 동안 기다려서 몇 분 걸린다.
5. `cdd-asc status`로 심사 상태를 본다. 출시 방식이 `AFTER_APPROVAL`이라 승인되면 바로 출시된다. 직접 출시하려면 4번에 `--release-type manual`을 붙인다.

- `screenshots.json`은 스토어의 기기 묶음과 `dist/promo`의 폴더를 잇는다. 아이폰은 `iphone`, 아이패드는 `ipad`, iPhone Duo는 펼친 화면인 `duo-inner`를 올린다. `duo-outer`와 대표 이미지 `header.png`는 이 설정에 없어서 올라가지 않는다.
- 같은 파일은 다시 올리지 않는다. `cdd-asc screenshots --dry-run`으로 스토어와 `dist/promo`가 얼마나 다른지 볼 수 있다.
- 새로운 기능 문구는 스토어에 그대로 보인다. 패치노트처럼 "~해요" 체로 쓴다.
- 심사에 내지 않고 TestFlight까지만 올릴 때는 `cdd-asc upload --wait`를 쓴다.
- 올린 뒤에 끊겼으면 `release`를 다시 돌리지 않는다. 같은 빌드가 이미 있어서 사전 검사에서 멈춘다. `cdd-asc submit --whats-new "…" --wait`로 이어 가면 이미 된 단계는 건너뛴다.
- 심사에 낸 뒤에는 스토어 이미지를 바꿀 수 없다. 바꾸려면 `cdd-asc cancel-review`로 제출을 거두고 `cdd-asc submit --screenshots screenshots.json`으로 다시 낸다. 심사 순서는 처음부터 다시 기다린다.
- 서명과 업로드는 Xcode에 로그인한 Apple 계정으로 한다.
- 반려 뒤 재제출은 App Store Connect 웹에서 한다.
