// 시안 보드에 올린 캐릭터 조합. 한 줄이 캐릭터 한 명이고, 값은 [파츠 이름, 색, 보조 색] 순서다.
const H = { black: "#3a312b", brown: "#7a5238", light: "#c98b4f", blond: "#f2c66d", coral: "#e58a6f", gray: "#8a8fa8", pink: "#f3a6b8", navy: "#4b5878" };
const K = { red: "#e8695a", blue: "#8fb4e3", navy: "#44567a", yellow: "#f6cf5f", green: "#9ccf9a", pink: "#f7b2c4", purple: "#b9a4e6", cream: "#fff6ec", denim: "#7f9ccb", brown: "#b98a62", white: "#ffffff", mint: "#a8ddd0", orange: "#f5a55a", gray: "#b9bcc6", beige: "#e0c9a6", khaki: "#8b8f64", wine: "#94495a", black: "#4a4b55" };
export const BOYS = [
  { name: "줄무늬 티와 반바지", hair: ["spiky", H.black], top: ["stripe", K.white, K.red], bottom: ["shorts", K.denim], shoes: K.red, items: "줄무늬 티, 청반바지" },
  { name: "야구 모자와 후드", hair: ["bowl", H.brown], hat: ["cap", K.red], top: ["hoodie", K.gray], bottom: ["shorts", K.navy], eyes: "smile", items: "빨간 모자, 회색 후드" },
  { name: "멜빵바지", hair: ["curly", H.light], top: ["tee", K.yellow], bottom: ["overall", K.denim], mouth: "open", shoes: K.brown, items: "노란 티, 청멜빵바지" },
  { name: "셔츠와 넥타이", hair: ["part", H.black], top: ["shirt", K.blue, K.red], bottom: ["pants", K.navy], glasses: ["round", K.black], mouth: "flat", shoes: K.brown, items: "안경, 셔츠, 넥타이" },
  { name: "비니와 스웨터", hair: ["bowl", H.brown], hat: ["beanie", K.green], top: ["sweater", K.cream, K.green], bottom: ["pants", K.brown], eyes: "wink", items: "초록 비니, 스웨터" },
  { name: "곰돌이 잠옷", hair: ["bowl", H.brown], hat: ["bearhood", K.brown], top: ["long", K.brown], bottom: ["pants", K.brown], shoes: K.brown, mouth: "cat", items: "곰돌이 후드 잠옷" },
  { name: "노란 우비", hair: ["swept", H.black], hat: ["bucket", K.yellow], top: ["raincoat", K.yellow], bottom: ["none"], shoes: K.blue, items: "우비, 벙거지, 장화" },
  { name: "헤드폰과 긴팔", hair: ["tuft", H.gray], hat: ["headphones", K.navy], top: ["long", K.navy], bottom: ["shorts", K.gray], eyes: "smile", mouth: "cat", items: "헤드폰, 남색 긴팔" },
  { name: "새싹 머리", hair: ["buzz", H.black], hat: ["sprout"], top: ["tee", K.mint], bottom: ["shorts", K.cream], mouth: "open", items: "새싹, 민트 티" },
  { name: "왕관과 생일 옷", hair: ["ahoge", H.blond], hat: ["crown"], top: ["sweater", K.purple, K.yellow], bottom: ["pants", K.navy], eyes: "big", items: "왕관, 보라 스웨터" },
];
export const GIRLS = [
  { name: "단발과 원피스", hair: ["fringe", H.black], back: ["bob"], top: ["dress", K.red, K.white], bottom: ["none"], lashes: true, shoes: K.red, items: "빨간 원피스" },
  { name: "양갈래와 세일러", hair: ["fringe", H.brown], back: ["twintail", K.red], top: ["sailor", K.navy, K.red], bottom: ["skirt", K.navy], lashes: true, eyes: "smile", items: "세일러 상의, 주름치마" },
  { name: "긴 머리와 밀짚모자", hair: ["locks", H.light], back: ["long"], hat: ["straw", K.yellow, K.red], top: ["dress", K.white, K.blue], bottom: ["none"], lashes: true, shoes: K.brown, items: "밀짚모자, 흰 원피스" },
  { name: "당고 머리와 후드", hair: ["fringe", H.pink], back: ["buns"], top: ["hoodie", K.purple], bottom: ["shorts", K.cream], lashes: true, mouth: "cat", items: "보라 후드, 반바지" },
  { name: "포니테일과 멜빵", hair: ["part", H.brown], back: ["pony", K.yellow], top: ["stripe", K.white, K.blue], bottom: ["overall", K.pink], lashes: true, mouth: "open", items: "줄무늬 티, 분홍 멜빵" },
  { name: "땋은 머리와 베레모", hair: ["fringe", H.coral], back: ["braids", K.green], hat: ["beret", K.green], top: ["sweater", K.cream, K.green], bottom: ["skirt", K.brown], lashes: true, glasses: ["round", K.black], items: "베레모, 안경, 스웨터" },
  { name: "토끼 귀 머리띠", hair: ["locks", H.black], back: ["bob"], hat: ["bunny"], top: ["long", K.pink], bottom: ["skirt", K.white], lashes: true, eyes: "big", items: "토끼 귀, 분홍 긴팔" },
  { name: "웨이브와 리본", hair: ["locks", H.blond], back: ["wavy"], hat: ["ribbon", K.red], top: ["shirt", K.white, null], bottom: ["skirt", K.red], lashes: true, eyes: "wink", items: "리본, 셔츠, 빨간 치마" },
  { name: "올림머리와 우비", hair: ["fringe", H.navy], back: ["topbun"], top: ["raincoat", K.mint], bottom: ["none"], lashes: true, shoes: K.yellow, mouth: "open", items: "민트 우비, 노란 장화" },
  { name: "고양이 귀 머리띠", hair: ["locks", H.brown], back: ["long"], hat: ["catears", H.brown], top: ["tee", K.yellow], bottom: ["skirt", K.denim], lashes: true, mouth: "cat", items: "고양이 귀, 노란 티" },
];

