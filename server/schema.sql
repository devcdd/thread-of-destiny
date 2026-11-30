-- 서버를 켤 때마다 실행하므로 모든 구문은 여러 번 실행해도 안전해야 한다.

create table if not exists couples (
    id uuid primary key default gen_random_uuid(),
    -- 지난 날짜 쓰기 이용권은 이 날이 든 달부터 한 달에 하나씩 쌓인다.
    started_on date not null,
    created_at timestamptz not null default now()
);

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

create table if not exists identities (
    provider text not null check (provider in ('apple', 'kakao')),
    provider_user_id text not null,
    user_id uuid not null references users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (provider, provider_user_id)
);
create index if not exists idx_identities_user_id on identities (user_id);

-- 원문 대신 sha256만 저장해서 DB가 새어도 토큰을 쓸 수 없게 한다.
create table if not exists refresh_tokens (
    token_hash bytea primary key,
    user_id uuid not null references users(id) on delete cascade,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_refresh_tokens_user_id on refresh_tokens (user_id);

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

create table if not exists comments (
    id uuid primary key default gen_random_uuid(),
    entry_id uuid not null references entries(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    body text not null,
    created_at timestamptz not null default now()
);
create index if not exists idx_comments_entry_id on comments (entry_id, created_at);
