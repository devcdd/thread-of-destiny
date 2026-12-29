// 홍보 이미지의 문구, 찍을 화면, 더할 데이터. 문구를 바꾸거나 장을 늘릴 때는 이 파일만 고친다.

/**
 * 포스터를 뽑을 기기. 앱을 시뮬레이터에서 실제로 띄워 찍고, DeviceHub와 같은 기기 틀을 씌워 App Store 크기로 저장한다.
 * output은 App Store Connect가 받는 크기이고, scale은 그 크기를 정수로 나누는 포스터 렌더링 배율이다.
 * pointScale은 시뮬레이터 화면의 px/pt 배율이고, 틀 두께(pt)를 화면 크기에 맞출 때 쓴다.
 * layout은 포스터를 폭 430 기준으로 잡았을 때의 글자 크기와 위치다. side면 글을 왼쪽에, 기기를 오른쪽에 둔다.
 *   layout.widgets는 위젯 포스터에서 기기 대신 놓는 위젯 묶음이다. board는 WIDGET_BOARDS의 이름이고 width에 맞춰 줄인다. left를 안 주면 가운데에 둔다.
 * frame.chrome은 /Library/Developer/DeviceKit/Chrome 아래 틀 이름이다(기기 프로필의 chromeIdentifier).
 *   inset: 8조각 틀에서 바깥 테두리부터 화면까지의 두께(pt). phone11은 PhoneComposite와 화면 크기 차이로 쟀다.
 *   composite: 조각 없이 한 장짜리 틀(PhoneComposite)을 쓰는 Duo. 화면까지의 두께(pt)와 늘이지 않을 모서리 크기(slice)다.
 *     두께는 틀 PNG에서 쟀다. 경첩 쪽 17pt, 반대쪽은 투명 여백 9pt와 테두리 6pt, 그 안에 검은 베젤 8pt가 있다.
 * display는 화면이 둘 이상인 기기에서 찍을 화면 번호다(xcrun simctl io <기기> enumerate).
 */
export const DEVICES = [
  {
    // 아일랜드는 스크린숏에 찍히지 않아서, DeviceHub가 그린 18 Pro 아일랜드를 화면 폭 기준 비율로 옮겨 그린다.
    id: "iphone",
    simName: "iPhone 18 Pro",
    simType: "com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro",
    output: { width: 1206, height: 2622 },
    scale: 3,
    pointScale: 3,
    layout: { copyTop: 52, titleSize: 46, subSize: 21, threadTop: 214, deviceTop: 270, screenWidth: 290, widgets: { board: "tall", width: 306, top: 272 } },
    frame: { chrome: "phone11", inset: 17, island: { top: 0.035, width: 0.234, height: 0.0905 } },
  },
  {
    // 인스타그램 4:5 피드용. 기기를 아래로 잘리게 두어 화면 윗부분과 문구를 크게 보인다.
    // 프로필 격자는 4:5를 3:4로 양옆을 잘라 보여서 문구와 기기를 가운데 폭 안에 둔다.
    id: "insta",
    simName: "iPhone 18 Pro",
    simType: "com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro",
    output: { width: 1080, height: 1350 },
    scale: 2,
    pointScale: 3,
    layout: { copyTop: 38, titleSize: 38, subSize: 17, threadTop: 168, deviceTop: 212, screenWidth: 250, widgets: { board: "wide", width: 372, top: 222 } },
    frame: { chrome: "phone11", inset: 17, island: { top: 0.035, width: 0.234, height: 0.0905 } },
  },
  {
    id: "ipad",
    simName: "iPad Pro 13-inch (M5)",
    simType: "com.apple.CoreSimulator.SimDeviceType.iPad-Pro-13-inch-M5-12GB",
    output: { width: 2064, height: 2752 },
    scale: 4,
    pointScale: 2,
    layout: { copyTop: 30, titleSize: 32, subSize: 15, threadTop: 148, deviceTop: 186, screenWidth: 300, widgets: { board: "wide", width: 396, top: 222 } },
    frame: { chrome: "tablet5", inset: 45 },
  },
  {
    // 접힌 바깥 화면. 펼친 상태면 이 화면이 꺼진다.
    id: "duo-outer",
    simName: "iPhone Duo",
    simType: "com.apple.CoreSimulator.SimDeviceType.iPhone-Duo",
    display: 1,
    output: { width: 1398, height: 2034 },
    scale: 3,
    pointScale: 3,
    layout: { copyTop: 36, titleSize: 36, subSize: 17, threadTop: 162, deviceTop: 206, screenWidth: 290, widgets: { board: "wide", width: 396, top: 262 } },
    frame: { chrome: "phone15", composite: { left: 25, top: 14, right: 23, bottom: 14, slice: 110 } },
  },
  {
    // 펼친 안쪽 화면은 가로로 찍혀서 가로 크기로 낸다. simctl로는 펼칠 수 없어서 DeviceHub에서 펼쳐 둔 상태일 때만 찍는다.
    id: "duo-inner",
    simName: "iPhone Duo",
    simType: "com.apple.CoreSimulator.SimDeviceType.iPhone-Duo",
    display: 3,
    output: { width: 2853, height: 2007 },
    scale: 3,
    pointScale: 3,
    layout: { side: true, copyLeft: 8, copyWidth: 160, copyTop: 104, titleSize: 17, subSize: 8.5, threadTop: 172, deviceLeft: 168, deviceTop: 63, screenWidth: 240, widgets: { board: "wide", width: 250, left: 170, top: 58 } },
    frame: { chrome: "phone15", composite: { left: 23, top: 14, right: 23, bottom: 14, slice: 110, unfold: true } },
  },
];

