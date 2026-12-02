# 운명의 실

## 패치노트

패치노트는 운영 DB의 `patch_notes` 테이블에 있고, 화면은 `/api/patch-notes`로 읽는다. 코드에는 패치노트가 없다.

- `apps/web/src/patchNotes.ts`에 목록을 다시 만들지 않는다.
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
