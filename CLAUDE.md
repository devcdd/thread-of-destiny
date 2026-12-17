# 운명의 실

## 용어

- 상대방 찾아가기: 지도에서 거북이부터 빛까지 하나를 골라 상대에게 보내는 기능이다. 줄여서 찾아가기라고도 한다. 코드에서 한 번 보낸 기록은 trip(`map_trips`)이다.
  화면 문구와 패치노트에서는 "보낸 것"처럼 돌려 말하지 않고 이 이름을 쓴다.
- 수단: 찾아가기에서 고르는 거북이, 토끼, 로켓 같은 것 하나하나다. 코드에서는 traveler(`TTravelerId`)다.
- 깃발 꽂기: 지도에서 주소나 장소를 찾아 그 자리에 깃발을 꽂는 기능이다. 꽂은 것 하나는 깃발이고 코드에서는 flag(`map_flags`)다. 지우는 것은 뽑기라고 한다.

## 웹 폴더 구조

`apps/web/src`는 기능별로 나눈다. import는 `@/`로 시작하는 절대 경로로 쓰고, 같은 폴더만 `./`로 쓴다.

- `app/`: 앱 뼈대다. `App.tsx`, 라우터, 탭, 화면 스택, 변경 알림 연결(`changes.ts`)이 있다.
- `features/<기능>/`: 기능 하나에 딸린 것을 모은다. 서버 요청과 타입은 `api.ts`, 읽기 훅은 `queries.ts`, 쓰기 훅은 `mutations.ts`에 둔다.
  화면 컴포넌트는 `components/`에 두고, 그 밖의 로직과 테스트는 기능 폴더 바로 아래에 둔다.
- `shared/`: 여러 기능이 같이 쓰는 것이다. `api/`는 요청 클라이언트와 쿼리 키, `ui/`는 공용 컴포넌트, `hooks/`는 공용 훅, `lib/`는 그 밖의 유틸이다.
- 화면에서 쓰기 API를 직접 부르지 않는다. `mutations.ts`에 `use<동작>Mutation` 훅을 만들고, 캐시 갱신은 훅 정의에 둔다. 진행 중 상태는 `useState`로 따로 들지 않고 `isPending`을 쓴다.

## 서버 폴더 구조

`server/`는 Go 모듈 하나이고 실행 파일도 하나다. 앱 코드는 `package main`에 평평하게 두고, `*app`과 DB를 몰라도 되는 부품만 `internal/`에 둔다.

- `main.go`는 `run`만 부른다. 설정은 `config.go`, 의존성과 켤 때 할 일은 `app.go`, 라우트는 `routes.go`, 주기 작업은 `jobs.go`에 있다.
- 기능 하나는 파일 하나다. 핸들러는 `func (a *app) handleX(w, r) error` 꼴로 쓰고 `routes.go`에 등록한다.
- 핸들러는 오류 응답을 직접 쓰지 않고 오류를 돌려준다. 사용자에게 보일 문구는 `httpError(상태, 문구)`로 만든다. 그 밖의 오류는 그대로 돌려주면 `respondError`가 로그를 남기고 500으로 답한다.
  못 찾은 행은 `notFound`, 한 행도 못 고친 수정은 `affected`로 404를 만든다.
- 주기적으로 도는 일은 `jobs()` 표에 한 줄을 더한다. ticker 루프를 따로 만들지 않는다.
- 트랜잭션 안팎에서 같이 쓰는 질의 함수는 `db.go`의 `queryer`, `reader`, `execer`를 받는다.
- 고친 뒤에는 `server`에서 `gofmt -l .`, `go vet ./...`, `go test ./...`를 돌린다. `TEST_DATABASE_URL`이 없으면 DB를 쓰는 테스트는 건너뛰니 꼭 넣는다.

## 패치노트

패치노트는 운영 DB의 `patch_notes` 테이블에 있고, 화면은 `/api/patch-notes`로 읽는다. 코드에는 패치노트가 없다.

- `apps/web/src/features/patch-notes/patchNotes.ts`에 목록을 다시 만들지 않는다.
- `server/patch_notes_seed.json`은 DB가 비어 있을 때 한 번만 들어간 시드라서, 고쳐도 어디에도 반영되지 않는다.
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