/**
 * 포스터 한 장. title의 <em>은 실 색으로 강조하고 <br>로 줄을 나눈다.
 * shot.viewer는 화면을 보는 사람이다: female(서연), male(도윤), guest(비로그인).
 * shot.path가 함수면 준비 단계 결과(ctx)를 받아 주소를 만든다. shot.clickText는 화면이 뜬 뒤 누를 버튼의 글자고, shot.scrollY는 화면이 뜬 뒤 내려 둘 px이다.
 * shot 대신 widgets를 주면 앱 화면을 찍지 않고, widgets.viewer의 홈 화면 위젯을 그려 기기 자리에 늘어놓는다.
 */
export const POSTERS = [
  {
    file: "01-diary",
    title: "같이 있지 않아도<br>우리는 <em>이어져</em> 있어요",
    sub: "하루 한 장, 서로의 일상을 나란히 남겨요",
    shot: { viewer: "female", path: "/?side=mine" },
  },
  {
    file: "02-heart",
    title: "보고 싶은 날엔<br><em>하트</em>를 꾹 눌러요",
    sub: "하트와 콕 찌르기로 마음을 바로 전해요",
    shot: { viewer: "female", path: "/?side=partner" },
  },
  {
    file: "03-calendar",
    title: "둘의 하루를<br><em>한 캘린더</em>에",
    sub: "함께하는 일정과 다가오는 날을 같이 챙겨요",
    shot: { viewer: "female", path: ctx => `/calendar?day=${ctx.addDays(12)}`, clickText: "하루 종일" },
  },
  {
    file: "04-decide",
    title: "고민될 땐<br><em>정하자</em>",
    sub: "선택지를 고르고 대화하면서 같이 정해요",
    shot: { viewer: "female", path: ctx => `/decide/${ctx.questionId("12월 여행 어디로 갈까?")}` },
  },
  {
    file: "05-stats",
    title: "하루하루 쌓여 가는<br>우리 둘의 <em>흔적</em>",
    sub: "함께한 날과 주고받은 마음을 한눈에",
    shot: { viewer: "female", path: "/settings/stats" },
  },
  {
    file: "06-invite",
    title: "링크 하나면<br>둘이 바로 <em>연결</em>돼요",
    sub: "카카오톡으로 초대를 보내고 로그인하면 끝",
    shot: { viewer: "guest", path: ctx => `/invite?code=${ctx.inviteCode}` },
  },
  {
    file: "07-widgets",
    title: "앱을 열지 않아도<br><em>홈 화면</em>에서 바로",
    sub: "위젯으로 콕 찌르고 일정과 지도를 한눈에 봐요",
    widgets: { viewer: "female" },
  },
];

/**
 * 위젯 포스터에서 위젯을 놓는 자리. [이름, x, y]이고 단위는 위젯을 그린 pt다(작은 위젯 170, 가로 364x170, 큰 위젯 364x364, 간격 24).
 * 이름은 scripts/promo/widgets/main.swift가 그리는 그림의 이름이다.
 */
