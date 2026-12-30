# 운명의 실

## 용어

- 상대방 찾아가기: 지도에서 거북이부터 빛까지 하나를 골라 상대에게 보내는 기능이다. 줄여서 찾아가기라고도 한다. 코드에서 한 번 보낸 기록은 trip(`map_trips`)이다.
  화면 문구와 패치노트에서는 "보낸 것"처럼 돌려 말하지 않고 이 이름을 쓴다.
- 운명의 실: 두 사람이 등록한 위치를 잇는 선과 그 거리다. 지도에서 이 선과 그 위를 가는 수단을 함께 켜고 끄는 칩도 이 이름으로 부른다. 코드에서 그 칩은 travel 레이어다.
  수단을 고르는 창은 찾아가기 버튼으로 연다. 칩을 찾아가기라고 부르지 않는다.
- 수단: 찾아가기에서 고르는 거북이, 토끼, 로켓 같은 것 하나하나다. 코드에서는 traveler(`TTravelerId`)다.
- 깃발 꽂기: 지도에서 주소나 장소를 찾아 그 자리에 깃발을 꽂는 기능이다. 꽂은 것 하나는 깃발이고 코드에서는 flag(`map_flags`)다. 지도에서 빼는 것은 뽑기라고 한다.
  뽑은 깃발은 지우지 않고(`hidden`) 검색 화면의 "뽑아 둔 곳"에 남겨서 다시 꽂을 수 있다. 먹도감 음식과 놀도감 작품, 일정만 있는 자리를 지도에서 빼는 것도 뽑기다.
- 등급: 어드민이 사람마다 정하는 `premiumLevel`이다. 일반(`general`), 프리미엄(`premium`), 슈퍼 프리미엄(`super`) 순서고 따로 정하지 않은 사람은 일반이다. 윗 등급은 아랫 등급의 기능을 모두 쓴다.
  두 사람의 등급이 다르면 둘 다 높은 쪽으로 본다. `User.PremiumLevel`과 `/api/me`에는 이 값이 담기고, 사람마다 정한 값은 어드민 화면에만 보인다.
  등급으로 기능을 가릴 때는 값을 직접 비교하지 않고 서버는 `u.PremiumLevel.AtLeast(core.LevelSuper)`, 웹은 `@/shared/lib/premium`의 `hasPremiumLevel(user, "super")`처럼 쓴다.
- 화면 문구의 동작 이름: 지우는 동작은 "지우기"라고 한다. 계정만 "탈퇴"다. 고치는 동작은 "수정하기", 하트를 누르는 것은 "하트"라고 한다.
  먹도감과 놀도감에 넣는 것은 "추가", 버킷리스트에 넣는 것은 "담기"다.
- 소곤소곤: 둘만의 채팅이 첫 화면인 탭이다. 다른 탭과 달리 보던 화면 위에 쌓여 열리고, 하단 앱바 없이 나가기 버튼으로 나간다. 안쪽 화면에서도 앱바를 숨긴다. 채팅에서 주고받는 것은 메시지(`chat_messages`)라고 한다. 질문을 두고 하는 이야기도 채팅에서 한다. 질문 화면의 "채팅에서 이야기하기"로 메시지에 질문을 붙이고(`chat_messages.question_id`), 떼는 것은 떼기라고 한다. 질문 화면은 붙여 보낸 메시지를 모아 보여 주기만 한다. 채팅이 생기기 전에 질문 안에서 나눈 말(`question_messages`)은 예전 대화라고 부르고 읽기만 한다.
  정하자와 밸런스게임은 입력칸 옆 +를 누르면 올라오는 시트에서 연다. 메시지와 함께 화면에 뜨는 폭죽, 달, 해, 하트는 효과(`TChatEffect`)다.
  채팅 맨 위에 붙는 글은 공지사항(`kind = 'notice'`)이다. 수정해도 앞의 줄을 고치지 않고 새 줄로 쌓는다. 지금 공지를 없애는 것은 내리기라고 한다.
  메시지를 옆으로 밀거나 메뉴에서 골라 앞의 메시지를 가리켜 쓰는 것은 답장이다. 상대 메시지를 두 번 치면 하트가 켜지고, 켜진 하트를 누르면 빠진다. 내 메시지에는 하트를 누를 수 없다.
  밸런스게임과 질문 카드를 채팅에 다시 올리는 것은 공유라고 한다. 지운 메시지 자리의 문구만 "삭제된 메시지입니다"라고 쓴다.
  채팅 API key로 앱 밖에서 채팅을 보는 화면은 변경 스트림을 열 수 없어서, 보는 동안 `POST /api/chat/watch`를 주기마다 불러 보고 있다고 알린다(`chat/watch.go`). 그동안 채팅 푸시는 읽기를 기다렸다가 읽지 않았을 때만 보낸다. 채팅이 아닌 푸시는 그대로 간다.
