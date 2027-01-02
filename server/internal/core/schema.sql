-- 서버를 켤 때마다 실행하므로 모든 구문은 여러 번 실행해도 안전해야 한다.

create table if not exists couples (
    id uuid primary key default gen_random_uuid(),
    -- 지난 날짜 쓰기 이용권은 이 날이 든 달부터 한 달에 하나씩 쌓인다.
    started_on date not null,
    created_at timestamptz not null default now()
);
-- 초대를 받아 이어진 때. 이어진 뒤 처음 여는 화면과 첫 주의 할 일 목록을 띄우는 데 쓴다.
-- 이 칸이 생기기 전에 이어진 커플과 더미 커플은 비어 있고, 둘 다 띄우지 않는다.
alter table couples add column if not exists linked_at timestamptz;

create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid references couples(id) on delete set null,
    nickname text not null default '',
    email text,
    avatar_updated_at timestamptz,
    -- 개발용 로그인(DEV_LOGIN)이 쓰는 이름표. 애플이나 카카오로 들어온 사용자는 비어 있다.
    dev_key text unique,
    created_at timestamptz not null default now(),
    last_sign_in_at timestamptz
);
create index if not exists idx_users_couple_id on users (couple_id);
-- 내 색. 화면이 내 글과 댓글, 캘린더 점을 이 색으로 그린다. 비어 있으면 화면이 기본 색을 고른다.
alter table users add column if not exists color text check (color ~ '^#[0-9a-f]{6}$');

create table if not exists identities (
    provider text not null check (provider in ('apple', 'kakao')),
    provider_user_id text not null,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (provider, provider_user_id)
);
create index if not exists idx_identities_user_id on identities (user_id);
-- 탈퇴한 애플 로그인 계정의 토큰을 애플에 철회할 때 쓴다. 로그인할 때 받은 authorization code를 바꿔 둔 값이다.
alter table identities add column if not exists apple_refresh_token text;
alter table identities add column if not exists apple_client_id text;

-- 원문 대신 sha256만 저장해서 DB가 새어도 토큰을 쓸 수 없게 한다.
create table if not exists refresh_tokens (
    token_hash bytea primary key,
    user_id uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_refresh_tokens_user_id on refresh_tokens (user_id);
-- prev_hash는 이 토큰을 내줄 때 받은 토큰이다. 이 토큰이 갱신에 쓰이면 prev_hash의 토큰에 rotated_at을 적고 더 받지 않는다.
alter table refresh_tokens add column if not exists rotated_at timestamptz;
alter table refresh_tokens add column if not exists prev_hash bytea;

-- 바이트를 users에 두면 사용자를 읽는 모든 조회에 이미지가 딸려 와서 따로 둔다.
create table if not exists user_avatars (
    user_id uuid primary key references users(id) on delete cascade,
    data bytea not null,
    content_type text not null
);

create table if not exists entries (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    body text not null,
    -- 이용권으로 지난 날짜에 쓴 글. 남은 이용권은 이 글 수를 빼서 센다.
    late boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, day)
);

-- 본문 구간에 건 서식(굵게, 기울임, 밑줄, 취소선) 목록. body는 평문 그대로 둔다.
alter table entries add column if not exists marks jsonb not null default '[]';

-- 날짜마다 하나씩 미리 정해 둔 오늘의 질문. body의 {상대}, {상대:이/가} 같은 자리는 화면이 읽는 사람의 상대 이름으로 채운다.
create table if not exists daily_questions (
    day date primary key,
    body text not null,
    topic text not null,
    depth text not null
);
-- 오늘의 질문에 남긴 답. 끄적끄적 글과 따로 두고, 한 사람이 한 질문에 하나만 남긴다.
-- 여러 번 답할 수 있던 때 남긴 답이 있어서 (user_id, day)에 unique를 걸지 않고 HandleAddAnswer가 막는다.
create table if not exists daily_answers (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    body text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists idx_daily_answers_user_day on daily_answers (user_id, day, created_at);
-- 예전에는 끄적끄적 글에 answers_question을 켜서 답했다. 그 글을 답으로 옮기고 열을 없앤다.
do $$
begin
    if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'entries' and column_name = 'answers_question') then
        insert into daily_answers (id, user_id, day, body, created_at, updated_at)
        select id, user_id, day, body, created_at, updated_at from entries where answers_question
        on conflict (id) do nothing;
        delete from entries where answers_question;
        alter table entries drop column answers_question;
    end if;
end $$;

-- 남기기 전에 임시저장한 글. 다른 기기에서 이어 쓰려고 서버에 두고, 상대에게는 보여 주지 않는다.
create table if not exists entry_drafts (
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    body text not null,
    saved_at timestamptz not null default now(),
    primary key (user_id, day)
);
alter table entry_drafts add column if not exists marks jsonb not null default '[]';