const boy = { hair: ["spiky", H.black] };
const girl = { hair: ["fringe", H.black], back: ["bob"], lashes: true };
export const SWAPS = [
  { ...boy, name: "기본", top: ["tee", K.white], bottom: ["shorts", K.denim], items: "흰 티, 청반바지" },
  { ...boy, name: "모자만 구매", hat: ["cap", K.blue], top: ["tee", K.white], bottom: ["shorts", K.denim], items: "+ 파란 모자" },
  { ...boy, name: "상의만 구매", top: ["hoodie", K.orange], bottom: ["shorts", K.denim], items: "+ 주황 후드" },
  { ...boy, name: "하의만 구매", top: ["tee", K.white], bottom: ["overall", K.green], items: "+ 초록 멜빵바지" },
  { ...boy, name: "세트로 구매", hat: ["party", K.red, K.yellow], top: ["shirt", K.white, K.red], bottom: ["pants", K.navy], eyes: "smile", mouth: "open", items: "+ 고깔모자, 셔츠, 바지" },
  { ...girl, name: "기본", top: ["tee", K.white], bottom: ["skirt", K.denim], items: "흰 티, 청치마" },
  { ...girl, name: "모자만 구매", hat: ["flower", K.pink], top: ["tee", K.white], bottom: ["skirt", K.denim], items: "+ 꽃 머리핀" },
  { ...girl, name: "상의만 구매", top: ["sweater", K.pink, K.red], bottom: ["skirt", K.denim], items: "+ 분홍 스웨터" },
  { ...girl, name: "하의만 구매", top: ["tee", K.white], bottom: ["overall", K.yellow], items: "+ 노란 멜빵바지" },
  { ...girl, name: "세트로 구매", hat: ["beret", K.red], top: ["sailor", K.navy, K.red], bottom: ["skirt", K.navy], eyes: "smile", items: "+ 베레모, 세일러, 치마" },
];

export const EYES = [
  { ...GIRLS[0], name: "반짝 눈", items: "속눈썹 없이 눈에 흰 점, 기본" },
  { ...GIRLS[0], name: "짧은 속눈썹", lash: "short", items: "눈에 붙은 곡선 한 가닥" },
  { ...GIRLS[6], name: "반짝 눈", items: "큰 눈은 그대로" },
  { ...GIRLS[6], name: "짧은 속눈썹", lash: "short", items: "눈에 붙은 곡선 한 가닥" },
];