- 업무모드: 소곤소곤 채팅을 업무용 월 달력처럼 보이게 하는 채팅 설정이다. 켜고 끈 상태와 거기에 보일 일정은 기기에만 저장한다(`features/chat/workMode.ts`). 메시지는 일정 아래에 메모로 붙고, 글을 주고받는 것만 된다. 화면 문구에서 일정 아래에 붙은 메시지는 캡션이라고 한다.
  캡션의 이모지는 티가 나지 않게 💕를 (하트)로 적듯 글로 바꿔 보여 준다(`features/chat/workEmoji.ts`). 저장된 메시지와 업무모드가 아닌 채팅은 이모지 그대로다.
  동기화를 끄면 연월을 누를 때만 새 메시지를 받는다. 그동안 메시지가 안 읽힌 채로 남아서, 화면은 `/api/changes?work=1`로 살아 있다고 알려 푸시가 다시 켜지지 않게 한다(`Changes.SeeWork`).
  업무모드로 채팅을 보는 화면은 변경 스트림을 `?work=1`로 열고, 그동안 서버는 그 사람의 어느 기기로도 푸시를 보내지 않는다(`Changes.WorkingUsers`). 화면에 저절로 뜨는 알림을 새로 만들면 `App.tsx`의 `isWorking`일 때 뜨지 않게 한다.
- 달력 꾸미기: 캘린더에서 기간에 테이프를 붙이거나 배경을 까는 기능이다. 테이프(`tape`)는 날짜 숫자 위의 얇은 띠고, 배경(`fill`)은 칸 전체에 깔린다. 코드에서 하나하나는 deco(`calendar_decos`)다.
  그냥 붙이면 개인 것이라 `owner_id`가 붙인 사람이고 그 사람에게만 보인다. 꾸미기 화면의 "둘이 같이 보기"를 켜고 붙이면 공용이라 `owner_id`가 비어 있고, 누가 붙인 것이든 둘 다 지운다. 무늬 목록은 웹의 `features/calendar/decos.ts`에만 있다. 무늬를 더하면 캘린더 위젯에 넘기는 틀(`features/widget/decoMasks.ts`)도 같이 만들고, 색 없이 이름만 저장되는 기본 무늬를 더하거나 고치면 서버 `widget/calendar.go`의 `namedDecos`도 맞춘다. 테이프는 무늬(`style`)와 색(`color`)을 따로 저장하고, 색이 비어 있는 테이프는 색을 고를 수 없던 때 붙인 것이다. 같은 무늬가 겹치거나 이웃한 날에 붙으면 화면에서만 하나로 이어 그리고 저장은 그은 단위로 한다.
  지우기는 그은 날만 끊어 내고, 남은 조각은 원래 꾸미기의 붙인 때(`created_at`)와 붙인 사람을 물려받아 겹친 순서를 지킨다.
  긋거나 지운 것은 저장을 눌러야 서버에 남고, 나가기를 누르면 버린다.
  색과 투명도를 골라 저장한 배경은 `calendar_deco_presets`에 두고 모두 공용이다. 깔 때 값을 복사해서, 저장한 배경을 고치거나 지워도 이미 깐 것은 바뀌지 않는다. 화면에는 투명도로 보이고 저장은 불투명도(`opacity`)로 한다.
