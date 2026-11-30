# 운명의 실 iOS 앱

SwiftUI로 만든 껍데기 앱이다. 화면은 모두 웹(`apps/web`)이 그리고, 앱은 탭바와 애플 로그인과 햅틱처럼 웹이 못 하는 일만 맡는다.

## 열기와 실행

```bash
open apps/ios/ThreadOfDestiny.xcodeproj
```

- 서명 팀(`S45V953HK5`)은 프로젝트에 들어 있다. 다른 팀으로 빌드하려면 Signing & Capabilities에서 Team을 바꾼다.
- Debug와 Release 모두 운영 웹(`https://thread-of-destiny.cdd.co.kr`)을 연다. 주소는 `Config/Debug.xcconfig`, `Config/Release.xcconfig`의 `TOD_BASE_URL`이다.
- 맥의 `pnpm dev`를 보려면 Debug의 `TOD_BASE_URL`을 바꾼다. 시뮬레이터는 `http://localhost:5173`, 실제 기기는 맥의 내부 IP(`http://192.168.x.x:5173`)를 적는다.
- 소스 폴더(`ThreadOfDestiny/`)는 Xcode의 폴더 동기화 그룹이라 파일을 더하거나 지워도 프로젝트 파일을 고칠 필요가 없다.

## 애플 로그인 준비

- 번들 ID는 `kr.co.cdd.threadofdestiny`다. Apple Developer의 App ID에 Sign in with Apple을 켜고(Enable as a primary App ID), 서버 `.env`의 `APPLE_CLIENT_IDS`에 이 번들 ID를 넣는다.
- 웹용 Services ID(`kr.co.cdd.threadofdestiny.web`)는 Primary App ID로 이 App ID를 골라 묶는다. 그래야 앱과 웹에서 같은 사람이 같은 계정으로 들어간다.
- 시뮬레이터에서 애플 로그인을 하려면 시뮬레이터 설정 앱에서 Apple 계정에 로그인해 둔다.

## 카카오 로그인 준비

- 카카오 iOS SDK(`KakaoSDKAuth`, `KakaoSDKUser`)를 Swift Package로 쓴다. 네이티브 앱 키는 `Config/Shared.xcconfig`의 `KAKAO_NATIVE_APP_KEY`이고, Info.plist의 URL scheme(`kakao<키>`)으로도 들어간다.
- Kakao Developers의 플랫폼 > iOS에 번들 ID `kr.co.cdd.threadofdestiny`를 등록해야 SDK 로그인이 된다.
- 서버 `.env`에 `KAKAO_APP_ID`가 있어야 웹이 앱 로그인을 쓴다(`/api/auth/providers`의 `kakaoNative`). 없으면 앱 안에서 카카오 웹 로그인 페이지를 연다.

## 웹과 주고받는 메시지

웹은 `window.webkit.messageHandlers.tod.postMessage({ type, ... })`로 부르고, 답은 Promise로 받는다(`apps/web/src/shell.ts`). 앱에서는 `WebShell.handle`이 받는다.

| type | 보내는 값 | 앱이 하는 일 |
| --- | --- | --- |
| `appleSignIn` | `nonce`: 원문 nonce의 sha256(hex) | 네이티브 애플 로그인을 띄우고 id_token을 돌려준다. 사용자가 닫으면 `canceled`로 reject한다 |
| `kakaoSignIn` | 없음 | 카카오톡(없으면 카카오 계정 창)으로 로그인하고 액세스 토큰을 돌려준다. 사용자가 그만두면 `canceled`로 reject한다 |
| `state` | `path`, `showTabs`, `waiting` | 탭바의 선택 탭과 배지를 맞춘다. 로그인, 닉네임 설정, 초대처럼 연결 전 화면에서는 탭바를 숨긴다 |
| `haptic` | `kind`: `success` `warning` `error` `selection` `light` `medium` `heavy` `soft` `rigid` | 같은 이름의 iOS 햅틱을 울린다 |

탭을 누르면 앱이 `window.todNavigate(path)`를 불러 웹이 새로 고치지 않고 화면만 바꾼다. 앱의 User-Agent에는 `ThreadOfDestinyApp`이 붙어서 웹이 자기 하단 앱바를 숨긴다.

## 앱 아이콘

`AppIcon.svg`는 웹의 `logo-square.svg`에서 그림자와 접힌 모서리를 빼고 종이를 꽉 채운 것이다. 다시 뽑을 때는 아래처럼 1024px로 렌더링하고 알파 채널을 없앤다.

```bash
qlmanage -t -s 1024 -o /tmp apps/ios/AppIcon.svg
sips -s format jpeg -s formatOptions 100 /tmp/AppIcon.svg.png --out /tmp/icon.jpg
sips -s format png /tmp/icon.jpg --out apps/ios/ThreadOfDestiny/Assets.xcassets/AppIcon.appiconset/icon-1024.png
```

## 앱스토어에 내기 전에

- 앱에 가입이 있어서 앱 안에서 회원 탈퇴를 할 수 있어야 한다. 애플 로그인 사용자는 탈퇴할 때 애플 토큰도 revoke해야 해서, 서버에 Sign in with Apple 키(`.p8`)가 필요하다.