export const HOLDS = [
  { ...BOYS[0], name: "카메라", both: ["camera"], items: "두 손으로 앞에 들기" },
  { ...GIRLS[0], name: "아이스크림", right: ["icecream"], mouth: "open", items: "한 손에 들기" },
  { ...BOYS[1], name: "풍선", left: ["balloon", K.blue], items: "한 손에 들기" },
  { ...GIRLS[3], name: "버블티", right: ["cup"], items: "한 손에 들기" },
  { ...BOYS[4], name: "붕어빵", right: ["fishbread"], mouth: "open", items: "한 손에 들기" },
  { ...GIRLS[5], name: "꽃 한 송이", left: ["flower", K.pink], items: "한 손에 들기" },
  { ...BOYS[2], name: "막대사탕과 도넛", left: ["lollipop"], right: ["donut"], items: "양손에 하나씩" },
  { ...GIRLS[6], name: "요술봉", right: ["wand"], items: "한 손에 들기" },
  { ...BOYS[8], name: "주먹밥과 휴대폰", left: ["phone"], right: ["onigiri"], items: "양손에 하나씩" },
  { ...GIRLS[7], name: "선물 상자", both: ["gift", K.pink], items: "두 손으로 앞에 들기" },
  { ...BOYS[3], name: "책", both: ["book"], items: "두 손으로 앞에 들기" },
  { ...GIRLS[1], name: "하트", both: ["heart"], items: "두 손으로 앞에 들기" },
];

// 머리 모양. 앞 줄은 남자, 뒷줄은 여자가 주로 고르는 것이고 여자는 앞머리와 뒷머리를 짝지어 보여 준다.
const hairBoy = (name, key, color, items) => ({ name, hair: [key, color], top: ["tee", K.white], bottom: ["shorts", K.denim], items });
const hairGirl = (name, front, back, color, items) => ({ name, hair: [front, color], back: back && [back, K.red], top: ["tee", K.pink], bottom: ["skirt", K.denim], lashes: true, items });
export const HAIRS = [
  hairBoy("쉼표머리", "comma", H.black, "눈썹 위에서 안으로 말린 앞머리"),
  hairBoy("애즈펌", "asperm", H.brown, "이마를 살짝 연 물결 펌"),
  hairBoy("리프컷", "leaf", H.gray, "뒤로 넘어가는 옆머리와 목덜미"),
  hairBoy("울프컷", "wolf", H.black, "층을 낸 옆머리와 긴 목덜미"),
  hairBoy("멀릿", "mullet", H.light, "짧은 앞머리와 뻗친 목덜미"),
  hairBoy("크롭컷", "crop", H.black, "짧은 일자 앞머리, 민 옆머리"),
  hairBoy("넘긴 머리", "swept", H.brown, "볼륨을 세운 윗머리, 민 옆머리"),
  hairBoy("가르마", "part", H.blond, "옆 가르마"),
  hairBoy("곱슬", "curly", H.brown, "동글동글한 컬"),
  hairBoy("까까", "buzz", H.black, "버즈컷"),
  hairGirl("시스루뱅과 태슬컷", "bang", "tassel", H.brown, "바깥으로 뻗친 끝"),
  hairGirl("커튼뱅과 중단발", "curtain", "lob", H.light, "안으로 말린 C컬"),
  hairGirl("히메컷과 긴 머리", "hime", "long", H.black, "일자로 자른 옆머리"),
  hairGirl("처피뱅과 단발", "choppy", "bob", H.coral, "눈썹 위 짧은 앞머리"),
  hairGirl("앞가르마와 글램펌", "center", "glam", H.brown, "큰 컬"),
  hairGirl("풀뱅과 레이어드", "fringe", "layered", H.pink, "단마다 뻗친 끝"),
  hairGirl("옆머리와 허쉬컷", "locks", "hush", H.navy, "가벼운 끝"),
  hairGirl("커튼뱅과 반묶음", "curtain", "halfup", H.black, "위만 묶은 머리"),
  hairGirl("시스루뱅과 옆묶음", "bang", "lowpony", H.light, "귀 아래로 묶은 머리"),
  hairGirl("앞가르마와 로우번", "center", "lowbun", H.brown, "귀 옆에 말아 올린 머리"),
];