- 폰 일정: 캘린더의 "내 폰 캘린더 가져오기"에서 고른 휴대폰 캘린더의 일정이다. 코드에서는 phone event(`IPhoneEvent`)다. 앱이 기기에서 읽어 본인 화면에만 겹쳐 그리고, 제목, 장소, 메모, URL을 서버, 기기 저장소, 주소, 로그에 남기지 않는다. 고른 캘린더의 id와 마지막으로 등록한 캘린더의 id, 우선순위로 올린 폰 일정의 id만 기기에 둔다.
  새 일정 폼의 "캘린더"에서 폰 캘린더를 고르면 우리 일정이 아니라 폰 일정으로 저장한다. 이때는 폼의 초안도 기기에 남기지 않는다.
  다가오는 일정에는 넣지 않고, 달력 꾸미기 화면에는 겹쳐 그린다. 꾸미기 화면은 칸마다 한 줄만 보여서 우리 일정이 있는 날에는 우리 일정만 보인다. iOS 캘린더 위젯에는 넣고, 위젯이 휴대폰 캘린더를 직접 읽는다. 위젯의 목록에는 오늘 것만 넣는다. 새 일정 폼에 채워서 우리 일정으로 등록하는 것은 옮기기라고 한다. 옮겨도 폰 캘린더의 원본은 남고, 제목과 때가 같은 우리 일정이 있으면 폰 일정을 숨긴다.
- 사진으로 일정 등록: 슈퍼 프리미엄이 캘린더에서 사진과 요청 글을 올리면 AI(OpenAI)가 일정을 읽어 주는 기능이다. 코드에서는 scan(`schedule/schedule_scan.go`, `ScheduleScanDialog`)이다. AI가 읽어 낸 일정 하나는 초안이고 코드에서는 scan draft(`scanDraft`, `TScanDraft`)다. 쓰던 일정 폼을 기기에 남겨 두는 초안(`IScheduleDraft`)과는 다른 것이다.
  AI는 확실하지 않은 것을 추측하지 않고 선택지를 붙여 되묻는다. 서버는 사진, 요청 글, 초안, 묻고 답한 것을 저장하지도 로그에 남기지도 않아서 화면이 사진과 답을 매번 다시 보낸다. 사용자가 저장한 요청 글은 화면에서 "저장해 둔 글"이라 하고 기기에만 둔다(`features/calendar/scanScripts.ts`). 탈퇴하거나 상대와 연결이 끊기면 지운다. 초안은 미리 보여 주고, 넣을 캘린더를 고르게 한 뒤에 `POST /api/schedules/batch`로 한꺼번에 등록해서 상대에게 알림을 하나만 보낸다.
  캘린더를 고르는 드롭다운(`CalendarSelect`)은 운명의 실 캘린더를 함께하는 캘린더, 내 캘린더, 상대의 캘린더로 나누고 구분선 아래에 폰 캘린더를 둔다. 앞의 셋은 누구의 일정인지를 정한다. 일정 폼과 사진으로 일정 등록이 같은 묶음(`features/calendar/calendarPick.ts`)을 쓴다.
