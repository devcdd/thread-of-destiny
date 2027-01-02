# 운명의 실 Android 앱

Kotlin으로 만든 껍데기 앱이다. 화면은 모두 웹(`apps/web`)이 그리고, 앱은 카카오와 애플 로그인, 푸시, 햅틱, 위치, 네이티브 지도처럼 웹이 못 하는 일만 맡는다. iOS 앱과 달리 탭바도 웹의 하단 앱바를 그대로 쓴다.

Android 10(API 29)부터 설치된다. Android System WebView가 111보다 낮으면 웹의 CSS를 그리지 못해서 업데이트하라는 안내를 띄운다.

## 열기와 실행

Android Studio에서 `apps/android` 폴더를 연다. 명령으로 빌드할 때는 Android Studio에 든 JDK를 쓴다.

```bash
cd apps/android
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
./gradlew installDebug
```

- Debug와 Release 모두 운영 웹(`https://thread-of-destiny.cdd.co.kr`)을 연다. 주소는 `gradle.properties`의 `tod.baseUrl`이다.
- 맥의 `pnpm dev`를 보려면 아래처럼 주소만 바꿔 설치한다. `localhost`와 에뮬레이터의 `10.0.2.2`에만 http로 접속할 수 있고, 이 예외는 Debug 빌드에만 들어간다(`src/debug/res/xml/network_security_config.xml`).

  ```bash
  adb reverse tcp:5173 tcp:5173
  ./gradlew installDebug -Ptod.baseUrl=http://localhost:5173
  ```

- Debug 빌드의 웹 화면은 맥 Chrome의 `chrome://inspect`에서 열어 본다.
- 고친 뒤에는 `./gradlew testDebugUnitTest lintDebug assembleRelease`를 돌린다. Release는 R8이 코드를 줄여서 Debug에서 안 보이던 문제가 나올 수 있다.

## 카카오 로그인과 지도 준비

- 카카오 로그인은 카카오 Android SDK(`v2-user`), 지도는 카카오맵 Android SDK(`com.kakao.maps.open`)를 쓴다. 네이티브 앱 키는 iOS와 같은 값이고 `gradle.properties`의 `tod.kakaoNativeAppKey`에 있다.
- Kakao Developers의 네이티브 앱 키에 Android 패키지명 `kr.co.cdd.threadofdestiny`와 키 해시를 등록해야 로그인되고 지도가 뜬다. 지도는 카카오맵 사용 설정도 켜져 있어야 한다. 키 해시는 서명 키마다 달라서 디버그 키, 업로드 키, Play 앱 서명 키 세 개를 모두 넣는다.

  ```bash
  # 디버그 키(비밀번호는 android). 업로드 키는 -keystore와 -alias를 바꾼다
  keytool -exportcert -alias androiddebugkey -keystore ~/.android/debug.keystore | openssl sha1 -binary | openssl base64
  # Play 앱 서명 키는 Play Console에 보이는 SHA-1을 키 해시로 바꾼다
  echo "AA:BB:…" | tr -d ':' | xxd -r -p | openssl base64
  ```

## 애플 로그인 준비

애플은 Android SDK가 없어서 브라우저 창(Custom Tab)에서 로그인한다. 애플은 결과를 https 주소에 form으로만 보내 주기 때문에 서버의 `POST /api/auth/apple/android`(`HandleAppleAndroidCallback`)가 받아서 `threadofdestiny://apple-signin`으로 앱에 넘긴다.

- 웹과 같은 Services ID(`kr.co.cdd.threadofdestiny.web`)를 쓴다. Apple Developer의 이 Services ID에 Return URL `https://thread-of-destiny.cdd.co.kr/api/auth/apple/android`를 추가한다.
- 서버 `.env`의 `APPLE_CLIENT_IDS`에 이 Services ID가 있어야 한다. 웹 로그인에 이미 쓰고 있으면 더 할 일이 없다.
- 애플은 localhost로 돌려보내지 않아서 로컬 웹을 여는 빌드에서는 애플 로그인을 끝까지 해 볼 수 없다.

## 푸시 준비

