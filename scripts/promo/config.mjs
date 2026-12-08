// 홍보 이미지의 문구, 찍을 화면, 더할 데이터. 문구를 바꾸거나 장을 늘릴 때는 이 파일만 고친다.

/**
 * 포스터를 뽑을 기기. 앱을 시뮬레이터에서 실제로 띄워 찍고, DeviceHub와 같은 기기 틀을 씌워 App Store 크기로 저장한다.
 * output은 App Store Connect가 받는 크기이고, scale은 그 크기를 정수로 나누는 포스터 렌더링 배율이다.
 * pointScale은 시뮬레이터 화면의 px/pt 배율이고, 틀 두께(pt)를 화면 크기에 맞출 때 쓴다.
 * layout은 포스터를 폭 430 기준으로 잡았을 때의 글자 크기와 위치다. side면 글을 왼쪽에, 기기를 오른쪽에 둔다.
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
    layout: { copyTop: 52, titleSize: 46, subSize: 21, threadTop: 214, deviceTop: 270, screenWidth: 290 },
    frame: { chrome: "phone11", inset: 17, island: { top: 0.035, width: 0.234, height: 0.0905 } },
  },
  {
    id: "ipad",
    simName: "iPad Pro 13-inch (M5)",
    simType: "com.apple.CoreSimulator.SimDeviceType.iPad-Pro-13-inch-M5-12GB",
    output: { width: 2064, height: 2752 },
    scale: 4,
    pointScale: 2,
    layout: { copyTop: 30, titleSize: 32, subSize: 15, threadTop: 148, deviceTop: 186, screenWidth: 300 },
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
    layout: { copyTop: 36, titleSize: 36, subSize: 17, threadTop: 162, deviceTop: 206, screenWidth: 290 },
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
    layout: { side: true, copyLeft: 8, copyWidth: 160, copyTop: 104, titleSize: 17, subSize: 8.5, threadTop: 172, deviceLeft: 168, deviceTop: 63, screenWidth: 240 },
    frame: { chrome: "phone15", composite: { left: 23, top: 14, right: 23, bottom: 14, slice: 110, unfold: true } },
  },
];

/**
 * 포스터 한 장. title의 <em>은 실 색으로 강조하고 <br>로 줄을 나눈다.
 * shot.viewer는 화면을 보는 사람이다: female(서연), male(도윤), guest(비로그인).
 * shot.path가 함수면 준비 단계 결과(ctx)를 받아 주소를 만든다. shot.clickText는 화면이 뜬 뒤 누를 버튼의 글자고, shot.scrollY는 화면이 뜬 뒤 내려 둘 px이다.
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
];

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
 * 서버 개발 시드(server/seed.go) 위에 더하는 데이터. 시드는 오늘을 기준으로 날짜를 잡아서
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