export const WIDGET_BOARDS = {
  // 세로로 긴 아이폰
  tall: [
    ["map-medium", 0, 0],
    ["poke", 0, 194], ["schedule", 194, 194],
    ["pet-medium", 0, 388],
    ["write", 0, 582], ["food", 194, 582],
  ],
  // 콕 찌르기 가이드에 크게 놓는 위젯 하나
  poke: [["poke", 0, 0]],
  // 가로가 넉넉한 아이패드와 Duo
  wide: [
    ["map-large", 0, 0], ["poke", 388, 0], ["schedule", 582, 0], ["write", 388, 194], ["pet", 582, 194],
    ["pet-medium", 0, 388], ["food-medium", 388, 388],
  ],
};

/**
 * 위젯을 그리기 직전에 더했다가 그린 뒤 되돌리는 데이터. 위치를 등록해 두면 끄적끄적 화면에도 거리가 나와서 다른 장을 찍는 동안에는 두지 않는다.
 * 초대 화면에 쓰는 혼자인 계정도 닉네임이 서연이라 커플인 계정만 고른다.
 * 도윤이 부산에서 서울로 기차를 보낸 지 50분이 됐고, 둘은 방금 서로의 캐릭터를 돌봤다.
 */
export const WIDGET_SEED_SQL = `
update users set location_label = '서울 마포구', location_lat = 37.5563, location_lng = 126.9236 where nickname = '서연' and couple_id is not null;
update users set location_label = '부산 해운대구', location_lat = 35.1631, location_lng = 129.1636 where nickname = '도윤' and couple_id is not null;
insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at)
select couple_id, id, 'train', 35.1631, 129.1636, 37.5563, 126.9236, 331, now() - interval '50 minutes', now() + interval '42 minutes'
from users where nickname = '도윤' and couple_id is not null;

-- 시드의 돌봄 기록만으로는 게이지가 바닥나 있어서, 방금 서로 돌본 것으로 둔다. 되돌릴 때 지우려고 더한 줄의 id를 적어 둔다.
create table promo_widget_cares as
with u as (select (select id from users where nickname = '서연' and couple_id is not null) f, (select id from users where nickname = '도윤' and couple_id is not null) m),
added as (
  insert into pet_cares (from_user_id, to_user_id, action, created_at)
  select u.f, u.m, care.action, now() - care.ago from u, (values
    ('feed', interval '50 minutes'), ('sleep', interval '3 hours'), ('walk', interval '40 minutes'), ('hug', interval '10 minutes')) care(action, ago)
  union all
  select u.m, u.f, care.action, now() - care.ago from u, (values
    ('feed', interval '2 hours'), ('walk', interval '30 minutes'), ('hug', interval '5 minutes')) care(action, ago)
  returning id
)
select id from added;
`;
export const WIDGET_UNSEED_SQL = `
delete from pet_cares where id in (select id from promo_widget_cares);
drop table promo_widget_cares;
delete from map_trips where user_id in (select id from users where nickname in ('서연', '도윤') and couple_id is not null);
update users set location_label = null, location_lat = null, location_lng = null where nickname in ('서연', '도윤') and couple_id is not null;
`;

/** 초대 화면에 나올 보낸 사람과 사귄 날. 상대가 없는 개발용 계정 solo1로 만든다 */
/**
 * App Store 상세 페이지 헤더와 검색 결과에 같이 쓰는 16:9 대표 이미지(5244x2950).
 * 포스터를 찍을 때 남긴 화면을 다시 써서, 그 기기와 장(shot)이 이번 실행에 포함돼야 만든다.
 * devices의 left, top, screenWidth는 960x540 기준이고 뒤에 오는 기기가 앞에 겹친다.
 */
export const HEADER = {
  file: "header",
  output: { width: 5244, height: 2950 },
  scale: 2,
  name: "운명의 실",
  title: "같이 있지 않아도<br>우리는 <em>이어져</em> 있어요",
  sub: "끄적끄적부터 캘린더, 함께 정할 일까지 둘이 같이",
  devices: [
    { device: "ipad", shot: "01-diary", left: 560, top: 92, screenWidth: 250 },
    { device: "iphone", shot: "02-heart", left: 500, top: 168, screenWidth: 130 },
  ],
};