- Firebase 콘솔에서 패키지명 `kr.co.cdd.threadofdestiny`로 Android 앱을 등록하고 `google-services.json`을 `app/`에 넣는다. 이 파일의 값은 앱에 그대로 들어가는 공개 값이라 커밋한다. 파일이 없어도 앱은 빌드되고 `capabilities`에서 `pushRegister`와 `pushUnregister`만 빠진다.
- 서버 `.env`의 `FCM_SERVICE_ACCOUNT`에 서비스 계정 키를 넣는다. 이 키는 비밀 값이라 저장소에 두지 않는다. 적는 법은 `.env.example`에 있다.
- 기기는 등록 토큰이 아니라 Firebase 설치 ID로 가려낸다. 등록 토큰 API가 폐기 예정이라 서버도 `message.fid`로 보낸다(`server/internal/core/fcm.go`).
- 알림 채널은 `news` 하나다. 채널 id는 `strings.xml`의 `channel_id`와 서버의 `fcmChannel`이 같아야 한다.
- 앱을 보고 있을 때 온 푸시는 소리 없이 알림 목록에만 남긴다. `data.present`에 `banner`가 있으면 소리와 배너로 알리고, 빈 목록이면 띄우지 않는다. 서버가 `tag`를 붙인 알림(읽지 않은 대화)은 새로 쌓지 않고 앞의 것을 바꾼다.

## 웹과 주고받는 메시지

앱은 `window.todAndroid`를 `tod.baseUrl`과 출처가 같은 페이지에만 넣는다. 웹이 `{ id, message: { type, ... } }`를 JSON으로 보내면 앱이 `{ id, ok, value }`나 `{ id, ok, error }`로 답한다(`WebShell.kt`, 웹은 `apps/web/src/shared/lib/androidBridge.ts`). 웹의 다른 코드는 iOS와 같은 `callNative`를 쓴다.

메시지의 뜻은 [iOS README](../ios/README.md)의 표와 같다. 아래는 Android에 있는 것과 다른 점이다.

| type | Android에서 다른 점 |
| --- | --- |
| `appInfo` | `platform`이 `android`다 |
| `appleSignIn` | code를 받을 때 쓴 주소를 `redirectUri`로 함께 돌려준다 |
| `kakaoSignIn` | 같다 |
| `pushRegister` | `token`은 Firebase 설치 ID, `environment`는 `fcm`이다 |
| `pushUnregister` | iOS에는 없다. 기기 등록을 풀고 Google에 Firebase 설치 ID를 지워 달라고 요청한다. 알림을 끄고 앱을 열거나 로그아웃, 탈퇴할 때 웹이 부른다 |
| `state` | 웹이 준비됐는지 아는 데만 쓴다. 탭바와 화면이 움직이는 모양은 웹이 맡는다 |
| `haptic`, `copy`, `openSettings`, `openExternal`, `setTheme` | 같다 |
| `openInApp` | Custom Tab으로 연다 |
| `share` | `imageUrl`은 쓰지 않고, 보냈는지 돌려주지 않는다 |
| `saveImage` | 권한 없이 갤러리의 `Pictures/운명의 실`에 저장한다 |
| `map` | 같다 |
| `location` | `accuracy`를 쓰지 않는다. 기기의 위치 기능이 꺼져 있으면 `status` 이벤트로 `failed`를 보낸다 |
| `calendar` | 같다. 한 번 거절하면 `denied`로 보고 다시 묻지 않는다 |

위젯, 기기 안 알림 예약, 앱 아이콘 숫자, 평가 창, 창 흔들기는 없다. 웹은 `capabilities`를 보고 이 기능들을 웹 방식으로 대신하거나 숨긴다.

앱에서 웹으로는 `window.todNavigate(path)`, `window.todNative.emit(type, payload)`와 함께 `window.todBack()`을 부른다. `todBack`은 시스템 뒤로 가기를 웹에 먼저 맡기는 함수다. 웹이 팝업을 닫거나 앞 화면으로 갔으면 `true`를 돌려주고, `false`면 앱이 뒤로 물러난다(`apps/web/src/app/backButton.ts`).

앱을 여는 주소는 세 가지다.

- `threadofdestiny://open?path=<우리 주소>`: 웹의 "앱에서 열기"
- `kakao<네이티브 앱 키>://kakaolink?path=<우리 주소>`: 카카오톡 공유 카드
- `https://thread-of-destiny.cdd.co.kr/invite`: 초대 링크. 웹에 `assetlinks.json`이 있어야 묻지 않고 앱으로 열린다

