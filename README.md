# 운명의 실 (thread-of-destiny)

같이 있지 않아도 우리는 연결되어 있어. 자주 보지 못하는 커플이 서로의 하루를 남기고 댓글을 다는 앱이다.
웹으로 만들고 앱은 웹뷰로 감싼다. 기획은 cdd-dashboard 개인 개발 플랜 "운명의 실 기획"에 있다.

## 구성

| 경로 | 내용 |
| --- | --- |
| `apps/web` | React 19, TypeScript 7, Tailwind CSS 4, Vite 8 |
| `server` | Go 1.27, PostgreSQL(pgx). 스키마는 `server/schema.sql`이고 서버를 켤 때 적용한다 |
| `docker-compose.yml` | 로컬 PostgreSQL 19. 포트는 5440 |

## 실행

```bash
pnpm install
pnpm dev        # PostgreSQL을 띄우고 서버(:8080)와 웹(:5173)을 같이 켠다
pnpm db:reset   # 데이터를 지우고 더미 데이터를 다시 넣는다
pnpm check      # 웹 타입 검사와 테스트, 서버 vet과 테스트
```

- 개발 서버는 `DEV_LOGIN=true`로 켜져서 남자(도윤), 여자(서연) 더미 사용자가 들어간다. 오른쪽 아래 테스트 버튼으로 남자, 여자, 비로그인 모드를 오간다.
- 같은 버튼에서 글꼴 후보(`apps/web/src/fonts.ts`의 손글씨 7개와 프리텐다드)를 바꿔 볼 수 있다. 정하면 그 글꼴만 2,350자로 줄여서 직접 두고 후보 목록은 지운다.
- 더미 기록은 오늘을 기준으로 최근 두 주에 깔린다. 오늘은 서연만 써서 남자 모드로 바로 글쓰기를 해 볼 수 있다.
- 서버 설정은 `server/.env.example`에 있다. 애플과 카카오 로그인은 키를 채우기 전까지 503으로 막혀 있다.

## 일상 기록 규칙

- 하루는 한국 시간으로 나누고, 한 사람이 하루에 글 하나를 쓴다. 첫 버전은 글만 쓴다.
- 글은 쓴 날 안에서만 고칠 수 있다.
- 지난 날짜에 쓰려면 이용권을 쓴다. 이용권은 사귀기 시작한 달부터 한 달에 하나씩 쌓인다.
- 상대 글은 올리자마자 보이고, 두 사람 모두 어느 글에든 댓글을 단다.

## 출처

- 로그인(`server/auth.go`)은 payboard-server의 애플, 카카오 로그인 흐름을 옮겼다.
- 프로필 이미지(`server/avatar.go`, `apps/web/src/resizeAvatar.ts`)는 hiphouse의 방식을 옮겼다. 브라우저가 256×256 WebP로 줄이고 서버는 검사만 한다.