- 우선순위: 그날 일정 창(`DayDialog`)에서 일정을 꾹 눌러 뜨는 메뉴로 올리는 표시다. 코드에서는 `schedules.priority`다. 올린 일정은 달력 칸에서 여러 날 일정의 막대와 기념일보다도 윗줄에 놓고, 그날 일정 창의 목록에서는 순서를 바꾸지 않고 핀만 붙인다. 메뉴의 문구는 "우선순위 추가"와 "우선순위 제거"다.
  두 사람이 같이 보는 값이고 반복하는 일정은 모든 회차가 함께 올라간다. 켜고 끄는 `PUT /api/schedules/{id}/priority`는 상대에게 알리지 않고 `updated_at`도 바꾸지 않는다. 놀도감에서 생긴 일정에는 없다.
  폰 일정도 같은 메뉴로 올리지만 서버에 보내지 않는다. 일정의 id에서 회차를 뗀 것만 기기에 두고(`features/calendar/phonePriority.ts`) 본인에게만 보인다. 달력 칸에서는 우선순위로 올린 우리 일정 바로 아래에 놓는다. iOS 위젯은 폰 일정의 우선순위를 모른다.
  꾹 눌러 여는 메뉴는 시트가 아니라 누른 자리 옆에 뜨는 `@/shared/ui/ContextMenu`로 그리고, 누른 자리는 `@/shared/hooks/useLongPress`가 넘겨준다.
- 외형: 연인 키우기에서 캐릭터에 입히는 옷과 방을 꾸미는 물건이다. 화면 문구에서 옷장이나 장착이라고 하지 않는다. 옷은 "입히기", 방 물건은 "놓기"라고 한다.
- 만나기: 연인 키우기에서 캐릭터를 조이스틱으로 직접 움직여 여러 곳을 다니고 상대 캐릭터와 노는 화면이다. 코드에서는 meet(`features/pet/meet`, `pet/meet.go`)이고 주소는 `/gifts/pet/meet`이다. 다니는 곳 하나하나는 장소고 코드에서는 venue(`TVenueId`)다. 내 집과 상대 집, 우리 방이 있고, 그 밖은 동네, 공원, 바닷가, 시장 같은 바깥 장소다. 장소를 잇는 문과 길목은 portal이고, 어느 장소든 길목을 따라 걸어서 갈 수 있어야 한다.
  집의 id(`myHome`, `partnerHome`)는 보는 사람 기준이라 서버가 상대에게 넘길 때 뒤집는다(`flipVenue`). 화면 문구에서 내 집은 "내 집", 상대 집은 "{이름}네 집"이라고 한다. 상대가 만나기에 들어와 있지 않으면 상대 캐릭터는 상대 집에서 혼자 논다.
  자리는 저장하지 않는다. 화면이 `POST /api/pet/meet`로 자리와 한 일을 주기마다 올리면 서버는 변경 스트림의 `meet:` 줄로 상대 화면에 넘기고, 마지막 자리만 메모리에 둔다(`pet.Service.meet`). 12초 동안 오지 않으면 나간 것으로 본다. 상대가 어느 장소에 들어와 있는지는 `GET /api/pet`의 `meet.partnerAt`에 싣는다.
  상대에게 오라고 알리는 것은 부르기(`POST /api/pet/meet/call`)다. 둘이 하는 안아주기, 뽀뽀, 쓰다듬기는 돌보기 횟수로 센다. 바깥 장소는 바닥(`venuePlans.ts`), 그림 배치(`venueLayouts*.tsx`), 그림 조각(`venueArt*.tsx`), 움직이는 것과 놀 것의 동작(`venueProps*.tsx`)으로 나뉘고 장면(`venueScene.tsx`)은 장소를 가리지 않고 배치만 돌린다.
  GPU로 그린 모습이 기준이고 canvas 2D는 GPU를 못 쓰는 기기와 준비되는 동안에만 쓰는 안전망이다. 얼굴은 `parts.js`와 `gpu/face.ts` 두 곳에서 그린다. GPU로 그릴 때는 바깥 장소도 불빛과 달빛, 노을, 구름 그늘로 비춘다(`reliefLight.ts`). 장소 이름을 보지 않고 `kiln.draw`로 찍힌 그림을 받아 비춰서 장소를 더해도 따로 할 일이 없다. 대신 장소의 물건은 `ctx`에 바로 그리지 말고 `drawPiece`나 `kiln.draw`로 찍고, 불빛은 `glows`로 내면서 바닥에 선 등이면 `ground`도 적는다. 그래야 그 물건과 불빛이 조명에 들어간다.
  장소를 더하면 웹의 `venueIds.ts`에 id를, `venuePlans.ts`에 바닥과 길목을, `venueLayouts.ts`에 배치를 넣고, 이름(`venues.ts`의 `OUTDOOR_LABELS`)과 표지판 그림(`venueArt.tsx`의 `SIGN_ICONS`), 갈 곳을 고르는 지도의 자리와 길(`venueMap.ts`), 상징물(`mapArt.tsx`의 `landmarks`), 서버 `meet.go`의 `meetVenues`, `meetCallBodies`를 같이 고친다.