## 네이티브 지도

지도 화면은 카카오맵 Android SDK로 그린다(`NativeMap.kt`, 웹은 `NativeMapLayer.tsx`). 메시지와 동작은 iOS와 같아서 [iOS README의 네이티브 지도](../ios/README.md#네이티브-지도)를 먼저 본다. 아래는 Android에서 다른 점이다.

- 지도 뷰는 WebView 밑에 깔린다. 지도를 보는 동안만 WebView의 바탕을 비우고, 웹 버튼이 아닌 자리의 터치는 `ShellWebView`가 지도로 넘긴다.
- 마커 그림은 `MapSprites.kt`가 화면에 붙이지 않은 WebView에서 뜬다. 그 안에서 도는 `assets/map_sprites.js`는 iOS의 `MapSprites.swift`에 든 스크립트와 같은 코드라서, 한쪽을 고치면 다른 쪽도 고친다.
- SDK는 비트맵의 색에 알파를 한 번 더 곱한다. 반투명한 곳이 어두워지지 않게 `Bitmap.straightAlpha()`로 바꿔서 넘긴다.
- SDK에는 올린 그림을 지우는 기능이 없다. 지도 화면을 나가면 엔진을 끄고, 지도를 오래 봐서 버려진 그림이 96MB를 넘으면 보던 화면을 덮어 두고 엔진을 새로 켠다.
- SDK가 지도를 그리는 배율은 화면 밀도마다 다르다. 두 사람을 화면에 맞추는 확대 단계는 지도가 뜬 직후에 잰 배율(`measureScale`)로 계산한다.
- SDK에는 ARM 라이브러리만 있다. x86 기기에서는 `error`를 보내고 웹이 카카오 JavaScript 지도로 그린다. 에뮬레이터도 ARM 이미지를 써야 네이티브 지도가 뜬다.

## Play 스토어 배포

업로드 키는 저장소 밖 `~/.config/thread-of-destiny/`에 둔다. 키를 잃어버리면 Play Console에서 업로드 키를 재설정해야 한다.

```bash
mkdir -p ~/.config/thread-of-destiny && chmod 700 ~/.config/thread-of-destiny
keytool -genkeypair -keystore ~/.config/thread-of-destiny/android-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

같은 폴더에 `android-upload.properties`를 만들고 권한을 600으로 바꾼다. 이 파일이 없으면 Release는 서명하지 않은 채로 빌드된다.

```properties
storeFile=/Users/<사용자>/.config/thread-of-destiny/android-upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
```

1. `app/build.gradle.kts`의 `versionCode`를 1 올린다. 스토어에 보이는 버전은 `versionName`이다. `versionCode`는 한 번 올린 값을 다시 쓸 수 없다.
2. `apps/android`에서 `cdd-psc upload --build --dry-run`으로 계획을 보고, `--dry-run`을 빼고 다시 실행하면 AAB를 빌드해서 내부 테스트에 초안으로 올린다. 출시 노트는 `--notes`로 넣는다.
3. 앱을 한 번도 출시하지 않은 동안에는 초안만 올릴 수 있어서, Play Console의 내부 테스트에서 초안을 직접 출시한다. 그 뒤로는 `--status completed`로 테스터에게 바로 내보낼 수 있다.
4. 내부 테스트가 끝나면 비공개 테스트에 올린다(`--track alpha`). 개인 계정이라 테스터 12명이 14일 동안 이어서 참여해야 프로덕션을 신청할 수 있다. `cdd-psc`는 프로덕션에 올리지 않는다.

`cdd-psc`가 쓰는 서비스 계정 키와 권한은 `cdd-psc doctor`로 확인한다.

## 출시한 뒤 할 일

Play 스토어에 앱이 공개되기 전에 넣으면 앱이 없는 Android 사용자가 막히는 것들이다.

- Play Console의 앱 서명 키 SHA-256으로 `apps/web/public/.well-known/assetlinks.json`을 만든다. 초대 링크가 앱으로 바로 열린다.
- 웹의 "앱에서 열기"(`OpenInApp.tsx`)를 Android에서도 보이고 Play 스토어로 이어 준다.
- 카카오톡 공유에 `androidExecutionParams`를 넣는다. Kakao Developers에 스토어 주소도 등록한다.