export const INVITE = { nickname: "서연", startedOn: "2026-10-01" };

/**
 * 서버 개발 시드(server/internal/seed/seed.go) 위에 더하는 데이터. 시드는 오늘을 기준으로 날짜를 잡아서
 * 여기서도 한국 날짜와 now()로 상대 시간을 맞춘다. 댓글 시간이 "14분 전", "방금"으로 나온다.
 */
export const EXTRA_SEED_SQL = `
with u as (select (select id from users where nickname = '서연') f, (select id from users where nickname = '도윤') m),
mine as (select e.id from entries e, u where e.user_id = u.f and e.day = (now() at time zone 'Asia/Seoul')::date)
insert into comments (entry_id, user_id, body, created_at)
select mine.id, u.m, '여기는 아직 안 와 ㅠㅠ 사진 꼭 보내 줘!', now() - interval '14 minutes' from mine, u
union all select mine.id, u.f, '내일 아침에 쌓여 있으면 찍어서 보낼게 ☃️', now() - interval '2 minutes' from mine, u
union all select mine.id, u.m, '장갑 꼭 끼고 다녀. 감기 걸리면 안 돼', now() - interval '1 minute' from mine, u;

insert into entries (user_id, day, body, created_at, updated_at)
select id, (now() at time zone 'Asia/Seoul')::date, '점심에 회사 앞에서 붕어빵 사 먹었어. 팥이랑 슈크림 반반!' || chr(10) || '다음에 만나면 같이 먹으러 가자. 내가 맛집 찾아 둘게',
  now() - interval '3 hours', now() - interval '3 hours'
from users where nickname = '도윤';

insert into entry_likes (entry_id, user_id, count)
select e.id, (select id from users where nickname = '서연'), 23
from entries e join users u on u.id = e.user_id where u.nickname = '도윤' and e.day = (now() at time zone 'Asia/Seoul')::date;

insert into entry_likes (entry_id, user_id, count)
select e.id, (select id from users where nickname = '도윤'), 12
from entries e join users u on u.id = e.user_id where u.nickname = '서연' and e.day = (now() at time zone 'Asia/Seoul')::date;

insert into comments (entry_id, user_id, body, created_at)
select e.id, (select id from users where nickname = '서연'), '슈크림 파는 집 찾아 놔! 꼭 가자', now() - interval '2 hours'
from entries e join users u on u.id = e.user_id where u.nickname = '도윤' and e.day = (now() at time zone 'Asia/Seoul')::date;

-- 시드에는 열어 보지 않은 선물이 있어서 앱을 열자마자 선물 팝업이 화면을 가린다. 모두 열어 본 것으로 둔다.
update gifts set seen_at = created_at where seen_at is null;
update point_grants set seen_at = created_at where seen_at is null;
update pet_item_gifts set seen_at = created_at where seen_at is null;

-- 연인 키우기 성별을 고르기 전이면 끄적끄적 탭에 캐릭터 얼굴 대신 물음표가 나온다.
update users set pet_gender = 'female' where nickname = '서연';
update users set pet_gender = 'male' where nickname = '도윤';
`;

/** 커플인 서연(f)과 도윤(m)의 id와 couple_id(c). 아래 SQL이 with 절로 같이 쓴다 */
const COUPLE = `select f.couple_id c, f.id f, m.id m from users f join users m on m.couple_id = f.couple_id and m.id <> f.id
  where f.nickname = '서연' and m.nickname = '도윤'`;

/** 지도 장마다 처음부터 다시 잡는다. 위젯 그림을 그리고 나면 위치가 지워지고, 앞 장의 수단이 남아 있으면 다음 장이 섞인다 */
const MAP_RESET_SQL = `
update users set location_label = '서울 마포구', location_lat = 37.5563, location_lng = 126.9236 where nickname = '서연' and couple_id is not null;
update users set location_label = '부산 해운대구', location_lat = 35.1631, location_lng = 129.1636 where nickname = '도윤' and couple_id is not null;
delete from map_trips where user_id in (select id from users where nickname in ('서연', '도윤') and couple_id is not null);
`;