- 대화: 만나기의 말하기 버튼으로 여는 미니 채팅방이다. 캐릭터가 한 말이 말풍선으로 뜨면서 여기에 남고, 상대가 만나기에 없을 때 한 말도 남아서 들어오면 본다. 코드에서 남은 말 하나는 talk(`meet_talks`, `pet/meet_talk.go`, `features/pet/meet/talk.ts`)다.
  소곤소곤 채팅과는 따로 남기고 섞어 보여 주지 않는다. 푸시를 보내지 않고, 어디까지 봤는지는 기기에만 둬서 말하기 버튼의 숫자로 보인다. 화면 문구에서 여기에 남은 것은 메시지가 아니라 말이라고 한다.
  말은 `POST /api/pet/meet/talks`로 먼저 남기고, 남은 뒤에 만나기 소식의 `say`로 말풍선을 띄운다. 상대의 목록은 변경 영역 `meetTalk`로 다시 받는다. 말은 100자까지 쓰고 말풍선에는 앞 30자만 띄운다.
- 우리 방: 둘이 함께 꾸미는 방 하나다. 만나기의 장소(`ourRoom`)이면서 저장되는 값은 shared room(`shared_rooms`, `shared_room_items`, `pet/shared_room.go`, `features/pet/room`)이다. 각자의 집은 자리마다 하나씩 놓지만, 우리 방은 가구를 끌어서 아무 데나 놓고 같은 가구를 여럿 놓을 수 있다. 화면 문구에서 놓은 것을 빼는 것은 "치우기"다.
  놓을 수 있는 수(`stock`)는 두 사람이 가진 것과 기본 가구 한 개씩을 합친 것이고, 각자의 집에 놓은 것과 따로 센다. 서버는 가구의 이름과 좌표만 저장한다. 벽, 바닥, 천장, 다른 가구 위처럼 놓이는 자리와 크기는 웹의 `roomPlan.ts`가 정하고, 처음 놓아 두는 가구의 자리(`sharedRoomStarters`)만 서버에 있어서 규칙을 고치면 같이 본다.
  꾸미기 화면(`RoomEditor.tsx`)은 만나기 위를 덮고 저장 버튼 없이 놓을 때마다 `POST /api/pet/room`으로 바뀐 것만 보낸다. 상대 화면은 변경 영역 `room`으로 다시 받아서 그 자리에서 바뀐다. 상대가 만나기에 없으면 하루에 한 번만 알림을 보낸다.
- 미니게임: 만나기에서 같은 장소에 있는 둘이 번갈아 하는 놀이다. 카드 뒤집기(`cards`), 오목(`omok`), 사목(`four`)이 있고 코드에서는 minigame(`pet/minigame.go`, `features/pet/meet/minigame.ts`)이다. 만나기 버튼 가운데 둘이 하는 칸에서 연다.
  한 사람이 하자고 하고 상대가 받아야 시작한다. 판과 차례와 승패는 서버가 정하고 메모리에만 둬서, 서버를 다시 띄우면 하던 판이 사라진다. 화면은 `POST /api/pet/meet/game`으로 한 일만 보내고, 바뀐 판은 그 요청의 답과 변경 스트림의 `meet:` 줄과 박자의 답 세 곳으로 받아 번호(`rev`)가 큰 것만 쓴다.
  만나기에서 나가도 판은 30분 동안 남아 돌아오면 이어서 한다. 게임을 더하면 서버 `minigame_rules.go`와 웹의 `minigame.ts`, `MinigameBoards.tsx`, `MinigameInvite.tsx`를 같이 고친다. 카드 그림의 수는 서버의 `cardFaces`와 웹의 `CARD_FACES`가 같아야 한다.