create table if not exists comments (
    id uuid primary key default gen_random_uuid(),
    entry_id uuid not null references entries(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    body text not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_comments_entry_id on comments (entry_id, created_at);
-- 댓글 내용을 고친 때. 고친 적이 없으면 null이다.
alter table comments add column if not exists edited_at timestamptz;
-- 음성 댓글. 녹음 파일은 PHOTO_DIR/voices/<voice_id>.<voice_ext>에 두고, 이때 body는 비어 있다.
alter table comments add column if not exists voice_id uuid unique;
alter table comments add column if not exists voice_ms int;
alter table comments add column if not exists voice_ext text check (voice_ext in ('m4a', 'webm'));
-- 화면이 녹음하면서 잰 음량 막대. 한 바이트가 막대 하나이고 재생 줄을 파형으로 그릴 때 쓴다. 파형 없이 올린 녹음은 null이다.
alter table comments add column if not exists voice_wave bytea check (octet_length(voice_wave) between 1 and 64);

-- 우리 캘린더. 두 사람이 같은 일정을 보고 누구나 고친다. 사귄 날(1일), 100일 단위 기념일, n주년은 저장하지 않고 계산한다.
create table if not exists schedules (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    title text not null,
    starts_on date not null,
    ends_on date not null,
    -- 종일 일정이면 null이다. 한국 시간으로 본다.
    start_time time,
    end_time time,
    location text not null default '',
    memo text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (ends_on >= starts_on)
);
create index if not exists idx_schedules_couple_id on schedules (couple_id, starts_on);
-- 둘이 만나는 일정처럼 두 사람 모두의 일정이면 true다. 아니면 author_id의 일정이다.
alter table schedules add column if not exists together boolean not null default false;
-- 등록한 사람. 상대의 일정을 대신 등록했거나 주인을 바꿔서 author_id와 다를 때만 넣는다.
alter table schedules add column if not exists registered_by uuid references users(id) on delete set null;
-- 일정 알림. remind_minutes는 시작 시각(종일 일정은 그날 0시)보다 몇 분 먼저 알릴지이고, null이면 알리지 않는다.
-- remind_at은 저장할 때 계산해 두는 보낼 시각이고, reminded_at은 보냈거나 이미 지나서 보내지 않기로 한 때다.
alter table schedules add column if not exists remind_minutes integer;
alter table schedules add column if not exists remind_at timestamptz;
alter table schedules add column if not exists reminded_at timestamptz;
create index if not exists idx_schedules_remind_at on schedules (remind_at) where reminded_at is null;
-- 반복 일정. repeat_unit이 null이면 한 번뿐인 일정이다. 회차는 저장하지 않고 starts_on(첫 회차)에서 계산한다.
-- repeat_weekdays는 매주일 때 반복하는 요일(0이 일요일)이고, repeat_until은 회차가 마지막으로 시작할 수 있는 날이다(null이면 끝없이 반복).
-- 반복하는 일정의 remind_at은 다음 회차의 알림 시각이고, 보낼 때마다 그다음 회차로 옮긴다.
alter table schedules add column if not exists repeat_unit text check (repeat_unit in ('day', 'week', 'month', 'year'));
alter table schedules add column if not exists repeat_weekdays smallint[] not null default '{}';
alter table schedules add column if not exists repeat_until date;
-- 우선순위로 올린 일정이면 true다. 달력 칸에서 다른 일정보다 윗줄에 놓는다. 두 사람이 같이 보는 값이고, 반복하는 일정은 모든 회차가 함께 올라간다.
alter table schedules add column if not exists priority boolean not null default false;
-- 일정의 장소들. 장소 칸에 적은 순서(position)대로 둔다. lat이 없으면 검색으로 찾지 못해 글로만 적은 곳이라 지도에 띄우지 않는다.
-- map_hidden은 지도에서 뽑은 장소다. 먹도감의 map_hidden과 같다. schedules.location은 이 이름들을 이어 쓴 글이라 ics와 위젯이 그대로 읽는다.
create table if not exists schedule_places (
    id uuid primary key default gen_random_uuid(),
    schedule_id uuid not null references schedules(id) on delete cascade,
    position int not null,
    label text not null,
    address text not null default '',
    lat double precision,
    lng double precision,
    map_hidden boolean not null default false,
    check ((lat is null) = (lng is null))
);
create index if not exists schedule_places_schedule on schedule_places (schedule_id, position);
-- 장소를 하나만 두던 때의 열을 옮기고 없앤다. 글로만 적은 장소는 location에만 있었다.
do $$
begin
    if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'schedules' and column_name = 'place_lat') then
        insert into schedule_places (schedule_id, position, label, address, lat, lng, map_hidden)
        select id, 0, coalesce(place_label, location), coalesce(place_address, ''), place_lat, place_lng, map_hidden from schedules
        where place_lat is not null or location <> '';
        alter table schedules drop column place_label, drop column place_address, drop column place_lat, drop column place_lng, drop column map_hidden;
    end if;
end $$;
-- 보낸 기념일 알림. 보내기 전에 적어서 서버가 다시 떠도 같은 알림이 두 번 가지 않는다.
-- day는 기념일 날짜, key는 어느 기념일인지(core.Anniversary의 Key), lead_days는 며칠 전 알림인지다.
create table if not exists anniversary_alerts (
    couple_id uuid not null references couples(id) on delete cascade,
    day date not null,
    key text not null,
    lead_days int not null,
    sent_at timestamptz not null default now(),
    primary key (couple_id, day, key, lead_days)
);
-- 캘린더 앱 구독 주소(/api/feed/<토큰>.ics)의 토큰. 로그인 없이 열리는 주소라 길고 무작위하게 만들고, 새로 만들면 앞의 주소는 막힌다.
alter table couples add column if not exists calendar_token text unique;

-- 정하자. 둘 중 한 사람이 질문을 만들고 두 사람이 답한다.
create table if not exists questions (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    title text not null,
    -- choice는 선택지에서 고르고, text는 각자 직접 적는다.
    kind text not null check (kind in ('choice', 'text')),
    -- each는 둘 다 답할 때까지 상대 답을 숨기고, together는 질문 안에서 채팅하며 정한다.
    mode text not null check (mode in ('each', 'together')),
    created_at timestamptz not null default now()
);
create index if not exists idx_questions_couple_id on questions (couple_id, created_at desc);
-- 고정한 질문은 목록 맨 위에, 보관한 질문은 보관함에 둔다. 두 사람이 같은 목록을 본다. 보관하면 고정은 풀린다.
alter table questions add column if not exists pinned_at timestamptz;
alter table questions add column if not exists archived_at timestamptz;
-- 만든 사람도 답할지. false면 상대 생각만 묻는 질문이라 만든 사람의 답을 기다리지 않는다. 가릴 답이 없어서 mode는 늘 together다.
alter table questions add column if not exists author_answers boolean not null default true;
-- 상대가 답한 뒤에 질문 글을 고친 때. 답하기 전에 고친 것은 적지 않는다.
alter table questions add column if not exists edited_at timestamptz;

create table if not exists question_options (
    id uuid primary key default gen_random_uuid(),
    question_id uuid not null references questions(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    label text not null,
    created_at timestamptz not null default now(),
    unique (question_id, label)
);
-- 둘의 답이 갈렸을 때 한 사람이 고른 결론. 둘이 같은 답을 골랐으면 그 답이 결론이라 비워 둔다.
alter table questions add column if not exists decided_option_id uuid references question_options(id) on delete set null;
alter table questions add column if not exists decided_by uuid references users(id) on delete set null;
alter table questions add column if not exists decided_at timestamptz;

create table if not exists question_answers (
    question_id uuid not null references questions(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    option_id uuid references question_options(id) on delete cascade,
    body text,
    updated_at timestamptz not null default now(),
    primary key (question_id, user_id)
);
-- 같이 정하기에서 상대도 답한 뒤에 답을 바꾼 때. 바꾼 적이 없으면 null이다.
alter table question_answers add column if not exists changed_at timestamptz;

-- 채팅이 생기기 전에 질문 안에서 나눈 예전 대화. 이제는 chat_messages에 질문을 붙여서 남기고, 여기에는 새로 쌓지 않는다.
create table if not exists question_messages (
    id uuid primary key default gen_random_uuid(),
    question_id uuid not null references questions(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    body text not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_question_messages_question_id on question_messages (question_id, created_at);

-- 질문 콕 찌르기. 받은 사람의 질문 목록에 표시하고 앱에는 알림도 보낸다.
create table if not exists question_pokes (
    question_id uuid not null references questions(id) on delete cascade,
    from_user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (question_id, from_user_id)
);

-- 찔린 사람이 이따 답하겠다고 한 때. 답하면 찌른 행이 지워지고, 그때까지는 다시 찌르지 못한다.
alter table question_pokes add column if not exists later_at timestamptz;

-- 밸런스게임에서 고른 것. 게임 목록은 internal/balance/games.json에 있고 game_id가 그 id다.
create table if not exists balance_answers (
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    game_id text not null,
    choice text not null check (choice in ('a', 'b')),
    updated_at timestamptz not null default now(),
    primary key (couple_id, user_id, game_id)
);
-- 상대에게 밸런스게임을 같이 하자고 마지막으로 알린 때
alter table users add column if not exists balance_invited_at timestamptz;

-- 끄적끄적 사진. 원본은 서버가 줄여서 PHOTO_DIR에 <id>.jpg(긴 변 1600px)와 <id>_thumb.jpg(480px)로 둔다.
-- 글 하나(사람마다 하루 하나)에 두 장, 슈퍼 프리미엄은 열 장까지다.
create table if not exists entry_photos (
    id uuid primary key default gen_random_uuid(),
    entry_id uuid not null references entries(id) on delete cascade,
    width int not null,
    height int not null,
    bytes int not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_entry_photos_entry_id on entry_photos (entry_id, created_at);
-- 글 안에서 보여 줄 차례. 순서를 정한 적이 없는 글은 모두 0이라 올린 차례(created_at)를 따른다.
alter table entry_photos add column if not exists position int not null default 0;

-- 글을 남기기 전에 미리 올려 둔 사진. 남기면 같은 id로 entry_photos에 옮긴다. 파일 이름이 id라 파일은 그대로 둔다.
create table if not exists draft_photos (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    width int not null,
    height int not null,
    bytes int not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_draft_photos_user_day on draft_photos (user_id, day, created_at);

-- 커플 초대. 상대가 없는 사람이 만들고, 하루 안에 한 번만 쓸 수 있다.
create table if not exists invites (
    code text primary key,
    inviter_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null,
    used_at timestamptz,
    used_by uuid references users(id) on delete set null
);
create index if not exists idx_invites_inviter_id on invites (inviter_id, created_at desc);
-- 초대한 사람이 고른 사귄 날. 받은 사람이 연결하면 couples.started_on이 된다. 예전 초대는 비어 있어서 연결한 날로 둔다.
alter table invites add column if not exists started_on date;
-- 초대한 사람이 새 링크를 만들어 못 쓰게 된 때. 예전 링크를 연 사람에게 링크가 바뀌었다고 알리려고 지우지 않는다.
alter table invites add column if not exists replaced_at timestamptz;

-- 알림을 받을 기기. 앱이 로그인한 뒤 iOS는 APNs 토큰을, Android는 Firebase 설치 ID를 올린다. 로그아웃하거나 APNs나 FCM이 버린 것은 지운다.
create table if not exists device_tokens (
    token text primary key,
    user_id uuid not null references users(id) on delete cascade,
    -- Xcode로 바로 설치한 빌드는 sandbox, TestFlight와 App Store 빌드는 production APNs로 보낸다. Android는 fcm이다.
    environment text not null check (environment in ('production', 'sandbox', 'fcm')),
    updated_at timestamptz not null default now()
);
-- 이미 만든 DB는 위 create table이 건너뛰어서, environment 제약에 fcm이 없을 때만 다시 건다.
do $$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'device_tokens'::regclass and conname = 'device_tokens_environment_check' and pg_get_constraintdef(oid) like '%fcm%') then
        alter table device_tokens drop constraint if exists device_tokens_environment_check;
        alter table device_tokens add constraint device_tokens_environment_check check (environment in ('production', 'sandbox', 'fcm'));
    end if;
end $$;
create index if not exists idx_device_tokens_user_id on device_tokens (user_id);
-- iOS 홈 화면 위젯이 쓰는 토큰. 웹뷰의 로그인 정보를 위젯이 못 읽어서 따로 주고, 요약 읽기와 콕 찌르기만 된다. 해시만 둔다.
create table if not exists widget_tokens (
    token_hash bytea primary key,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now()
);
create index if not exists idx_widget_tokens_user_id on widget_tokens (user_id);
-- 어드민이 앱 밖에서 자기 채팅을 쓰려고 발급받은 API key. 한 사람에 하나고, 다시 발급하면 앞의 key는 못 쓴다. 해시만 둔다.
create table if not exists chat_api_keys (
    user_id uuid primary key references users(id) on delete cascade,
    key_hash bytea not null unique,
    created_at timestamptz not null default now()
);
-- 받지 않을 알림 종류(서버의 pushKinds 가운데). 비어 있으면 모두 받는다.
alter table users add column if not exists push_muted text[] not null default '{}';
-- 운명의 실 길이(두 사람 사이 거리)를 재고 지도에 찍으려고 주로 있는 곳을 둔다. 좌표는 서버가 소수 넷째 자리로 줄여 저장한다.
alter table users add column if not exists location_label text;
alter table users add column if not exists location_lat double precision;
alter table users add column if not exists location_lng double precision;

-- 질문과 상관없는 콕 찌르기. 사람마다 마지막으로 찌른 때만 두고, 서버가 이 시각으로 너무 잦은 찌르기를 막는다(pokeMinInterval).
create table if not exists pokes (
    from_user_id uuid primary key references users(id) on delete cascade,
    created_at timestamptz not null default now()
);
-- 연타를 모아 보낸 마지막 찌르기의 횟수
alter table pokes add column if not exists count int not null default 1 check (count > 0);
-- 살금살금 모드로 찌른 것. 상대 화면에 토스트와 흔들림을 띄우지 않는다.
alter table pokes add column if not exists quiet boolean not null default false;
-- 지금까지 콕 찌른 횟수. pokes는 마지막 찌르기만 두어서 통계용으로 따로 쌓는다. 상대가 바뀌면 그 커플에서 새로 센다.
create table if not exists poke_totals (
    user_id uuid not null references users(id) on delete cascade,
    couple_id uuid not null references couples(id) on delete cascade,
    total int not null default 0 check (total >= 0),
    primary key (user_id, couple_id)
);
-- 하루에 한 번 무료로 보내는 슈퍼 찌르기. 그날 산 초기화권 한 장마다 한 번 더 보낼 수 있고, round는 그날 몇 번째로 보낸 것인지다.
-- 받은 사람이 앱을 열어 화면에서 알리면 seen_at을 채우고, 그 전까지는 앱을 열 때마다 다시 알린다.
create table if not exists super_pokes (
    id uuid primary key default gen_random_uuid(),
    from_user_id uuid not null references users(id) on delete cascade,
    to_user_id uuid not null references users(id) on delete cascade,
    day date not null,
    round int not null default 1 check (round >= 1),
    count int not null check (count between 1 and 1000),
    created_at timestamptz not null default now(),
    seen_at timestamptz,
    unique (from_user_id, day, round)
);
create index if not exists super_pokes_unseen on super_pokes (to_user_id) where seen_at is null;
-- 살금살금 모드로 보낸 것. pokes.quiet처럼 상대 화면에 알리지 않는다.
alter table super_pokes add column if not exists quiet boolean not null default false;
-- 실타래로 산 슈퍼 찌르기 초기화권. 산 날(day)에만 쓸 수 있다.
create table if not exists super_poke_resets (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    price int not null check (price >= 0),
    created_at timestamptz not null default now()
);
create index if not exists super_poke_resets_user_day on super_poke_resets (user_id, day);

-- 일기 좋아요. 한 사람이 같은 글에 여러 번 누를 수 있어서 사람마다 누른 수를 쌓는다.
create table if not exists entry_likes (
    entry_id uuid not null references entries(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    count int not null check (count > 0),
    updated_at timestamptz not null default now(),
    primary key (entry_id, user_id)
);

-- 댓글 좋아요. 일기 좋아요와 달리 한 번 누르면 켜지고 다시 누르면 꺼진다.
create table if not exists comment_likes (
    comment_id uuid not null references comments(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (comment_id, user_id)
);

-- 오늘의 질문 답에 누른 하트. 댓글 하트처럼 한 번 누르면 켜지고 다시 누르면 꺼진다.
create table if not exists answer_likes (
    answer_id uuid not null references daily_answers(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (answer_id, user_id)
);

-- 탈퇴를 신청한 때. 바로 지우지 않고 accountGraceDays 뒤에 지워서, 그 전에 다시 로그인하면 되돌릴 수 있다.
alter table users add column if not exists deletion_requested_at timestamptz;
-- 지워질 날이 다가온 것을 상대에게 알린 때. 신청한 때보다 앞서면 지난번 신청 때 알린 것이라 다시 알린다.
alter table users add column if not exists deletion_warned_at timestamptz;
-- 상대가 탈퇴하거나 둘 중 한 사람이나 운영자가 연결을 끊어서 연결이 풀린 날(한국 날짜). 남은 사람 화면이 안내에 쓰고, 새 상대와 이어지면 비운다.
alter table users add column if not exists partner_left_on date;
-- 연결 끊기를 신청한 사람과 때. 상대가 동의하면 바로, 아니면 accountGraceDays 뒤에 둘의 기록을 지우고 연결을 끊는다. 비어 있으면 신청하지 않았다.
alter table couples add column if not exists unlink_requested_by uuid references users(id) on delete set null;
alter table couples add column if not exists unlink_requested_at timestamptz;
-- 끊길 날이 다가온 것을 두 사람에게 알린 때. 신청한 때보다 앞서면 지난번 신청 때 알린 것이라 다시 알린다.
alter table couples add column if not exists unlink_warned_at timestamptz;
-- 이어진 뒤 처음 여는 화면을 본 때. 비어 있거나 couples.linked_at보다 앞서면 지금 상대와 이어진 것을 아직 보지 않았다.
alter table users add column if not exists link_seen_at timestamptz;
-- 생일. 해마다 그날을 캘린더 기념일로 계산해 넣는다. 두 사람 중 누구나 둘의 생일을 고친다.
alter table users add column if not exists birthday date;
-- 살금살금 모드. 켜 두면 이 사람이 무엇을 해도(글, 댓글, 하트, 콕 찌르기, 선물 등) 상대에게 푸시가 가지 않는다.
alter table users add column if not exists quiet_mode boolean not null default false;
-- 밤에는 조용히 받기. 켜 두면 한국 시간 0시부터 8시까지 온 것은 일정 알림만 빼고 푸시 없이 받은 소식에만 남는다.
alter table users add column if not exists night_quiet boolean not null default false;
-- 연인 키우기 캐릭터의 파츠 조합(머리, 모자, 옷 등). 화면이 그대로 그리고 서버는 내용을 보지 않는다. 비어 있으면 기본 캐릭터다.
alter table users add column if not exists character jsonb;
-- 연인 키우기 방 꾸미기(벽지, 바닥, 커튼, 가구). character처럼 상대가 꾸며 주고, 비어 있으면 기본 방이다.
alter table users add column if not exists home jsonb;
-- 그 방에 자유롭게 놓은 가구의 좌표. {"items": [{"name", "x", "y", "flip"}], "base": [저장할 때의 home.furniture], "unowned": [산 기록 없이 놓여 있던 가구]}이고, 자유 배치로 저장한 적이 없으면 비어 있다.
-- home과 어긋날 수 있어서 읽을 때 맞춘다(server/internal/pet/home_items.go).
alter table users add column if not exists home_items jsonb;
-- 연인 키우기 캐릭터의 성별. 상대가 처음 돌보기 화면에 들어올 때 고르고, 그 뒤로는 성별 교환권으로만 바꾼다. 비어 있으면 아직 고르지 않았다.
alter table users add column if not exists pet_gender text check (pet_gender in ('male', 'female'));
-- 상대가 성별을 골라 이 캐릭터를 키우기 시작한 때. 하루 동안은 게이지가 바닥까지 내려가지 않는다. 비어 있으면 이 칸이 생기기 전에 시작했다.
alter table users add column if not exists pet_started_at timestamptz;
-- 캐릭터 주인이 고른 지금 기분과 고른 때. 상대가 키우는 내 캐릭터의 표정과 말에 보이고, petMoodTTL이 지나면 보이지 않는다.
-- 고를 수 있는 기분은 서버 petMoods가 정해서 DB에는 제약을 두지 않는다.
alter table users add column if not exists pet_mood text;
alter table users add column if not exists pet_mood_at timestamptz;
-- 성별 교환권을 쓴 기록. user_id는 성별이 바뀐 캐릭터 주인이고, 산 사람(bought_by)의 실타래에서 price만큼 빠진다. gender는 바꾼 뒤 성별이다.
create table if not exists pet_gender_swaps (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    bought_by uuid not null references users(id) on delete cascade,
    gender text not null check (gender in ('male', 'female')),
    price int not null check (price > 0),
    created_at timestamptz not null default now()
);
create index if not exists pet_gender_swaps_bought_by on pet_gender_swaps (bought_by);
-- 연인 키우기 캐릭터의 이름. 성별처럼 돌보는 상대가 짓고, 비어 있으면 화면에 주인 닉네임을 쓴다.
alter table users add column if not exists pet_name text;
-- 이름 변경권을 쓴 기록. user_id는 이름이 바뀐 캐릭터 주인이고, 바꾼 사람(renamed_by)의 실타래에서 price만큼 빠진다.
-- 캐릭터마다 처음 한 번은 price가 0이다.
create table if not exists pet_renames (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    renamed_by uuid not null references users(id) on delete cascade,
    name text not null,
    price int not null check (price >= 0),
    created_at timestamptz not null default now()
);
create index if not exists pet_renames_user_id on pet_renames (user_id);
create index if not exists pet_renames_renamed_by on pet_renames (renamed_by);
-- 상점에서 선물하기로 산 옷과 가구. 물건은 character_items에 받은 사람이 키우는 보낸 사람 캐릭터 몫으로 들어가고, 이 줄은 받은 사람에게 선물 팝업을 띄우려고 둔다.
-- 받은 사람이 팝업을 열어 보면 seen_at을 적는다.
create table if not exists pet_item_gifts (
    id uuid primary key default gen_random_uuid(),
    from_user_id uuid not null references users(id) on delete cascade,
    to_user_id uuid not null references users(id) on delete cascade,
    item text not null,
    created_at timestamptz not null default now(),
    seen_at timestamptz
);
create index if not exists pet_item_gifts_unseen on pet_item_gifts (to_user_id) where seen_at is null;
-- 받은 사람이 받은 선물 창에서 "고마워요"를 누른 때
alter table pet_item_gifts add column if not exists thanked_at timestamptz;
-- 게이지가 20 밑으로 떨어져 돌보는 사람(상대)에게 보낸 마지막 알림. 그 게이지를 다시 돌봐서 올린 뒤에 또 떨어져야 다시 보낸다.
create table if not exists pet_alerts (
    user_id uuid not null references users(id) on delete cascade,
    gauge text not null check (gauge in ('fullness', 'energy', 'happiness')),
    sent_at timestamptz not null,
    primary key (user_id, gauge)
);
-- 연인 키우기에서 상대에게 하루에 한 번까지만 보내는 소식을 user_id가 마지막으로 보낸 날(한국 날짜). kind는 서버 pet_daily.go가 정한다.
create table if not exists pet_daily_notes (
    user_id uuid not null references users(id) on delete cascade,
    kind text not null,
    day date not null,
    primary key (user_id, kind)
);
-- 상대가 user_id의 캐릭터와 방을 꾸며 준 것. 캐릭터마다 한 줄이고, 주인이 고맙다고 하면(thanked_at) 다음에 꾸며 줄 때 새로 적는다.
-- items는 새로 입히거나 놓은 상품 id이고 bought는 그 가운데 그때 산 것이다. 머리나 색만 바꿨으면 둘 다 비어 있다.
create table if not exists pet_makeovers (
    user_id uuid primary key references users(id) on delete cascade,
    items text[] not null default '{}',
    bought text[] not null default '{}',
    made_at timestamptz not null,
    thanked_at timestamptz
);
-- user_id가 고른 상태(users.pet_mood)에 상대가 보낸 답. mood_at은 답한 상태를 고른 때라서, 그새 상태를 바꾸면 보이지 않는다. 상태를 고르거나 지우면 비운다.
create table if not exists pet_mood_replies (
    user_id uuid not null references users(id) on delete cascade,
    mood_at timestamptz not null,
    reply text not null,
    created_at timestamptz not null,
    primary key (user_id, mood_at, reply)
);
-- 만나기의 대화. 두 캐릭터가 나눈 말을 보낸 차례(seq)로 남긴다. 소곤소곤 채팅(chat_messages)과는 섞지 않는다.
create table if not exists meet_talks (
    -- 화면이 만든 id. 답을 못 받아 다시 보내도 한 번만 남는다.
    id uuid primary key,
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    seq bigserial not null,
    body text not null,
    created_at timestamptz not null
);
create unique index if not exists meet_talks_couple on meet_talks (couple_id, seq);
-- 줍도감. 만나기에서 줍고, 따고, 낚고, 뽑아서 찾은 것을 커플이 같이 모은다. 무엇이 있는지(item)는 서버의 pet/meet_find.go가 안다.
create table if not exists meet_finds (
    couple_id uuid not null references couples(id) on delete cascade,
    item text not null,
    count int not null default 1 check (count > 0),
    first_user_id uuid not null references users(id) on delete cascade,
    first_at timestamptz not null,
    last_at timestamptz not null,
    primary key (couple_id, item)
);
-- 만나기에 남기는 글. kind는 소원 쪽지(wish), 자물쇠(lock), 편지(letter)이고 글자 수와 하루에 남길 수 있는 수는 서버의 pet/meet_keepsake.go가 안다.
create table if not exists meet_keepsakes (
    -- 화면이 만든 id. 답을 못 받아 다시 보내도 한 번만 남고, 쪽지와 자물쇠의 색도 이 값으로 정한다.
    id uuid primary key,
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null check (kind in ('wish', 'lock', 'letter')),
    seq bigserial not null,
    body text not null,
    created_at timestamptz not null,
    -- 편지를 받은 사람이 열어 본 때. 쪽지와 자물쇠는 비어 있다.
    read_at timestamptz
);
create unique index if not exists meet_keepsakes_couple on meet_keepsakes (couple_id, kind, seq);
-- 만나기에 글을 마지막으로 남긴 날(한국 날짜)과 그날 남긴 수. 지웠다 다시 남기며 하루 제한을 넘지 못하게 지운 것도 센다.
create table if not exists meet_keepsake_days (
    user_id uuid not null references users(id) on delete cascade,
    kind text not null,
    day date not null,
    count int not null check (count > 0),
    primary key (user_id, kind)
);
-- 텃밭. 만나기의 목장에서 커플이 지금 키우는 식물 하나다. 무엇을 심을 수 있고 물이 얼마나 드는지는 서버의 pet/meet_garden.go가 안다.
create table if not exists meet_gardens (
    couple_id uuid primary key references couples(id) on delete cascade,
    -- 몇 번째로 심은 것인지. 거둘 때마다 하나씩 는다.
    round int not null default 1 check (round > 0),
    plant text not null,
    growth int not null default 0 check (growth >= 0)
);
-- 텃밭에 사람마다 마지막으로 물을 준 날(한국 날짜)
create table if not exists meet_garden_waters (
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    primary key (couple_id, user_id)
);
-- 텃밭에서 거둔 기록. user_id는 거둔 사람이고 실타래는 두 사람이 모두 받는다.
create table if not exists meet_harvests (
    couple_id uuid not null references couples(id) on delete cascade,
    round int not null,
    plant text not null,
    user_id uuid not null references users(id) on delete cascade,
    harvested_at timestamptz not null,
    primary key (couple_id, round)
);
-- 사진첩. 만나기의 장면을 찍어 남긴 사진이다. 파일은 다른 사진과 같은 데에 photo_id로 두는데, 그 이름으로 여는 /api/photos는 로그인을 보지 않는다.
-- 그래서 photo_id는 화면에 주지 않고, 화면은 서명한 주소(pet/meet_photo.go)로만 사진을 받는다.
create table if not exists meet_photos (
    -- 화면이 만든 id. 답을 못 받아 다시 보내도 한 번만 남는다.
    id uuid primary key,
    photo_id uuid not null unique default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    -- 찍은 곳. 집은 찍은 사람 기준(myHome, partnerHome)이다.
    venue text not null,
    seq bigserial not null,
    width int not null,
    height int not null,
    bytes int not null,
    created_at timestamptz not null
);
create unique index if not exists meet_photos_couple on meet_photos (couple_id, seq);
-- 사진을 마지막으로 남긴 날(한국 날짜)과 그날 남긴 수. 지웠다 다시 남기며 하루 제한을 넘지 못하게 지운 것도 센다.
create table if not exists meet_photo_days (
    user_id uuid primary key references users(id) on delete cascade,
    day date not null,
    count int not null check (count > 0)
);
-- 오늘의 할 일을 사람과 날짜(한국)마다 몇 번 했는지. 무엇이 나오는지는 서버의 pet/pet_task.go가 사람과 날짜로 정한다.
create table if not exists pet_tasks (
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    -- 할 일마다 한 횟수. 끝난 것은 보상도 이미 나갔다.
    counts jsonb not null default '{}',
    primary key (user_id, day)
);
-- 우리 방. 둘이 함께 꾸미는 방의 벽지, 무늬, 바닥, 커튼이다. 처음 열 때 기본 가구와 같이 생긴다.
create table if not exists shared_rooms (
    couple_id uuid primary key references couples(id) on delete cascade,
    wall text not null default 'cream',
    pattern text not null default 'none',
    floor text not null default 'wood',
    curtain text not null default 'pink'
);
-- 우리 방에 놓은 가구. x와 y는 방 그림의 좌표이고 무엇을 뜻하는지는 화면(apps/web의 features/pet/room/roomPlan.ts)이 안다.
-- 나중에 만진 것(seq)이 겹친 것 가운데 위에 온다.
create table if not exists shared_room_items (
    -- 화면이 만든 id. 답을 못 받아 다시 보내도 하나만 놓인다.
    id uuid primary key,
    couple_id uuid not null references couples(id) on delete cascade,
    name text not null,
    x int not null,
    y int not null,
    is_flipped boolean not null default false,
    seq bigserial not null
);
create index if not exists shared_room_items_couple on shared_room_items (couple_id, seq);
-- 연인 키우기 돌보기 기록. to_user_id가 캐릭터 주인이고 from_user_id가 돌봐 준 사람(상대)이다. 게이지는 최근 petCareWindow의 기록으로 계산한다.
create table if not exists pet_cares (
    id bigserial primary key,
    from_user_id uuid not null references users(id) on delete cascade,
    to_user_id uuid not null references users(id) on delete cascade,
    action text not null check (action in ('feed', 'snack', 'sleep', 'walk', 'sing', 'hug', 'pat', 'love')),
    created_at timestamptz not null default now()
);
create index if not exists pet_cares_to_user on pet_cares (to_user_id, created_at desc);
-- 이 돌보기로 게이지가 실제로 오른 양. 애정 레벨 경험치이고, 게이지가 100이라 더 오르지 않으면 0이다. 연타를 모아 여러 줄을 넣을 때는 첫 줄에만 적는다.
alter table pet_cares add column if not exists xp int not null default 0;
-- 연인 키우기 의상 상점에서 산 옷. user_id는 옷을 입을 캐릭터 주인이고, 산 사람(bought_by)의 실타래에서 price만큼 빠진다.
-- item은 "칸:파츠"(예: top:hoodie)이고 같은 옷은 캐릭터마다 한 번만 산다.
create table if not exists character_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    bought_by uuid not null references users(id) on delete cascade,
    item text not null,
    price int not null check (price > 0),
    created_at timestamptz not null default now(),
    unique (user_id, item)
);
create index if not exists character_items_bought_by on character_items (bought_by);

-- 이메일 로그인 계정. 회원가입은 아직 없고 서버 명령(-create-email-couple)으로만 만든다. 이메일은 소문자로 둔다.
-- 비밀번호는 원문 대신 PBKDF2 해시("pbkdf2-sha256$반복 수$소금$해시")만 둔다.
create table if not exists email_accounts (
    email text primary key,
    user_id uuid not null unique references users(id) on delete cascade,
    password_hash text not null,
    created_at timestamptz not null default now()
);

-- 관리자가 더 준(음수면 거둔) 지난 날짜 쓰기 이용권. 사람마다 쌓이고, 달마다 받는 이용권에 더해서 센다.
create table if not exists pass_grants (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    amount int not null check (amount <> 0),
    reason text not null default '',
    granted_by uuid references users(id) on delete set null,
    created_at timestamptz not null default now()
);
create index if not exists idx_pass_grants_user_id on pass_grants (user_id);
-- 이용권으로 쓴 글을 지워서 돌아온 이용권 가운데 아직 다시 쓰지 않은 수. 지운 글로 이미 실타래를 받아서 다시 쓸 때는 실타래를 주지 않는다.
alter table users add column if not exists returned_passes int not null default 0;

-- 지운 계정의 이력. 누구였는지는 남기지 않고 언제 신청해서 언제 지웠는지만 둔다. via는 지운 주체다.
create table if not exists account_deletions (
    id uuid primary key default gen_random_uuid(),
    requested_at timestamptz,
    deleted_at timestamptz not null default now(),
    via text not null check (via in ('expired', 'admin'))
);
create index if not exists idx_account_deletions_deleted_at on account_deletions (deleted_at);

-- 접속한 날(한국 날짜). 어드민의 일별 접속자 추이에만 쓰고, activeDaysKept일이 지나면 지운다.
create table if not exists user_active_days (
    user_id uuid not null references users(id) on delete cascade,
    day date not null,
    primary key (user_id, day)
);
create index if not exists idx_user_active_days_day on user_active_days (day);

-- 어드민이 계정에 한 일. 대상 계정이 지워져도 남도록 외래 키를 걸지 않고 id만 둔다.
create table if not exists admin_actions (
    id uuid primary key default gen_random_uuid(),
    admin_id uuid references users(id) on delete set null,
    action text not null,
    target_id text not null default '',
    detail text not null default '',
    created_at timestamptz not null default now()
);
create index if not exists idx_admin_actions_created_at on admin_actions (created_at desc);

-- 패치노트. 어드민이 고치고, 화면은 /api/patch-notes로 읽는다. 처음 한 번은 서버가 patch_notes_seed.json으로 채운다.
create table if not exists patch_notes (
    day date primary key,
    items text[] not null check (cardinality(items) > 0),
    updated_at timestamptz not null default now()
);

-- 한 번만 돌아야 하는 데이터 옮기기. 이름을 남겨 두어 서버를 다시 켜도 또 돌지 않는다.
create table if not exists data_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
);
-- 정하자 대화 알림을 댓글(comment)에서 chat으로 나눴다. 댓글 알림을 꺼 둔 사람은 대화 알림도 꺼진 채로 둔다.
with first_run as (
    insert into data_migrations (name) values ('split-chat-push') on conflict do nothing returning 1
)
update users set push_muted = array_append(push_muted, 'chat')
where exists (select 1 from first_run) and 'comment' = any(push_muted) and not ('chat' = any(push_muted));
-- 캘린더 알림에 기념일 알림(anniversary)을 더했다. 캘린더 알림을 모두 꺼 둔 사람은 기념일 알림도 꺼진 채로 둔다.
with first_run as (
    insert into data_migrations (name) values ('mute-anniversary-push') on conflict do nothing returning 1
)
update users set push_muted = array_append(push_muted, 'anniversary')
where exists (select 1 from first_run) and push_muted @> array['schedule', 'reminder'] and not ('anniversary' = any(push_muted));

-- 소곤소곤 질문 대화의 메시지를 수정한 때. 수정한 적이 없으면 null이다.
alter table question_messages add column if not exists edited_at timestamptz;
-- 지운 때. 행은 남기고 글만 지워서, 대화의 그 자리가 두 사람 모두에게 지운 메시지로 보인다.
alter table question_messages add column if not exists deleted_at timestamptz;

-- 질문마다 내가 대화를 마지막으로 본 때. 대화를 채팅으로 합친 뒤로는 읽지도 쓰지도 않는다. 앞 버전으로 되돌려도 돌아가게 표만 남긴다.
create table if not exists question_reads (
    question_id uuid not null references questions(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    read_at timestamptz not null default now(),
    primary key (question_id, user_id)
);
-- 이 표가 생기기 전에 오간 대화는 모두 본 것으로 친다. 안 그러면 표가 생기는 순간 예전 대화가 전부 새 대화로 뜬다.
with first_run as (
    insert into data_migrations (name) values ('backfill-question-reads') on conflict do nothing returning 1
)
insert into question_reads (question_id, user_id)
select q.id, u.id from questions q join users u on u.couple_id = q.couple_id
where exists (select 1 from first_run)
on conflict do nothing;

-- 실타래(선물을 사는 재화, 코드와 API에서는 points). 쌓이거나 빠진 일을 한 줄씩 둔다.
-- reason이 entry면 그날(day) 처음 남긴 끄적끄적으로 받은 것이라 사람마다 하루 한 줄만 있다. 글을 지웠다 다시 써도 다시 쌓이지 않는다.
-- admin이면 관리자가 준(음수면 거둔) 것이고 note에 사유를 둔다. 받은 사람이 화면에서 확인하면 seen_at을 적는다.
-- exchange면 받은 선물(gift_id)을 실타래로 바꾼 것이고, pass면 실타래로 지난 날짜 쓰기 이용권을 산 것(음수)이다.
-- level이면 연인 키우기 애정 레벨 보상이고 pet_level_rewards에 같이 적는다.
-- trip이면 지도에서 보낸 것이 상대에게 닿아 받은 완주 보상이고 map_trips에 같이 적는다. meet이면 두 사람이 보낸 것이 실 위에서 만나 받은 것이라 사람마다 하루 meetRewardsPerDay줄까지만 있다.
-- attendance면 출석 보상이라 사람마다 하루(day) 한 줄만 있다.
-- find면 만나기에서 줍도감에 없던 것을 처음 찾아 받은 것이고 note에 찾은 것(meet_finds.item)을 둔다.
-- task면 연인 키우기의 오늘의 할 일을 해내 받은 것이고 note에 무엇을 했는지 둔다. 셋을 다 해서 더 받은 덤은 note가 all이다.
-- badge면 연인 키우기의 배지 한 단계를 받은 것이고 note에 배지(pet_badges.badge)를 둔다.
-- garden이면 만나기의 텃밭에서 둘이 키운 것을 거둬 두 사람이 저마다 받은 것이고 note에 식물(meet_harvests.plant)을 둔다.
-- unlink면 커플이 풀리면서 지워진 선물, 외형, 성별 교환권, 이름 바꾸기에 이미 쓴 실타래를 그대로 뺀 것(음수)이다.
create table if not exists point_grants (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    amount int not null check (amount <> 0),
    reason text not null check (reason in ('entry', 'admin', 'exchange', 'pass', 'level', 'trip', 'meet', 'attendance', 'unlink', 'find', 'task', 'badge', 'garden')),
    day date,
    note text,
    granted_by uuid references users(id) on delete set null,
    created_at timestamptz not null default now(),
    seen_at timestamptz,
    gift_id uuid unique,
    check (reason <> 'entry' or day is not null)
);
create unique index if not exists point_grants_entry_day on point_grants (user_id, day) where reason = 'entry';
create unique index if not exists point_grants_attendance_day on point_grants (user_id, day) where reason = 'attendance';
-- 이미 만든 DB는 위 create table이 건너뛰어서, reason 제약에 garden이 없을 때만 다시 건다.
do $$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'point_grants'::regclass and conname = 'point_grants_reason_check' and pg_get_constraintdef(oid) like '%''garden''%') then
        alter table point_grants drop constraint if exists point_grants_reason_check;
        alter table point_grants add constraint point_grants_reason_check check (reason in ('entry', 'admin', 'exchange', 'pass', 'level', 'trip', 'meet', 'attendance', 'unlink', 'find', 'task', 'badge', 'garden'));
    end if;
end $$;
-- 연인 키우기 애정 레벨 보상을 받은 기록. pet_id는 레벨이 오른 캐릭터 주인이고, 돌보는 사람(claimed_by)이 레벨마다 한 번 받는다.
create table if not exists pet_level_rewards (
    pet_id uuid not null references users(id) on delete cascade,
    level int not null check (level >= 2),
    claimed_by uuid not null references users(id) on delete cascade,
    grant_id uuid not null references point_grants(id) on delete cascade,
    claimed_at timestamptz not null default now(),
    primary key (pet_id, level)
);
-- 배지를 단계마다 받은 기록. 어떤 배지가 있고 얼마나 하면 받는지는 서버의 pet/pet_badge.go가 안다.
create table if not exists pet_badges (
    user_id uuid not null references users(id) on delete cascade,
    badge text not null,
    tier int not null check (tier >= 1),
    grant_id uuid not null references point_grants(id) on delete cascade,
    claimed_at timestamptz not null,
    primary key (user_id, badge, tier)
);
-- 배지의 진행도 가운데 다른 표에 남지 않는 것을 사람마다 센 수. kind는 끝까지 한 미니게임 판(game), 이긴 판(win), 만나기에서 간 바깥 장소(venue:장소)다.
create table if not exists pet_deeds (
    user_id uuid not null references users(id) on delete cascade,
    kind text not null,
    count int not null default 1,
    primary key (user_id, kind)
);
-- 할 일 셋을 다 한 날은 그 덤을 받은 줄로 센다. 돌보기 화면을 열 때마다 세어서 실타래 기록을 다 훑지 않게 한다.
create index if not exists point_grants_task_bonus on point_grants (user_id) where reason = 'task' and note = 'all';
-- 선물. 보낸 사람의 실타래에서 price만큼 빠진다. seen_at은 받은 사람이 화면에서 선물을 열어 본 때다.
create table if not exists gifts (
    id uuid primary key default gen_random_uuid(),
    from_user_id uuid not null references users(id) on delete cascade,
    to_user_id uuid not null references users(id) on delete cascade,
    kind text not null,
    price int not null check (price > 0),
    created_at timestamptz not null default now(),
    seen_at timestamptz,
    -- 받은 사람이 선물을 쓴 때. 처음에는 실타래로 바꿨고 지금은 애정 경험치로 쓴다. 보낸 사람에게는 알리지 않고 보낸 기록도 그대로 보여 준다.
    exchanged_at timestamptz
);
-- 받은 사람이 선물을 써서 보낸 사람 캐릭터에 쌓은 애정 경험치. 실타래로 바꾼 예전 선물은 0이다.
alter table gifts add column if not exists xp int not null default 0;
-- 보낸 사람이 붙인 한마디와, 받은 사람이 받은 선물 창에서 "고마워요"를 누른 때. 누르면 보낸 사람의 종 목록과 주고받은 기록에 남는다.
alter table gifts add column if not exists note text not null default '';
alter table gifts add column if not exists thanked_at timestamptz;
create index if not exists gifts_to_user on gifts (to_user_id, created_at desc);
create index if not exists gifts_from_user on gifts (from_user_id, created_at desc);
-- 선물 기능을 넣기 전에 남긴 끄적끄적도 한 번만 실타래로 쳐 준다. 그때는 기념일을 따지지 않고 모두 100개씩이다.
with first_run as (
    insert into data_migrations (name) values ('backfill-entry-points') on conflict do nothing returning 1
)
insert into point_grants (user_id, amount, reason, day)
select user_id, 100, 'entry', day from entries where exists (select 1 from first_run)
on conflict (user_id, day) where reason = 'entry' do nothing;

-- 지도에서 상대에게 보낸 것(거북이, 토끼 같은 이동 수단). 출발할 때 두 사람 위치와 거리를 적어 두고 그 실 위로만 간다.
-- 새로 보내거나 가는 중에 누구든 위치를 바꾸면 ended_at을 적어 끝낸다. 도착한 것을 보낸 사람이 누르면 claimed_at을 적고 완주 보상(reward)을 준다.
-- 완주 보상은 수단마다 하루(reward_day, 한국 날짜) 한 번이라 그날 이미 받았으면 reward가 0이다.
create table if not exists map_trips (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    traveler text not null,
    from_lat double precision not null,
    from_lng double precision not null,
    to_lat double precision not null,
    to_lng double precision not null,
    distance_km double precision not null check (distance_km > 0),
    started_at timestamptz not null,
    arrives_at timestamptz not null,
    ended_at timestamptz,
    claimed_at timestamptz,
    reward int not null default 0,
    reward_day date,
    grant_id uuid references point_grants(id) on delete set null
);
-- 마주 오던 것과 만나 멈추기 시작한 때들. 만날 때마다 거기서 meetPause만큼 머물고 밀린 길을 meetBoost 안에 따라잡아서, arrives_at은 meetBoost만큼 늦다.
alter table map_trips add column if not exists pauses timestamptz[] not null default '{}';
-- 실을 따라 지나는 시/군/구 구간. [{from, name}]이고 from은 실을 따라 간 몫(0~1)이다. 출발할 때 카카오 로컬 API로 한 번 구한다.
alter table map_trips add column if not exists regions jsonb not null default '[]';
-- 한 번만 멈출 수 있던 때의 열을 옮기고 없앤다.
do $$
begin
    if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'map_trips' and column_name = 'paused_at') then
        update map_trips set pauses = array[paused_at] where paused_at is not null and pauses = '{}';
        alter table map_trips drop column paused_at;
    end if;
end $$;
-- 상대에게 닿은 것을 보낸 사람에게 알린 때. 이 열을 더할 때 이미 닿아 있던 것은 알린 것으로 적어서, 배포하자마자 예전 도착 알림이 한꺼번에 나가지 않게 한다.
do $$
begin
    if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'map_trips' and column_name = 'arrival_sent_at') then
        alter table map_trips add column arrival_sent_at timestamptz;
        update map_trips set arrival_sent_at = now() where arrives_at <= now();
    end if;
end $$;
create unique index if not exists map_trips_active on map_trips (user_id) where ended_at is null and claimed_at is null;
create unique index if not exists map_trips_reward_day on map_trips (user_id, traveler, reward_day) where reward > 0;
-- 두 사람이 보낸 것이 실 위에서 마주치는 때. 나중에 출발한 쪽이 출발할 때 계산해 두고, 그때가 되면 서버가 푸시를 보내고 sent_at을 적는다.
create table if not exists map_meetings (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    trip_a uuid not null references map_trips(id) on delete cascade,
    trip_b uuid not null references map_trips(id) on delete cascade,
    met_at timestamptz not null,
    at_lat double precision not null,
    at_lng double precision not null,
    sent_at timestamptz,
    unique (trip_a, trip_b)
);
create index if not exists map_meetings_due on map_meetings (met_at) where sent_at is null;
-- 지도에 꽂은 깃발. 주소 검색에서 고른 곳을 두 사람이 같이 본다. name은 꽂은 사람이 고쳐 쓸 수 있고 address는 검색 결과의 주소다.
create table if not exists map_flags (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    name text not null,
    address text not null default '',
    lat double precision not null,
    lng double precision not null,
    created_at timestamptz not null default now()
);
create index if not exists map_flags_couple on map_flags (couple_id, created_at);
-- 깃발에서 따로 고른 색(#rrggbb). 비어 있으면 아래 깃발 색 규칙대로 그린다.
alter table map_flags add column if not exists color text;
alter table map_flags add column if not exists memo text not null default '';
-- 깃발에 단 표시. visited(갔던 곳), star(가보고 싶은 곳), heart(좋았던 곳)를 이 순서로 둔다.
alter table map_flags add column if not exists marks text[] not null default '{}';
-- 지도에서 뽑은 깃발. 지우지 않고 숨겨서, 다시 꽂으면 이름과 메모, 색, 표시, 이은 버킷리스트가 그대로 돌아온다. 뽑아 둔 곳에서 지우면 그때 지운다.
alter table map_flags add column if not exists hidden boolean not null default false;
-- 깃발 색 규칙에서 고른 색. 꽂은 사람마다 하나, 갔던 곳과 여러 번 간 곳에 하나씩이고 두 사람 지도에 같이 쓴다. 비어 있으면 화면이 기본 색으로 그린다.
alter table users add column if not exists flag_color text check (flag_color ~ '^#[0-9a-f]{6}$');
alter table couples add column if not exists flag_visited_color text check (flag_visited_color ~ '^#[0-9a-f]{6}$');
alter table couples add column if not exists flag_revisited_color text check (flag_revisited_color ~ '^#[0-9a-f]{6}$');

-- 지도에서 위치 공유를 켠 동안의 기기 위치. 사람마다 마지막 한 줄만 두고, 2분 넘게 새 위치가 없으면 서버가 지운다(live_location.go).
create table if not exists live_locations (
    user_id uuid primary key references users (id) on delete cascade,
    couple_id uuid not null references couples (id) on delete cascade,
    lat double precision not null,
    lng double precision not null,
    heading double precision,
    updated_at timestamptz not null
);
-- 공유 위치를 보내는 화면(X-Client-Id). 같은 사람이 여러 기기에서 켜면 마지막으로 켠 화면 것만 받는다.
alter table live_locations add column if not exists device_id text not null default '';
-- 상대가 나에게 한 일(콕 찌르기, 선물, 상태, 글과 댓글 같은 것)을 머리줄 종 목록에 보여 준다. 푸시와 같은 문구를 쓰고 사람마다 최근 inboxKept개만 둔다.
create table if not exists inbox_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    from_user_id uuid not null references users(id) on delete cascade,
    kind text not null,
    title text not null default '',
    body text not null,
    path text not null,
    created_at timestamptz not null default now()
);
create index if not exists inbox_items_user on inbox_items (user_id, created_at desc);
-- 운영자가 실타래나 이용권을 준 소식과 일정 알림, 기념일 알림은 보낸 사람 없이 남긴다.
alter table inbox_items alter column from_user_id drop not null;
-- 종 목록을 마지막으로 연 때. 이보다 뒤에 온 것만 안 읽은 것으로 센다.
alter table users add column if not exists inbox_read_at timestamptz;
-- 종 목록에서 지운 때. 잠깐 되돌릴 수 있게 표시만 해 두었다가 지난 것은 정리할 때 행을 지운다.
alter table inbox_items add column if not exists deleted_at timestamptz;
-- 종 목록을 열지 않고 토스트를 눌러 본 때. 같은 줄에 소식이 더 모이면 created_at이 뒤가 되어 다시 안 읽은 것이 된다.
alter table inbox_items add column if not exists read_at timestamptz;
-- 잇달아 온 같은 소식을 한 줄로 모으는 열쇠와 그 줄에 모은 횟수(찌른 횟수 등). 열쇠가 비면 모으지 않는 소식이다.
alter table inbox_items add column if not exists merge_key text not null default '';
alter table inbox_items add column if not exists count int not null default 1;
-- 버킷리스트. 두 사람이 같이 하고 싶은 것을 모아 두고, 한 사람이 다 했다고 체크하면 done_at과 done_by를 적는다.
-- categories는 eat(먹기), go(가기), do(하기) 가운데 여러 개를 고르거나 하나도 안 고를 수 있다.
create table if not exists bucket_items (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    title text not null,
    categories text[] not null default '{}' check (categories <@ array['eat', 'go', 'do']),
    created_at timestamptz not null default now(),
    done_at timestamptz,
    done_by uuid references users(id) on delete set null
);
create index if not exists bucket_items_couple on bucket_items (couple_id, created_at desc);
-- 먹도감. 두 사람이 먹고 싶은 음식을 담아 두고, 같이 먹으면 eaten_on에 먹은 날을 적는다.
-- photo_* 칸은 food_photos의 첫 장이고, 사진을 한 장만 쓰는 곳이 읽는다. 파일은 끄적끄적 사진과 같은 폴더에 둔다.
create table if not exists food_items (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    name text not null,
    memo text not null default '',
    created_at timestamptz not null default now(),
    eaten_on date,
    photo_id uuid,
    photo_width int,
    photo_height int,
    photo_bytes int
);
-- 띄어쓰기와 영문 대소문자만 다른 이름은 같은 음식으로 본다. 이름에 남는 공백은 cleanFoodName이 ' ' 한 칸으로 줄여 둔 것뿐이다.
drop index if exists food_items_couple_name;
create unique index if not exists food_items_couple_name_key on food_items (couple_id, lower(replace(name, ' ', '')));
create index if not exists food_items_couple on food_items (couple_id, created_at);
-- 한식(korean), 양식(western), 중식(chinese), 일식(japanese), 아시안(asian), 디저트(dessert) 가운데 여러 개를 고르거나 하나도 안 고를 수 있다.
alter table food_items add column if not exists categories text[] not null default '{}';
-- 열을 먼저 만든 DB에는 asian이 없는 제약이 걸려 있어서, asian이 없을 때만 다시 건다.
do $$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'food_items'::regclass and conname = 'food_items_categories_check' and pg_get_constraintdef(oid) like '%asian%') then
        alter table food_items drop constraint if exists food_items_categories_check;
        alter table food_items add constraint food_items_categories_check
            check (categories <@ array['korean', 'western', 'chinese', 'japanese', 'asian', 'dessert']);
    end if;
end $$;
-- 두 사람이 먹도감에 직접 추가한 카테고리. 띄어쓰기와 영문 대소문자만 다른 이름은 같은 카테고리로 본다.
create table if not exists food_categories (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now()
);
create unique index if not exists food_categories_couple_name_key on food_categories (couple_id, lower(replace(name, ' ', '')));
-- 음식에 단 food_categories의 id. 배열이라 외래 키를 걸 수 없어서, 카테고리를 지우는 쪽(HandleDeleteCategory)이 여기서도 뺀다.
alter table food_items add column if not exists custom_categories uuid[] not null default '{}';
-- 늘 있는 카테고리였던 주류(alcohol)를 단 음식은 그 커플이 직접 추가한 카테고리로 옮긴다.
insert into food_categories (couple_id, name)
    select distinct couple_id, '주류' from food_items where 'alcohol' = any(categories)
    on conflict do nothing;
update food_items f set categories = array_remove(f.categories, 'alcohol'), custom_categories = array_remove(f.custom_categories, c.id) || c.id
    from food_categories c
    where c.couple_id = f.couple_id and lower(replace(c.name, ' ', '')) = '주류' and 'alcohol' = any(f.categories);

-- 먹었거나 먹으러 갈 곳. 장소 검색에서 고른 곳이고, place_label이 없으면 장소를 안 고른 음식이다. 지도의 먹도감 표시가 이 좌표를 쓴다.
alter table food_items add column if not exists place_label text;
alter table food_items add column if not exists place_address text;
alter table food_items add column if not exists place_lat double precision;
alter table food_items add column if not exists place_lng double precision;
-- 지도에서 뽑은 음식. 장소는 그대로 두고 지도에만 띄우지 않는다. 장소를 바꾸거나 다시 꽂으면 false가 된다.
alter table food_items add column if not exists map_hidden boolean not null default false;

-- 버킷리스트와 이은 먹도감 음식과 깃발. 음식 하나에는 버킷리스트 하나만 잇고, 깃발 하나에는 같은 자리를 갈 곳으로 고른 버킷리스트를 여럿 잇는다.
-- 이어도 버킷리스트 체크와 먹은 날, 깃발 표시는 서로 따로 둔다. 지도 화면만 체크한 버킷리스트와 이은 자리를 갔던 곳으로 그린다.
-- 음식이나 깃발을 지우면 버킷리스트는 남고 이은 것만 풀린다.
alter table bucket_items add column if not exists food_id uuid references food_items(id) on delete set null;
alter table bucket_items add column if not exists flag_id uuid references map_flags(id) on delete set null;
create unique index if not exists bucket_items_food_key on bucket_items (food_id);
-- 깃발 하나에 버킷리스트 하나만 잇던 때의 유일 인덱스를 걷어 낸다.
drop index if exists bucket_items_flag_key;
create index if not exists bucket_items_flag on bucket_items (flag_id);

-- 놀도감. 두 사람이 같이 보는 영화, 시리즈, 공연, 전시회를 모은다. 같이 본 날이 seen_on이고, 아직 안 봤으면 null이다.
-- 포스터는 한 장이고, 먹도감 사진처럼 끄적끄적 사진과 같은 폴더에 둔다.
create table if not exists play_items (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    title text not null,
    category text not null check (category in ('movie', 'series', 'show', 'exhibition')),
    memo text not null default '',
    seen_on date not null,
    created_at timestamptz not null default now(),
    photo_id uuid,
    photo_width int,
    photo_height int,
    photo_bytes int
);
create index if not exists play_items_couple on play_items (couple_id, created_at);
-- 처음에는 본 것만 적어서 not null이었다. 볼 것도 담게 되면서 푼다.
alter table play_items alter column seen_on drop not null;
-- 이미 만든 DB는 위 create table이 건너뛰어서, category 제약에 series가 없을 때만 다시 건다.
do $$
begin
    if not exists (select 1 from pg_constraint where conrelid = 'play_items'::regclass and conname = 'play_items_category_check' and pg_get_constraintdef(oid) like '%series%') then
        alter table play_items drop constraint if exists play_items_category_check;
        alter table play_items add constraint play_items_category_check check (category in ('movie', 'series', 'show', 'exhibition'));
    end if;
end $$;

-- 먹도감, 놀도감, 버킷리스트를 마지막으로 고친 때. 체크와 사진도 올린다.
-- 수정 창이 연 때의 값을 baseUpdatedAt으로 보내서, 그사이 상대가 고친 것을 모르고 덮어쓰지 않게 막는다.
alter table food_items add column if not exists updated_at timestamptz not null default now();
alter table play_items add column if not exists updated_at timestamptz not null default now();
alter table bucket_items add column if not exists updated_at timestamptz not null default now();

-- 놀도감의 본 날을 누가 언제 적었는지. 이 칸이 생기기 전에 적은 날은 둘 다 null이다.
alter table play_items add column if not exists seen_by uuid references users(id) on delete set null;
alter table play_items add column if not exists seen_checked_at timestamptz;

-- 봤거나 보러 갈 곳. 열마다 뜻은 food_items의 장소 열과 같다.
alter table play_items add column if not exists place_label text;
alter table play_items add column if not exists place_address text;
alter table play_items add column if not exists place_lat double precision;
alter table play_items add column if not exists place_lng double precision;
alter table play_items add column if not exists map_hidden boolean not null default false;
-- 놀도감의 작품을 보러 가는 일정. 작품 하나에 일정을 여럿 이을 수 있고, 작품을 지우면 일정은 남고 이은 것만 풀린다.
alter table schedules add column if not exists play_id uuid references play_items(id) on delete set null;
create index if not exists schedules_play on schedules (play_id);
-- 같이 본 시각. 안 적었으면 null이고, 본 날이 없으면 늘 null이다.
alter table play_items add column if not exists seen_time time;
-- from_dex는 놀도감의 본 날에서 저절로 생긴 일정이다. 도감의 이름, 장소, 날과 시각을 따라 바뀌고 그날을 빼면 지워진다. 사람이 일정을 직접 고치면 false가 되어 더 따라가지 않는다.
-- 열을 처음 만들 때만 이미 본 작품의 일정을 채운다. 켤 때마다 채우면 사용자가 지운 일정이 되살아난다.
do $$
begin
    if not exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'schedules' and column_name = 'from_dex') then
        alter table schedules add column from_dex boolean not null default false;
        insert into schedules (couple_id, author_id, title, starts_on, ends_on, location, together, play_id, from_dex)
            select p.couple_id, coalesce(p.seen_by, p.author_id), p.title, p.seen_on, p.seen_on, coalesce(p.place_label, ''), true, p.id, true
            from play_items p
            where p.seen_on is not null and coalesce(p.seen_by, p.author_id) is not null and not exists (
                select 1 from schedules s where s.play_id = p.id and p.seen_on between s.starts_on and s.ends_on);
        insert into schedule_places (schedule_id, position, label, address, lat, lng)
            select s.id, 0, p.place_label, coalesce(p.place_address, ''), p.place_lat, p.place_lng
            from schedules s join play_items p on p.id = s.play_id
            where s.from_dex and p.place_label is not null;
    end if;
end $$;

-- 버킷리스트에 남기는 한 줄 메모와 사진 한 장. 사진 파일은 먹도감 사진과 같은 폴더에 둔다.
alter table bucket_items add column if not exists memo text not null default '';
alter table bucket_items add column if not exists photo_id uuid;
alter table bucket_items add column if not exists photo_width int;
alter table bucket_items add column if not exists photo_height int;
alter table bucket_items add column if not exists photo_bytes int;

-- 음식을 같이 먹은 날을 하루에 하나씩 쌓는다. checked_by와 checked_at은 그 날을 누가 언제 적었는지다.
-- food_items.eaten_on은 이 가운데 가장 최근 날로 늘 맞춰 둔다. 위젯과 지도는 그 칸만 읽는다.
create table if not exists food_eaten_days (
    food_id uuid not null references food_items(id) on delete cascade,
    day date not null,
    checked_by uuid references users(id) on delete set null,
    checked_at timestamptz,
    primary key (food_id, day)
);
-- 먹은 날을 쌓기 전에 적은 날을 옮긴다. 이 표를 모르는 버전으로 되돌렸다가 다시 올렸으면 그동안 바뀐 eaten_on에 맞춘다.
delete from food_eaten_days d using food_items f where f.id = d.food_id and (f.eaten_on is null or d.day > f.eaten_on);
insert into food_eaten_days (food_id, day) select id, eaten_on from food_items where eaten_on is not null on conflict do nothing;
-- 그날 먹은 시각. 안 적었으면 null이다.
alter table food_eaten_days add column if not exists eaten_time time;

-- 먹은 음식의 사진. id가 파일 이름이고, position이 가장 앞선 것이 대표 사진이다.
create table if not exists food_photos (
    id uuid primary key default gen_random_uuid(),
    food_id uuid not null references food_items(id) on delete cascade,
    position int not null,
    width int not null,
    height int not null,
    bytes int not null,
    created_at timestamptz not null default now()
);
create index if not exists food_photos_food on food_photos (food_id, position);
-- 한 장만 넣던 때의 사진을 옮긴다. 이 표를 모르는 버전으로 되돌린 동안 대표 사진을 바꾸거나 뺐으면, 파일이 없어진 첫 장을 버리고 맞춘다.
delete from food_photos p using food_items f, (select distinct on (food_id) food_id, id from food_photos order by food_id, position, id) cover
    where p.id = cover.id and f.id = cover.food_id and f.photo_id is distinct from cover.id;
insert into food_photos (id, food_id, position, width, height, bytes)
    select f.photo_id, f.id, coalesce((select min(p.position) from food_photos p where p.food_id = f.id), 1) - 1, f.photo_width, f.photo_height, coalesce(f.photo_bytes, 0)
    from food_items f where f.photo_id is not null and f.photo_width is not null and f.photo_height is not null on conflict do nothing;
update food_items f set photo_id = cover.id, photo_width = cover.width, photo_height = cover.height, photo_bytes = cover.bytes
    from (select distinct on (food_id) * from food_photos order by food_id, position, id) cover where f.id = cover.food_id and f.photo_id is null;

-- 먹은 음식에 단 댓글. 글, 별점, 음성 가운데 하나는 있다. liked는 댓글 쓴 사람의 상대가 켠 하트다.
create table if not exists food_comments (
    id uuid primary key default gen_random_uuid(),
    food_id uuid not null references food_items(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    body text not null default '',
    rating numeric(2, 1) check (rating between 0.1 and 5),
    created_at timestamptz not null default now(),
    edited_at timestamptz,
    voice_id uuid,
    voice_ms int,
    voice_ext text check (voice_ext in ('m4a', 'webm')),
    voice_wave bytea check (octet_length(voice_wave) between 1 and 64),
    liked boolean not null default false
);
-- 처음에는 별점을 0.5점 단위로만 받았다.
do $$
begin
    if exists (select 1 from pg_constraint where conrelid = 'food_comments'::regclass and conname = 'food_comments_rating_check' and pg_get_constraintdef(oid) like '%trunc%') then
        alter table food_comments drop constraint food_comments_rating_check;
        alter table food_comments add constraint food_comments_rating_check check (rating between 0.1 and 5);
    end if;
end $$;
create index if not exists food_comments_food on food_comments (food_id, created_at);

-- 도감 번호. 추가할 때 couples의 food_no, play_no를 하나 올려서 적고, 지운 번호는 다시 쓰지 않는다. 0이면 아직 번호를 안 붙인 것이다.
alter table couples add column if not exists food_no int not null default 0;
alter table couples add column if not exists play_no int not null default 0;
alter table food_items add column if not exists no int not null default 0;
alter table play_items add column if not exists no int not null default 0;
-- 번호가 없는 것에 추가한 순서대로 이어 붙인다. 번호를 모르는 버전으로 되돌렸다가 다시 올려도 그동안 추가한 것만 뒤에 붙는다.
with numbered as (
    select f.id, f.couple_id, c.food_no + row_number() over (partition by f.couple_id order by f.created_at, f.id) as no
    from food_items f join couples c on c.id = f.couple_id where f.no = 0
), counted as (
    update couples c set food_no = n.last from (select couple_id, max(no) as last from numbered group by couple_id) n where c.id = n.couple_id
)
update food_items f set no = n.no from numbered n where f.id = n.id;
with numbered as (
    select p.id, p.couple_id, c.play_no + row_number() over (partition by p.couple_id order by p.created_at, p.id) as no
    from play_items p join couples c on c.id = p.couple_id where p.no = 0
), counted as (
    update couples c set play_no = n.last from (select couple_id, max(no) as last from numbered group by couple_id) n where c.id = n.couple_id
)
update play_items p set no = n.no from numbered n where p.id = n.id;

-- 공휴일. 서버가 천문연 특일 정보에서 받아 해마다 통째로 바꾼다(holidays.go). 캘린더 화면에만 보이고 ics에는 넣지 않는다.
-- 어린이날과 부처님오신날처럼 하루에 둘이 겹칠 수 있어서 날짜와 이름을 함께 키로 쓴다.
create table if not exists holidays (
    day date not null,
    name text not null,
    primary key (day, name)
);

-- 천문연 특일 정보의 기념일과 잡절. 공휴일처럼 해마다 통째로 바꾼다. special_days가 이름으로 골라 쓴다.
create table if not exists observance_dates (
    day date not null,
    name text not null,
    primary key (day, name)
);

-- 캘린더에 보여 줄 기념일과 잡절. 모든 커플이 같은 목록을 보고 어드민이 고친다(special_days.go).
-- 매년 날짜가 같으면 month, day를, 음력처럼 해마다 바뀌면 observance_dates의 이름(source_name)을 쓴다.
create table if not exists special_days (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    month int check (month between 1 and 12),
    day int check (day between 1 and 31),
    source_name text,
    enabled boolean not null default true,
    created_at timestamptz not null default now(),
    check ((source_name is null) = (month is not null and day is not null))
);

-- 등급과 일반이 아닌 등급으로 바꾼 때. 어드민이 사람마다 정하고 기본은 general이다.
-- general < premium < super 순서고 윗 등급은 아랫 등급의 기능을 모두 쓴다(PremiumLevel.AtLeast).
alter table users add column if not exists premium_level text not null default 'general' check (premium_level in ('general', 'premium', 'super'));
alter table users add column if not exists premium_since timestamptz;
-- 예전에는 premium_tier에 premium이나 super를 넣고 일반은 비워 뒀다.
do $$
begin
    if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'users' and column_name = 'premium_tier') then
        update users set premium_level = premium_tier where premium_tier is not null;
        alter table users drop column premium_tier;
    end if;
end $$;

-- 네컷 보관함. 완성한 네컷을 두 사람이 같이 보고, id가 사진 파일 이름이다.
create table if not exists booth_sheets (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    width int not null,
    height int not null,
    bytes int not null,
    created_at timestamptz not null default now()
);
create index if not exists booth_sheets_couple on booth_sheets (couple_id, created_at desc);
-- 다시 꾸미기에 쓰는 만든 방법(배열, 사진, 자리, 필터, 프레임, 멘트). 기기에서 가져온 사진이 들어간 네컷은 서버에 사진이 없어서 비어 있다.
alter table booth_sheets add column if not exists recipe jsonb;

-- 같이 찍기. 한 사람이 배열을 정해 청하면 두 사람이 칸을 번갈아 나눠 채우고(짝수 번째 칸이 청한 사람), 다 차면 누구든 꾸며서 보관함에 넣는다.
create table if not exists booth_jams (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    layout text not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index if not exists booth_jams_couple on booth_jams (couple_id, created_at desc);
-- 꾸미다가 임시 저장한 것. 두 사람이 같이 보고 누구든 이어서 꾸민다. draft_at은 상대가 그사이 저장한 것을 모르고 덮어쓰지 않게 견주는 데 쓴다.
alter table booth_jams add column if not exists draft jsonb;
alter table booth_jams add column if not exists draft_by uuid references users(id) on delete set null;
alter table booth_jams add column if not exists draft_at timestamptz;

-- 같이 찍기 칸에 넣은 사진. id가 사진 파일 이름이다. slot이 빈 것은 꾸미면서 기기에서 더 담은 사진이다. 다 꾸며 보관함에 넣으면 jam_id가 비고, 네컷의 만든 방법이 가리키는 동안은 다시 꾸미기에 쓰려고 남긴다.
create table if not exists booth_photos (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    jam_id uuid references booth_jams(id) on delete set null,
    slot int,
    width int not null,
    height int not null,
    bytes int not null,
    created_at timestamptz not null default now()
);
create unique index if not exists booth_photos_slot on booth_photos (jam_id, slot) where jam_id is not null;

-- 저장해 둔 네컷 세팅(배열, 필터, 프레임, 멘트). 사진은 담지 않고, 두 사람이 같이 보고 쓴다.
create table if not exists booth_presets (
    id uuid primary key default gen_random_uuid(),
    couple_id uuid not null references couples(id) on delete cascade,
    author_id uuid not null references users(id) on delete cascade,
    style jsonb not null,
    created_at timestamptz not null default now()
);
create index if not exists booth_presets_couple on booth_presets (couple_id, created_at desc);

-- 네컷을 보관함에 새로 넣으며 쓴 실타래. 네컷은 두 사람 누구나 지우고 연결을 끊으면 같이 지워져서, 지워도 돌려주지 않게 쓴 사람에게만 붙여 따로 둔다.
create table if not exists booth_purchases (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    price int not null check (price > 0),
    created_at timestamptz not null default now()
);
create index if not exists booth_purchases_user on booth_purchases (user_id);

-- 소곤소곤 채팅. chat_rev는 커플의 채팅이 바뀔 때마다 1씩 커지는 번호다. 올리면서 커플 행을 잠가서, 번호가 작은 변경이 늦게 커밋돼 빠지는 일이 없다.
alter table couples add column if not exists chat_rev bigint not null default 0;
create table if not exists chat_messages (
    -- 화면이 만든 id. 답을 못 받아 다시 보내도 한 번만 남는다.
    id uuid primary key,
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    -- 보낸 차례. 보낼 때의 chat_rev라서 커플 안에서 겹치지 않는다.
    seq bigint not null,
    -- 마지막으로 보내거나 수정하거나 지운 때의 chat_rev. 화면은 마지막으로 받은 번호보다 큰 것만 받는다.
    rev bigint not null,
    kind text not null,
    body text not null default '',
    question_id uuid references questions(id) on delete set null,
    game_id text,
    -- 화면 전체에 띄우는 효과
    effect text check (effect in ('fireworks', 'moon', 'sun', 'hearts')),
    created_at timestamptz not null default now(),
    edited_at timestamptz,
    -- 지운 때. 행은 남기고 글만 지워서 그 자리가 지운 메시지로 보인다.
    deleted_at timestamptz,
    unique (couple_id, seq)
);
-- question_id는 question이면 카드에 보일 질문이고, 글과 사진, 녹음이면 그 메시지에 붙인 질문이다.
-- text는 글, question은 정하자 질문 카드, game은 밸런스게임 카드, gift는 선물했다는 카드다. gift의 body는 선물에 붙인 한마디다.
-- notice는 공지사항이다. 수정할 때마다 한 줄씩 쌓이고 마지막 것이 지금 공지다. 공지를 내리면 body가 빈 줄을 남긴다.
alter table chat_messages drop constraint if exists chat_messages_kind_check;
alter table chat_messages add constraint chat_messages_kind_check check (kind in ('text', 'question', 'game', 'gift', 'notice', 'photo', 'voice'));
-- 이미 있는 질문을 다시 공유한 카드. 질문을 만들 때 저절로 올라온 카드와 달리 새 메시지로 세고 지울 수 있다.
alter table chat_messages add column if not exists is_shared boolean not null default false;
-- 선물 종류(gifts.kind)나 연인 키우기 상품 id(hat:catears)
alter table chat_messages add column if not exists gift_items text[];
-- 사진과 녹음 파일은 끄적끄적과 같은 폴더에 둔다.
alter table chat_messages add column if not exists photo_id uuid unique;
alter table chat_messages add column if not exists photo_width int;
alter table chat_messages add column if not exists photo_height int;
alter table chat_messages add column if not exists voice_id uuid unique;
alter table chat_messages add column if not exists voice_ms int;
alter table chat_messages add column if not exists voice_ext text check (voice_ext in ('m4a', 'webm'));
alter table chat_messages add column if not exists voice_wave bytea check (octet_length(voice_wave) between 1 and 64);
-- 답장이면 어느 메시지에 한 답장인지
alter table chat_messages add column if not exists reply_to_id uuid references chat_messages(id) on delete set null;
-- 상대가 하트를 눌렀는지. 내 메시지에는 누르지 못해서 누가 눌렀는지는 적지 않는다.
alter table chat_messages add column if not exists liked boolean not null default false;
create index if not exists idx_chat_messages_reply on chat_messages (reply_to_id) where reply_to_id is not null;
create index if not exists idx_chat_messages_notice on chat_messages (couple_id, seq) where kind = 'notice';
create index if not exists idx_chat_messages_rev on chat_messages (couple_id, rev);
create index if not exists idx_chat_messages_question on chat_messages (question_id) where question_id is not null;
-- 어디까지 읽었는지. 커플이 바뀌면 번호를 처음부터 세어서 커플마다 둔다.
create table if not exists chat_reads (
    couple_id uuid not null references couples(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    read_seq bigint not null,
    primary key (couple_id, user_id)
);

-- 달력 꾸미기. 기간에 붙인 마스킹 테이프(tape)와 칸 전체에 깐 배경(fill)이다. style은 무늬 이름이고 화면이 그린다.
create table if not exists calendar_decos (
    -- 화면이 만들어 보낸다. 저장이 끝나기 전에 되돌려도 같은 것을 지울 수 있다.
    id uuid primary key,
    couple_id uuid not null references couples(id) on delete cascade,
    -- 누구 것인지. 개인 것은 주인에게만 보이고, null이면 두 사람의 공용이다.
    owner_id uuid references users(id) on delete cascade,
    -- 붙인 사람. 공용이어도 남긴다.
    created_by uuid references users(id) on delete set null,
    kind text not null check (kind in ('tape', 'fill')),
    style text not null,
    starts_on date not null,
    ends_on date not null,
    created_at timestamptz not null default now(),
    check (ends_on >= starts_on)
);
create index if not exists idx_calendar_decos_couple on calendar_decos (couple_id, starts_on);
-- 고른 색. 색이 있으면 style은 무늬 모양이고, 비어 있으면 색까지 정해진 기본 무늬다. 배경은 불투명도도 같이 있고 테이프는 색만 있다.
-- 저장한 배경에서 골라도 값을 복사해 둬서, 저장한 배경을 고치거나 지워도 이미 깐 것은 그대로다.
alter table calendar_decos add column if not exists color text check (color ~ '^#[0-9a-f]{6}$');
-- 불투명도(%)
alter table calendar_decos add column if not exists opacity smallint check (opacity between 5 and 100);
-- 색과 투명도를 골라 저장해 둔 배경. 지금은 모두 owner_id가 null이고 두 사람의 공용이다.
create table if not exists calendar_deco_presets (
    id uuid primary key,
    couple_id uuid not null references couples(id) on delete cascade,
    owner_id uuid references users(id) on delete cascade,
    created_by uuid references users(id) on delete set null,
    style text not null,
    color text not null check (color ~ '^#[0-9a-f]{6}$'),
    opacity smallint not null check (opacity between 5 and 100),
    created_at timestamptz not null default now()
);
create index if not exists idx_calendar_deco_presets_couple on calendar_deco_presets (couple_id, created_at);