// 알약과 이름표에 "가는 중" 대신 지역 이름이 나오게 지나는 곳을 적어 둔다. 실제 경로를 따진 값은 아니다.
const REGIONS_TO_BUSAN = `'[{"from":0,"name":"서울 마포구"},{"from":0.2,"name":"경기 용인시"},{"from":0.45,"name":"충북 영동군"},{"from":0.7,"name":"경북 경주시"}]'::jsonb`;
const REGIONS_TO_SEOUL = `'[{"from":0,"name":"부산 해운대구"},{"from":0.3,"name":"경북 경주시"},{"from":0.55,"name":"충북 영동군"},{"from":0.8,"name":"경기 용인시"}]'::jsonb`;

/** 완주 팝업을 띄울 때 앱이 보내는 마커 탭 이벤트에 넣을 id */
const ARRIVED_TRIP_ID = "00000000-0000-4000-8000-00000000a001";

/**
 * 가이드 포스터를 한 번에 뽑을 때 시드 위에 더하는 데이터.
 * 연인 키우기: 한 달 전 돌봄 경험치로 레벨을 올리고(하루 지난 줄은 게이지에는 안 들어간다), 방금 돌본 기록으로 게이지를 채운다.
 * 버킷리스트: 시드의 6개에 이룬 것과 못 이룬 것을 더한다.
 */
export const GUIDE_SEED_SQL = `
with u as (${COUPLE})
insert into pet_cares (from_user_id, to_user_id, action, created_at, xp)
select u.f, u.m, 'hug', now() - interval '30 days', 17200 from u
union all select u.m, u.f, 'hug', now() - interval '30 days', 23500 from u;

with u as (${COUPLE})
insert into pet_cares (from_user_id, to_user_id, action, created_at)
select u.f, u.m, care.action, now() - care.ago from u, (values
  ('feed', interval '40 minutes'), ('sleep', interval '3 hours'), ('walk', interval '50 minutes'), ('hug', interval '10 minutes')) care(action, ago)
union all
select u.m, u.f, care.action, now() - care.ago from u, (values
  ('feed', interval '2 hours'), ('walk', interval '30 minutes'), ('hug', interval '5 minutes'), ('love', interval '20 minutes')) care(action, ago);

update users set pet_name = '윤이' where nickname = '도윤' and couple_id is not null;
update users set pet_name = '연이', pet_mood = 'flutter', pet_mood_at = now() where nickname = '서연' and couple_id is not null;

with u as (${COUPLE})
insert into bucket_items (couple_id, author_id, title, categories, created_at, done_at, done_by)
select u.c, case b.a when 'f' then u.f else u.m end, b.t, b.cat::text[], now() - b.ago,
  case when b.d is null then null else now() - b.ago + interval '3 days' end,
  case b.d when 'f' then u.f when 'm' then u.m end
from u, (values
  ('m', '첫눈 오는 날 남산타워 가기', '{go}', interval '2 days', null),
  ('f', '커플 사진관에서 사진 찍기', '{do,go}', interval '4 days', null),
  ('m', '둘이 함께 마라톤 10km 완주', '{do}', interval '6 days', null),
  ('f', '강릉 바다 보며 커피 마시기', '{go,eat}', interval '25 days', 'm'),
  ('m', '놀이공원 교복 데이트', '{go,do}', interval '30 days', 'f'),
  ('f', '같이 쿠키 굽기', '{eat,do}', interval '40 days', 'f')) b(a, t, cat, ago, d);

with u as (${COUPLE})
insert into poke_totals (user_id, couple_id, total)
select u.f, u.c, 1284 from u union all select u.m, u.c, 967 from u
on conflict (user_id, couple_id) do update set total = excluded.total;
`;

/**
 * 인스타그램에 기능별로 올리는 가이드 포스터. pnpm promo -- --guide로 뽑고 dist/promo/guide/<시리즈>/에 저장한다.
 * 시리즈마다 첫 장(cover)은 표지이고, 나머지는 순서대로 기능을 하나씩 보여 준다.
 * 장마다 shot.sql은 찍기 직전에 넣는다. 만남(5분)과 부스터처럼 금방 지나가는 상태를 시드 때 넣으면 찍을 때쯤 끝나 있다.
 * shot.relaunch는 찍기 전에 앱을 껐다 켠다(네이티브 지도 장). shot.wait는 화면이 뜬 뒤 찍기까지 기다릴 ms다.
 * shot.hold는 그 글자나 aria-label이 든 버튼을 꾹 누른 채로 찍고, shot.shake는 포스터에서 기기를 흔들리는 모양으로 그린다.
 * shot.focus가 "bottom"이면 기기를 올려 화면 아래쪽을, "middle"이면 가운데를 보인다. shot.fill과 shot.emit은 webserver.mjs의 장면 설명을 따른다.
 * widgets를 주면 앱 화면 대신 위젯 그림을 놓고, board와 width, top으로 위젯 자리를 정한다.
 */