## 웹 폴더 구조

`apps/web/src`는 기능별로 나눈다. import는 `@/`로 시작하는 절대 경로로 쓰고, 같은 폴더만 `./`로 쓴다.

- `app/`: 앱 뼈대다. `App.tsx`, 라우터, 탭, 화면 스택, 변경 알림 연결(`changes.ts`)이 있다.
- `features/<기능>/`: 기능 하나에 딸린 것을 모은다. 서버 요청과 타입은 `api.ts`, 읽기 훅은 `queries.ts`, 쓰기 훅은 `mutations.ts`에 둔다.
  화면 컴포넌트는 `components/`에 두고, 그 밖의 로직과 테스트는 기능 폴더 바로 아래에 둔다.
- `shared/`: 여러 기능이 같이 쓰는 것이다. `api/`는 요청 클라이언트와 쿼리 키, `ui/`는 공용 컴포넌트, `hooks/`는 공용 훅, `lib/`는 그 밖의 유틸이다.
- 화면에서 쓰기 API를 직접 부르지 않는다. `mutations.ts`에 `use<동작>Mutation` 훅을 만들고, 캐시 갱신은 훅 정의에 둔다. 진행 중 상태는 `useState`로 따로 들지 않고 `isPending`을 쓴다.

## 웹 화면 규칙

- 입력칸이 있는 `Modal`은 쓰던 내용이 있는 동안 `isDirty`를 넘긴다. 그러면 바깥 탭과 Esc로 닫히지 않고, 제목 줄의 닫기 버튼이 버릴지 묻는다.
- 폼 안 한 줄 입력칸은 Enter로 폼을 보내지 않는다. `@/shared/lib/keyboard`의 `focusNextOnEnter`를 `onKeyDown`에 달고 `enterKeyHint="next"`를 같이 준다.
- 첫 불러오기를 기다리거나 실패한 자리는 `@/shared/ui/LoadState`의 `LoadState`로 그린다. 실패하면 다시 시도 버튼이 나온다.
- 하위 화면의 `PageHeader`에는 `hasActions`를 켜지 않는다. 탭 첫 화면만 켠다. 채팅은 켜지 않고 검색과 콕 찌르기만 두고, 캘린더도 켜지 않고 달력 꾸미기와 설정만 둔다.
- 되돌릴 수 없는 일을 묻는 `ConfirmDialog`는 기본 `tone`을 쓰고, 위험하지 않은 확인은 `tone="neutral"`을 넘긴다.
- 볼록한 입체 버튼, 칸, 아이콘은 연인 키우기(만나기와 우리 방 포함)에서만 쓰고, 다른 화면은 2D 손그림과 평평한 칸으로 그린다. `App.tsx`가 연인 키우기 화면에서만 `ReliefContext`(`features/pet/relief.ts`)를 켜고, `Doodle`과 `DoodleButton`은 이 값을 보고 모양을 고른다.
  `game-`으로 시작하는 유틸리티 클래스는 연인 키우기 밖에서 쓰지 않는다. 내 실타래 창처럼 안팎에서 같이 여는 것은 `useIsRelief`로 나눈다. 선물 그림과 방 그림은 버튼이 아니라서 어디서나 입체로 그린다.
- 캐릭터는 연인 키우기에서도 손그림처럼 그린다. 굵은 바깥선, 두 톤 그늘, 까만 눈이고 머릿결이나 옷감 결은 넣지 않는다. 움직이는 캐릭터(`gpu/figureShaders.ts`)와 멈춘 그림(`gpu/figureLight.ts`)이 같은 값(`gpu/figureLook.ts`)을 쓴다. 가구와 방은 부드럽게 부풀린 지금 그림(`SPRITE_FRAGMENT`)을 그대로 쓴다.
- 44px보다 작은 버튼은 `@/shared/ui/ui`의 `TAP_AREA`, `TAP_AREA_Y`, `TAP_AREA_ROW` 가운데 하나로 누르는 자리를 넓힌다.
- 사용자에게 보이는 서버 오류 문구(`httpx.Error`와 그리로 넘기는 `errors.New`)는 해요체로 쓴다.