// 상점에 새로 넣거나 다시 그린 옷. 한 칸에 옷 하나씩 보여 주고, items에는 칸과 실타래 값을 적는다.
const boyB = { hair: ["part", H.brown] };
const girlB = { hair: ["locks", H.brown], back: ["long"], lashes: true };
export const NEW_CLOTHES = [
  { ...boy, name: "후드 (다시 그림)", top: ["hoodie", K.gray], bottom: ["shorts", K.navy], items: "상의 250, 모자를 쓴 모습" },
  { ...girl, name: "곰돌이 후드 (다시 그림)", hat: ["bearhood", K.brown], top: ["long", K.cream], bottom: ["skirt", K.brown], items: "모자 500, 곰 얼굴과 앞머리" },
  { ...boyB, name: "가죽 자켓", top: ["leather", K.white], bottom: ["pants", K.navy], items: "상의 450, 안에 입은 티만 색이 바뀜" },
  { ...girlB, name: "가죽 바지", top: ["tee", K.white], bottom: ["leatherpants"], items: "하의 350, 무릎 누빔과 광택" },
  { ...boy, name: "져지", top: ["jersey", K.navy, K.white], bottom: ["shorts", K.gray], items: "상의 250, 줄은 포인트 색" },
  { ...girl, name: "츄리닝 바지", top: ["tee", K.white], bottom: ["joggers", K.gray], items: "하의 200" },
  { ...boyB, name: "청바지", top: ["tee", K.white], bottom: ["jeans", K.denim], items: "하의 200" },
  { ...girlB, name: "청자켓", top: ["denim", K.yellow], bottom: ["skirt", K.white], items: "상의 350, 안에 입은 티만 색이 바뀜" },
  { ...boy, name: "야구 점퍼", top: ["varsity", K.navy, K.cream], bottom: ["pants", K.gray], items: "상의 350, 소매는 포인트 색" },
  { ...girl, name: "패딩", top: ["padding", K.orange], bottom: ["pants", K.navy], items: "상의 400" },
  { ...boyB, name: "맨투맨", top: ["sweatshirt", K.gray, K.red], bottom: ["shorts", K.navy], items: "상의 200, 하트는 포인트 색" },
  { ...girlB, name: "가디건", top: ["cardigan", K.pink, K.red], bottom: ["skirt", K.cream], items: "상의 250" },
  { ...boy, name: "체크 셔츠", top: ["flannel", K.red, K.navy], bottom: ["pants", K.brown], items: "상의 250, 체크는 포인트 색" },
  { ...girl, name: "목폴라", top: ["turtleneck", K.cream], bottom: ["skirt", K.brown], items: "상의 200" },
  { ...boyB, name: "니트 조끼", top: ["vest", K.navy, K.yellow], bottom: ["pants", K.gray], items: "상의 300" },
  { ...girlB, name: "코트", top: ["coat", K.brown, K.white], bottom: ["pants", K.navy], shoes: K.brown, items: "상의 450" },
  { ...boy, name: "민소매", top: ["tank", K.white], bottom: ["shorts", K.denim], items: "상의 150" },
  { ...girl, name: "슬랙스", top: ["tee", K.white], bottom: ["slacks", K.brown], items: "하의 200" },
  { ...boyB, name: "카고 바지", top: ["tee", K.white], bottom: ["cargo", K.green], items: "하의 250" },
  { ...girlB, name: "체크 치마", top: ["tee", K.white], bottom: ["checkskirt", K.red], items: "하의 250" },
];
// 새 옷끼리 맞춰 입은 모습
export const NEW_OUTFITS = [
  { ...boy, name: "가죽 자켓과 가죽 바지", top: ["leather", K.white], bottom: ["leatherpants"], shoes: K.navy, items: "올블랙" },
  { ...girl, name: "져지와 츄리닝 바지", top: ["jersey", K.red, K.white], bottom: ["joggers", K.red], items: "츄리닝 한 벌" },
  { ...boyB, name: "청자켓과 청바지", top: ["denim", K.white], bottom: ["jeans", K.denim], shoes: K.brown, items: "청청" },
  { ...girlB, name: "후드와 청바지", top: ["hoodie", K.purple], bottom: ["jeans", K.navy], items: "보라 후드" },
  { ...boy, name: "곰돌이 후드와 맨투맨", hat: ["bearhood", K.gray], top: ["sweatshirt", K.gray, K.red], bottom: ["joggers", K.gray], items: "회색 곰" },
];

