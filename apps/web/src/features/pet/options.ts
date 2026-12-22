/** 꾸미기 화면에 보여 줄 파츠 이름. 키는 parts.js의 표 키와 같아야 하고, options.test.ts가 빠진 것을 잡는다 */
export const HAIR_FRONT_LABELS: Record<string, string> = {
  bang: "시스루뱅",
  curtain: "커튼뱅",
  fringe: "풀뱅",
  choppy: "처피뱅",
  hime: "히메컷",
  center: "앞가르마",
  locks: "옆머리",
  comma: "쉼표머리",
  asperm: "애즈펌",
  leaf: "리프컷",
  wolf: "울프컷",
  mullet: "멀릿",
  crop: "크롭컷",
  swept: "넘긴 머리",
  part: "가르마",
  spiky: "삐죽",
  bowl: "바가지",
  tuft: "더벅",
  curly: "곱슬",
  longhair: "장발",
  buzz: "까까",
  ahoge: "바보털",
};

const BANGS = ["bang", "curtain", "fringe", "choppy", "hime", "locks"];
/** 남자 캐릭터에 보여 줄 순서. 여자 캐릭터가 주로 고르는 뱅을 뒤로 보낸다 */
export const HAIR_FRONT_LABELS_MALE: Record<string, string> = Object.fromEntries(
  Object.entries(HAIR_FRONT_LABELS).sort(([a], [b]) => Number(BANGS.includes(a)) - Number(BANGS.includes(b))),
);

export const HAIR_BACK_LABELS: Record<string, string> = {
  none: "없음",
  bob: "단발",
  tassel: "태슬컷",
  lob: "중단발",
  hush: "허쉬컷",
  layered: "레이어드",
  long: "긴 머리",
  wavy: "웨이브",
  glam: "글램펌",
  halfup: "반묶음",
  pony: "포니테일",
  lowpony: "옆묶음",
  lowbun: "로우번",
  twintail: "양갈래",
  braids: "땋은 머리",
  buns: "당고",
  topbun: "올림머리",
};

export const HAT_LABELS: Record<string, string> = {
  none: "없음",
  cap: "야구 모자",
  beanie: "비니",
  beret: "베레모",
  bucket: "벙거지",
  straw: "밀짚모자",
  party: "고깔",
  crown: "왕관",
  ribbon: "리본",
  flower: "꽃 핀",
  catears: "고양이 귀",
  bunny: "토끼 귀",
  sprout: "새싹",
  headphones: "헤드폰",
  bearhood: "곰돌이 후드",
};

/** 동글 안경은 처음부터 쓸 수 있다 */
export const GLASSES_LABELS: Record<string, string> = {
  none: "없음",
  round: "동글 안경",
  horn: "뿔테 안경",
  slim: "슬림 안경",
  oval: "오벌 안경",
  metal: "메탈 안경",
  clear: "투명 뿔테",
  browline: "하금테 안경",
  cateye: "캣아이 안경",
  square: "사각 선글라스",
  slimsun: "슬림 선글라스",
  ovalsun: "오벌 선글라스",
  aviator: "보잉 선글라스",
  tint: "틴트 선글라스",
  goggle: "고글 선글라스",
  heart: "하트 선글라스",
  petal: "꽃 선글라스",
};

export const TOP_LABELS: Record<string, string> = {
  tee: "반팔 티",
  stripe: "줄무늬 티",
  long: "긴팔",
  tank: "민소매",
  hoodie: "후드",
  sweatshirt: "맨투맨",
  shirt: "셔츠",
  flannel: "체크 셔츠",
  sweater: "스웨터",
  turtleneck: "목폴라",
  cardigan: "가디건",
  vest: "니트 조끼",
  jersey: "져지",
  varsity: "야구 점퍼",
  denim: "청자켓",
  leather: "가죽 자켓",
  padding: "패딩",
  coat: "코트",
  sailor: "세일러",
  dress: "원피스",
  raincoat: "우비",
  rugby: "럭비 티",
  nordic: "노르딕 니트",
  ziphood: "후드 집업",
  wind: "바람막이",
  fleece: "플리스",
  puffervest: "패딩 조끼",
  worker: "워크 자켓",
  tweed: "트위드 자켓",
  peplum: "페플럼 자켓",
  blazer: "테일러드 자켓",
  shearling: "무스탕",
  fur: "퍼 자켓",
  duffle: "더플코트",
  trench: "트렌치코트",
  doublecoat: "더블 코트",
  asym: "언밸런스 코트",
};

export const BOTTOM_LABELS: Record<string, string> = {
  shorts: "반바지",
  pants: "긴바지",
  jeans: "청바지",
  joggers: "츄리닝 바지",
  slacks: "슬랙스",
  cargo: "카고 바지",
  leatherpants: "가죽 바지",
  skirt: "치마",
  checkskirt: "체크 치마",
  overall: "멜빵",
  corduroy: "골덴 바지",
  checkpants: "체크 바지",
  widedenim: "와이드 데님",
  bootcut: "부츠컷",
  doubleknee: "더블니 바지",
  camo: "카모 바지",
  midiskirt: "미디 치마",
  denimskirt: "데님 롱치마",
  leatherskirt: "가죽 치마",
  none: "없음",
};