export const GUIDE = {
  // 기기는 insta와 같고, 이름표가 들어가는 만큼 글과 기기를 내린다.
  layout: { copyTop: 30, kickerSize: 14, titleSize: 34, subSize: 16, threadTop: 192, deviceTop: 232, screenWidth: 250, widgets: { board: "tall", width: 306, top: 232 } },
  series: [
    {
      id: "map",
      title: "지도",
      pages: [
        {
          name: "cover",
          cover: true,
          title: "운명의 실 위에서<br><em>만나러</em> 가요",
          sub: "지도에서 수단을 골라 상대방을 찾아가요",
          shot: {
            viewer: "female", path: "/settings/map", relaunch: true, wait: 9000,
            sql: `${MAP_RESET_SQL}
with u as (${COUPLE})
insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, regions)
select u.c, u.m, 'train', 35.1631, 129.1636, 37.5563, 126.9236, 333, now() - interval '50 minutes', now() + interval '150 minutes', ${REGIONS_TO_SEOUL} from u
union all
select u.c, u.f, 'rabbit', 37.5563, 126.9236, 35.1631, 129.1636, 333, now() - interval '70 minutes', now() + interval '287 minutes', ${REGIONS_TO_BUSAN} from u;`,
          },
        },
        {
          name: "location",
          title: "먼저 <em>내 위치</em>를<br>등록해요",
          sub: "둘 사이 운명의 실 길이를 재 줘요",
          shot: { viewer: "female", path: "/settings/location", sql: MAP_RESET_SQL, fill: { placeholder: "다른 곳으로 바꾸기", value: "서울숲" }, clickText: "찾기", focus: "middle", wait: 7000 },
        },
        {
          name: "traveler",
          title: "거북이부터 빛까지<br><em>수단</em>을 골라요",
          sub: "느릴수록 오래 걸리지만 실타래를 더 받아요",
          shot: { viewer: "female", path: "/settings/map", sql: MAP_RESET_SQL, clickText: "상대방 찾아가기", focus: "bottom", relaunch: true, wait: 10000 },
        },
        {
          name: "trip",
          title: "실을 따라<br><em>찾아가는 중</em>",
          sub: "알약을 누르면 내 수단을 따라가며 봐요",
          shot: {
            viewer: "female", path: "/settings/map", clickText: "내 기차", relaunch: true, wait: 11000, focus: "middle",
            sql: `${MAP_RESET_SQL}
with u as (${COUPLE})
insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, regions)
select u.c, u.f, 'train', 37.5563, 126.9236, 35.1631, 129.1636, 333, now() - interval '80 minutes', now() + interval '119.8 minutes', ${REGIONS_TO_BUSAN} from u;`,
          },
        },
        {
          name: "meet",
          title: "가다가 만나면<br>5분 동안 <em>꽁냥꽁냥</em>",
          sub: "둘 다 찾아가는 중이면 실 위에서 만나요",
          shot: {
            viewer: "female", path: "/settings/map", clickText: "만난 곳 보기", relaunch: true, wait: 11000, focus: "middle",
            // 같은 시각에 출발한 기차 둘이 가운데에서 1분 전에 만났다. sent_at을 채워 두면 서버가 알림과 보상을 건너뛴다.
            sql: `${MAP_RESET_SQL}
with p as (select u.*, date_trunc('second', now()) - interval '1 minute' met from (${COUPLE}) u),
a as (insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, pauses, regions)
  select c, m, 'train', 35.1631, 129.1636, 37.5563, 126.9236, 333, met - interval '99.9 minutes', met + interval '99.9 minutes 5 seconds', array[met], ${REGIONS_TO_SEOUL} from p returning id),
b as (insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, pauses, regions)
  select c, f, 'train', 37.5563, 126.9236, 35.1631, 129.1636, 333, met - interval '99.9 minutes', met + interval '99.9 minutes 5 seconds', array[met], ${REGIONS_TO_BUSAN} from p returning id)
insert into map_meetings (couple_id, trip_a, trip_b, met_at, at_lat, at_lng, sent_at)
select p.c, a.id, b.id, p.met, 36.3597, 128.0436, p.met from p, a, b;`,
          },
        },
        {
          name: "boost",
          title: "꽁냥이 끝나면<br><em>부스터</em>로 슝",
          sub: "머문 만큼 빠르게 따라잡아요",
          shot: {
            viewer: "female", path: "/settings/map", clickText: "내 기차", relaunch: true, wait: 11000, focus: "middle",
            // 부스터는 멈춘 시간의 1/60이라 원래 5초뿐이다. 5분씩 12번 멈춘 것으로 두어 1분 동안 켜 둔다. 넣은 뒤 5초 지나 부스터가 켜진다.
            sql: `${MAP_RESET_SQL}
with p as (select u.*, date_trunc('second', now()) - interval '59 minutes 55 seconds' met from (${COUPLE}) u),
ps as (select array(select generate_series(met, met + interval '55 minutes', interval '5 minutes')) arr from p)
insert into map_trips (couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, pauses, regions)
select c, m, 'train', 35.1631, 129.1636, 37.5563, 126.9236, 333, met - interval '99.9 minutes', met + interval '99.9 minutes 60 seconds', arr, ${REGIONS_TO_SEOUL} from p, ps
union all
select c, f, 'train', 37.5563, 126.9236, 35.1631, 129.1636, 333, met - interval '99.9 minutes', met + interval '99.9 minutes 60 seconds', arr, ${REGIONS_TO_BUSAN} from p, ps;`,
          },
        },
        {
          name: "arrive",
          title: "도착하면<br><em>실타래</em>를 받아요",
          sub: "수단마다 하루 한 번 완주 보상을 받아요",
          shot: {
            viewer: "female", path: "/settings/map", relaunch: true, wait: 11000,
            emit: { type: "map", payload: { event: "tap", id: `trip:${ARRIVED_TRIP_ID}` }, delay: 3000 },
            sql: `${MAP_RESET_SQL}
with u as (${COUPLE})
insert into map_trips (id, couple_id, user_id, traveler, from_lat, from_lng, to_lat, to_lng, distance_km, started_at, arrives_at, regions)
select '${ARRIVED_TRIP_ID}', u.c, u.f, 'train', 37.5563, 126.9236, 35.1631, 129.1636, 333, now() - interval '201 minutes', now() - interval '1 minute', ${REGIONS_TO_BUSAN} from u;`,
          },
        },
      ],
    },
    {
      id: "pet",
      title: "연인 키우기",
      pages: [
        { name: "cover", cover: true, title: "서로의 캐릭터를<br><em>키워</em> 줘요", sub: "밥 주고 재우고 산책하며 마음을 전해요", shot: { viewer: "male", path: "/gifts/pet" } },
        { name: "care", title: "상대 캐릭터를<br><em>돌봐</em> 줘요", sub: "밥, 잠, 산책, 안아 주기로 게이지를 채워요", shot: { viewer: "female", path: "/gifts/pet", focus: "bottom" } },
        { name: "level", title: "돌볼수록 오르는<br><em>애정 레벨</em>", sub: "레벨이 오를 때마다 실타래를 받아요", shot: { viewer: "female", path: "/gifts/pet", clickText: "Lv." } },
        { name: "shop", title: "옷과 가구로<br><em>꾸며</em> 줘요", sub: "상점에서 사서 꾸미거나 선물해요", shot: { viewer: "female", path: "/gifts/pet", clickText: "상점", focus: "bottom" } },
        { name: "mood", title: "오늘 내 <em>기분</em>을<br>알려요", sub: "내 캐릭터 화면에서 기분을 골라 보여 줘요", shot: { viewer: "female", path: "/gifts/pet?view=mine" } },
      ],
    },
    {
      id: "foods",
      title: "먹도감",
      pages: [
        { name: "cover", cover: true, title: "같이 먹은 음식을<br><em>도감</em>에 모아요", sub: "먹고 싶은 걸 담고, 같이 먹으면 칸을 채워요", shot: { viewer: "female", path: "/gifts/foods", scrollY: 260 } },
        { name: "dex", title: "먹고 싶은 음식을<br>둘이 <em>담아요</em>", sub: "같이 먹은 음식이 한 칸씩 채워져요", shot: { viewer: "female", path: "/gifts/foods" } },
        { name: "detail", title: "언제 무엇을 먹었는지<br><em>기록</em>해요", sub: "먹은 날과 메모를 남겨요", shot: { viewer: "female", path: "/gifts/foods", clickText: "붕어빵" } },
        { name: "pick", title: "오늘 뭐 먹지?<br><em>랜덤 뽑기</em>", sub: "카테고리로 좁혀서 메뉴를 골라요", shot: { viewer: "female", path: "/gifts/foods", clickText: "랜덤 뽑기" } },
      ],
    },
    {
      id: "bucket",
      title: "버킷리스트",
      pages: [
        { name: "cover", cover: true, title: "둘이 하고 싶은 걸<br><em>버킷리스트</em>에", sub: "담고, 이루고, 하나씩 체크해요", shot: { viewer: "male", path: "/decide/bucket" } },
        { name: "list", title: "하고 싶은 걸<br>하나씩 <em>이뤄요</em>", sub: "누가 언제 이뤘는지 남아요", shot: { viewer: "female", path: "/decide/bucket", scrollY: 400 } },
        { name: "new", title: "떠오르면 바로<br><em>담아요</em>", sub: "먹기, 가기, 하기로 나눠 두고 골라 봐요", shot: { viewer: "female", path: "/decide/bucket", clickText: "담기" } },
        { name: "eat", title: "먹고 싶은 건<br><em>먹도감</em>까지", sub: "먹기로 담으면 먹도감에도 담을 수 있어요", shot: { viewer: "female", path: "/decide/bucket", clickText: "먹기" } },
      ],
    },
    {
      id: "poke",
      title: "콕 찌르기",
      pages: [
        { name: "cover", cover: true, title: "보고 싶을 땐<br><em>콕</em> 찔러요", sub: "버튼 하나로 마음을 바로 전해요", shot: { viewer: "female", path: "/", clickText: "콕 찌르기" } },
        {
          name: "hold",
          title: "꾹 누르면<br><em>연달아</em> 콕콕콕",
          sub: "누르고 있는 동안 점점 빠르게, 한 번에 200번까지 찔러요",
          shot: { viewer: "female", path: "/", clickText: "콕 찌르기", hold: "콕 찌르기", wait: 7000 },
        },
        {
          name: "shake",
          title: "많이 찔릴수록<br>화면이 <em>부르르</em>",
          sub: "찔린 횟수만큼 더 세게, 더 오래 흔들려요",
          // 넣고 찍기까지 늦어져도 새로 온 찌르기로 보이게 뒤 시각으로 둔다. 다음 장(back)은 이보다 더 뒤 시각이어야 서버가 새 찌르기로 내준다.
          // 알림은 화면 아래에 3초쯤 떠 있고 흔들림도 200번이면 3초라서, 아래쪽을 보이고 화면이 뜨자마자 찍는다.
          shot: {
            viewer: "male", path: "/gifts", shake: true, focus: "bottom", wait: 1200,
            sql: `insert into pokes (from_user_id, count, created_at) select id, 200, now() + interval '1 hour' from users where nickname = '서연' and couple_id is not null
on conflict (from_user_id) do update set count = excluded.count, created_at = excluded.created_at;`,
          },
        },
        {
          name: "back",
          title: "찔리면 바로<br><em>되찌르기</em>",
          sub: "알림을 누르면 바로 다시 찌를 수 있어요",
          shot: {
            viewer: "male", path: "/", clickText: "찔렀어요",
            sql: `insert into pokes (from_user_id, count, created_at) select id, 37, now() + interval '2 hours' from users where nickname = '서연' and couple_id is not null
on conflict (from_user_id) do update set count = excluded.count, created_at = excluded.created_at;`,
          },
        },
        { name: "widget", title: "홈 화면 <em>위젯</em>에서도<br>바로 콕", sub: "앱을 열지 않고 위젯을 눌러 찔러요", widgets: { viewer: "female", board: "poke", width: 250, top: 250 } },
        { name: "stats", title: "찌른 횟수도<br><em>차곡차곡</em>", sub: "통계에서 둘이 찌른 횟수를 봐요", shot: { viewer: "female", path: "/settings/stats", scrollY: 720, focus: "bottom" } },
      ],
    },
  ],
};