// 핏이 다른 상의와 하의. items에는 칸과 실타래 값, 핏을 적는다.
export const FITS = [
  { ...boyB, name: "테일러드 자켓", top: ["blazer", K.gray, K.white], bottom: ["slacks", K.black], items: "상의 450, 허리를 살짝 잡은 핏" },
  { ...girlB, name: "더블 코트", top: ["doublecoat", K.navy, K.white], bottom: ["slacks", K.black], items: "상의 550, 높게 잠근 긴 코트" },
  { ...boyB, name: "트렌치코트", top: ["trench", K.beige, K.wine], bottom: ["slacks", K.black], items: "상의 550, 허리띠와 체크 안감" },
  { ...girlB, name: "더플코트", top: ["duffle", K.wine, K.cream], bottom: ["checkskirt", K.brown], items: "상의 500, 뿔 단추" },
  { ...boyB, name: "언밸런스 코트", top: ["asym", K.black, K.orange], bottom: ["bootcut", K.black], items: "상의 600, 한쪽으로 감은 앞판" },
  { ...girlB, name: "무스탕", top: ["shearling", K.brown, K.cream], bottom: ["widedenim", K.denim], items: "상의 500, 부푼 품과 양털" },
  { ...boyB, name: "워크 자켓", top: ["worker", K.brown, K.black], bottom: ["doubleknee", K.brown], items: "상의 400, 허리에서 끊긴 박시한 핏" },
  { ...girlB, name: "트위드 자켓", top: ["tweed", K.pink, K.white], bottom: ["leatherskirt", K.black], items: "상의 400, 짧은 기장" },
  { ...boyB, name: "바람막이", top: ["wind", K.blue, K.navy], bottom: ["camo", K.khaki], items: "상의 300, 밑단을 조인 품" },
  { ...girlB, name: "페플럼 자켓", top: ["peplum", K.red, K.white], bottom: ["midiskirt", K.black], items: "상의 400, 조인 허리와 퍼지는 자락" },
  { ...boyB, name: "플리스", top: ["fleece", K.cream, K.green], bottom: ["corduroy", K.brown], items: "상의 350, 보송한 박시 핏" },
  { ...girlB, name: "퍼 자켓", top: ["fur", K.cream, K.black], bottom: ["midiskirt", K.wine], items: "상의 500, 짧고 풍성한 품" },
  { ...boyB, name: "후드 집업", top: ["ziphood", K.gray, K.white], bottom: ["widedenim", K.blue], items: "상의 300, 어깨가 내려온 핏" },
  { ...girlB, name: "패딩 조끼", top: ["puffervest", K.green, K.cream], bottom: ["bootcut", K.denim], items: "상의 350, 포인트 색 긴팔" },
  { ...boyB, name: "럭비 티", top: ["rugby", K.navy, K.white], bottom: ["checkpants", K.gray], items: "상의 250, 굵은 줄과 흰 깃" },
  { ...girlB, name: "노르딕 니트", top: ["nordic", K.wine, K.white], bottom: ["denimskirt", K.denim], items: "상의 300, 가슴 무늬" },
];

// 안경과 선글라스. 외형의 안경 칸에서 테 색을 고른다.
const wear = (base, name, glasses, items) => ({ ...base, name, glasses, top: ["turtleneck", K.black], bottom: ["slacks", K.gray], items });
export const EYEWEAR = [
  wear(boyB, "동글 안경", ["round", K.black], "처음부터 쓸 수 있음"),
  wear(girlB, "뿔테 안경", ["horn", K.brown], "안경 200"),
  wear(boyB, "슬림 안경", ["slim", K.black], "안경 200"),
  wear(girlB, "오벌 안경", ["oval", K.wine], "안경 200"),
  wear(boyB, "메탈 안경", ["metal", K.yellow], "안경 250"),
  wear(girlB, "투명 뿔테", ["clear", K.pink], "안경 250"),
  wear(boyB, "하금테 안경", ["browline", K.black], "안경 250"),
  wear(girlB, "캣아이 안경", ["cateye", K.wine], "안경 250"),
  wear(boyB, "사각 선글라스", ["square", K.black], "안경 300"),
  wear(girlB, "슬림 선글라스", ["slimsun", K.red], "안경 300"),
  wear(boyB, "오벌 선글라스", ["ovalsun", K.cream], "안경 300"),
  wear(girlB, "보잉 선글라스", ["aviator", K.yellow], "안경 350"),
  wear(boyB, "틴트 선글라스", ["tint", K.black], "안경 350, 색을 고르면 알 색이 바뀜"),
  wear(girlB, "하트 선글라스", ["heart", K.red], "안경 350"),
  wear(boyB, "고글 선글라스", ["goggle", K.gray], "안경 400"),
  wear(girlB, "꽃 선글라스", ["petal", K.pink], "안경 400"),
];