## 서버 폴더 구조

`server/`는 Go 모듈 하나이고 실행 파일도 하나다. 루트 `main.go`는 `server.Run`만 부르고, 코드는 `internal/` 아래 패키지에 있다.

- 아래 패키지는 위 패키지를 import하지 않는다. 순서는 `httpx` < `core` < `media` < 기능 패키지 < `admin`, `widget`, `seed` < `server`다.
  - `httpx`: 핸들러 형(`Handler`), `Error`, `ReadJSON`, `WriteJSON`, 로그 미들웨어
  - `core`: 여러 기능이 같이 쓰는 것. `App`(DB, 설정, 알림, 변경 알림), 인증 미들웨어, 사용자와 커플, 실타래, 기념일, 장소 값, 날짜 규칙, `schema.sql`
  - `media`: 사진과 녹음 파일 저장, 내려 주기, 정리
  - 기능 패키지: `account`(로그인, 초대, 내 정보, 탈퇴), `diary`(끄적끄적, 댓글, 사진, 녹음 댓글, 통계), `pet`(연인 키우기, 옷장), `gifts`(선물, 이용권, 출석), `geo`(지도, 찾아가기, 깃발, 위치, 날씨), `schedule`(일정, 기념일, 공휴일, 달력 꾸미기), `bucket`(버킷리스트), `food`(먹도감), `chat`(소곤소곤 채팅), `decide`(정하기), `balance`(밸런스게임), `booth`(네컷 보관함)
  - `admin`, `widget`, `seed`는 여러 기능을 가로질러 읽는다. `server`는 기능을 조립하고 라우트(`routes.go`)와 주기 작업(`jobs.go`)을 둔다.
  - `imaging`, `ratelimit`, `dotenv`는 `core`도 모르는 부품이다.
- 기능 패키지마다 `service.go`에 `Service`가 있다. `*core.App`을 끼워 넣어서 `a.DB`, `a.NotifyPartner`처럼 바로 쓰고, 다른 기능은 `a.Media.RemovePhotoFiles`처럼 필드로 받는다. 필드는 `server/app.go`의 `newServices`가 채운다.
- 기능 하나만 쓰는 상태(날씨 캐시, 깃발 알림 묶음, 외부 API 주소)는 `core.App`이 아니라 그 기능의 `Service`에 둔다.
- 두 기능이 같이 쓰게 된 것은 위 패키지끼리 서로 부르게 하지 말고 `core`로 내린다.
- 핸들러는 `func (a *Service) HandleX(w, r) error` 꼴로 쓰고 `server/routes.go`에 등록한다. 오류 응답을 직접 쓰지 않고 오류를 돌려준다. 사용자에게 보일 문구는 `httpx.Error(상태, 문구)`로 만들고, 못 찾은 행은 `httpx.NotFound`, 한 행도 못 고친 수정은 `httpx.Affected`로 404를 만든다. 그 밖의 오류는 그대로 돌려주면 로그를 남기고 500으로 답한다.
- 주기적으로 도는 일은 `server/jobs.go`의 `jobs()` 표에 한 줄을 더한다.
- 테스트는 패키지마다 `helpers_test.go`의 `newDBApp`, `newTestCouple`로 DB에 붙은 `Service`를 만든다.
- 고친 뒤에는 `server`에서 `gofmt -l .`, `go vet ./...`, `go test ./...`를 돌린다. `TEST_DATABASE_URL`이 없으면 DB를 쓰는 테스트는 건너뛰니 꼭 넣는다.

## 패치노트