/** 한 손에 드는 물건(HELD)과 두 손으로 드는 물건(FRONT)을 한 줄에 같이 보여 준다 */
export const HELD_LABELS: Record<string, string> = {
  icecream: "아이스크림",
  lollipop: "막대사탕",
  donut: "도넛",
  fishbread: "붕어빵",
  onigiri: "주먹밥",
  cup: "버블티",
  balloon: "풍선",
  flower: "꽃 한 송이",
  wand: "요술봉",
  phone: "휴대폰",
};

export const FRONT_LABELS: Record<string, string> = {
  heart: "하트",
  gift: "선물 상자",
  book: "책",
  camera: "카메라",
};

export const EYES_LABELS: Record<string, string> = { dot: "동그란 눈", smile: "웃는 눈", wink: "윙크", big: "큰 눈", sleepy: "졸린 눈", sad: "시무룩한 눈" };
export const MOUTH_LABELS: Record<string, string> = { smile: "미소", open: "벌린 입", cat: "고양이 입", flat: "일자 입", yawn: "하품", drool: "꼬르륵 입", frown: "삐죽 입" };

/** 둘이 겹치지 않는 파츠. 원피스와 우비는 하의를 덮고, 곰돌이 후드는 앞머리를 덮는다 */
export const TOPS_WITHOUT_BOTTOM = new Set(["dress", "raincoat"]);

/** 모자를 머리에 쓰는 상의. 앞머리와 뒷머리를 덮어서 머리 모양 아이콘에서는 벗겨 보여 준다 */
export const TOPS_COVERING_HAIR = new Set(["hoodie"]);

/** 머리 색 팔레트. 키는 색 상품 id(예: haircolor:brown)에 쓰는 이름이고 server/internal/pet/wardrobe.go의 hairColors와 같다 */
export const HAIR_COLOR_HEX: Record<string, string> = {
  black: "#3a312b",
  brown: "#7a5238",
  caramel: "#c98b4f",
  blonde: "#f2c66d",
  orange: "#e58a6f",
  pink: "#f3a6b8",
  gray: "#8a8fa8",
  navy: "#4b5878",
};
export const HAIR_COLORS = Object.values(HAIR_COLOR_HEX);
export const HAIR_COLOR_LABELS: Record<string, string> = {
  black: "검정",
  brown: "갈색",
  caramel: "캐러멜",
  blonde: "금발",
  orange: "오렌지",
  pink: "분홍",
  gray: "회색",
  navy: "남색",
};
const namesByHex = (hexes: Record<string, string>, labels: Record<string, string>) =>
  Object.fromEntries(Object.entries(hexes).map(([key, hex]) => [hex, labels[key] ?? key]));

/** 머리 색 버튼이 읽어 줄 이름. 키는 색 값이다 */
export const HAIR_COLOR_NAMES = namesByHex(HAIR_COLOR_HEX, HAIR_COLOR_LABELS);

/** 옷 색 팔레트. 키는 색 상품 id(예: shoes:red)에 쓰는 이름이고 server/internal/pet/wardrobe.go의 clothColors와 같다 */
export const CLOTH_COLOR_HEX: Record<string, string> = {
  white: "#ffffff",
  ivory: "#fff6ec",
  gray: "#b9bcc6",
  red: "#e8695a",
  orange: "#f5a55a",
  yellow: "#f6cf5f",
  green: "#9ccf9a",
  mint: "#a8ddd0",
  sky: "#8fb4e3",
  blue: "#7f9ccb",
  navy: "#44567a",
  purple: "#b9a4e6",
  pink: "#f7b2c4",
  brown: "#b98a62",
  beige: "#e0c9a6",
  khaki: "#8b8f64",
  wine: "#94495a",
  black: "#4a4b55",
};
export const CLOTH_COLORS = Object.values(CLOTH_COLOR_HEX);
export const CLOTH_COLOR_LABELS: Record<string, string> = {
  white: "흰색",
  ivory: "아이보리",
  gray: "회색",
  red: "빨강",
  orange: "주황",
  yellow: "노랑",
  green: "초록",
  mint: "민트",
  sky: "하늘",
  blue: "파랑",
  navy: "남색",
  purple: "보라",
  pink: "분홍",
  brown: "갈색",
  beige: "베이지",
  khaki: "카키",
  wine: "와인",
  black: "검정",
};

/** 옷 색 버튼이 읽어 줄 이름. 키는 색 값이다 */
export const CLOTH_COLOR_NAMES = namesByHex(CLOTH_COLOR_HEX, CLOTH_COLOR_LABELS);