패치노트는 운영 DB의 `patch_notes` 테이블에 있고, 화면은 `/api/patch-notes`로 읽는다. 코드에는 패치노트가 없다.

- `apps/web/src/features/patch-notes/patchNotes.ts`에 목록을 다시 만들지 않는다.
- `server/internal/admin/patch_notes_seed.json`은 DB가 비어 있을 때 한 번만 들어간 시드라서, 고쳐도 어디에도 반영되지 않는다.
- 배포 워크플로는 패치노트를 건드리지 않는다. 배포한다고 패치노트가 생기지 않는다.

### 무엇을 적나

- 사용자가 알아챌 만한 변화만 적는다. 한 줄에 변화 하나를 "~해요" 체로 쓴다. 기존 패치노트의 말투를 따른다.
- 어드민 화면과 API, 내부 도구, 리팩터링, 서버 설정처럼 사용자에게 보이지 않는 변화는 적지 않는다.

### 어떻게 적나

1. 기능이 운영에 배포된 뒤에 적는다. 날짜는 한국 시간 기준 배포한 날이다.
2. 넣을 문구를 사용자에게 먼저 보여 주고 확인을 받는다. 운영 DB를 직접 고치는 일이라 확인 없이 넣지 않는다.
3. 아래 명령으로 넣는다. 그날 패치노트가 이미 있으면 줄을 뒤에 덧붙이고, 없으면 새로 만든다.
   `admin_actions`에도 남겨서 어드민의 작업 기록에 어드민 화면에서 저장한 것과 같이 보이게 한다.
   `<운영 서버>`와 `<배포 경로>`는 저장소에 적지 않는다. 사용자에게 묻거나 사용자의 ssh 설정에서 찾는다.

```sh
ssh <운영 서버> 'cd <배포 경로> && ADMIN=$(grep ^ADMIN_USER_IDS= .env | cut -d= -f2 | cut -d, -f1) && docker compose -f docker-compose.prod.yml exec -T db sh -c "psql -v ON_ERROR_STOP=1 -v admin_id=$ADMIN -U \${POSTGRES_USER:-tod} -d \${POSTGRES_DB:-tod}"' <<'SQL'
begin;
insert into patch_notes (day, items) values ('2026-12-03', array[
    '첫 번째 바뀐 점이에요.',
    '두 번째 바뀐 점이에요.'
])
on conflict (day) do update set items = patch_notes.items || excluded.items, updated_at = now();
insert into admin_actions (admin_id, action, detail) values (:'admin_id', 'patch-note-save', '2026-12-03');
commit;
select day, items from patch_notes order by day desc limit 1;
SQL
```

- 문구 안의 작은따옴표는 `''`로 두 번 쓴다.
- 이미 넣은 줄을 고치거나 지울 때는 어드민의 패치노트 탭을 쓰게 사용자에게 안내한다. 사용자가 직접 해 달라고 하면 그날 `items`를 통째로 바꾸는 `update`를 쓰고, 바꾸기 전과 후를 보여 준다.
- 사용자 화면은 패치노트를 5분 동안 캐시해서, 넣은 뒤 길어야 5분 안에 보인다.

## iOS 앱 배포

앱스토어에 올릴 때는 `cdd-asc`를 쓴다. 순서는 `apps/ios/README.md`의 "앱스토어 배포"에 있다. App Store Connect API를 임시 스크립트로 직접 부르지 않는다.

- `cdd-asc release`는 심사 제출까지 한다. 실행하기 전에 `--dry-run` 결과와 새로운 기능 문구를 사용자에게 보여 주고 확인을 받는다.
- 스토어 이미지를 바꿀 때는 `pnpm promo`로 뽑은 `dist/promo` 이미지를 올리기 전에 직접 열어 본다. 앱을 열 때 뜨는 팝업이 새로 생기면 화면을 가린 채로 찍힌다.
- `cdd-asc cancel-review`는 심사 순서를 처음으로 되돌린다. 사용자가 요청했을 때만 실행한다.
