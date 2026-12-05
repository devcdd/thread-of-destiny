// 시안 보드에 올린 캐릭터 조합. 한 줄이 캐릭터 한 명이고, 값은 [파츠 이름, 색, 보조 색] 순서다.
const H = { black: "#3a312b", brown: "#7a5238", light: "#c98b4f", blond: "#f2c66d", coral: "#e58a6f", gray: "#8a8fa8", pink: "#f3a6b8", navy: "#4b5878" };
const K = { red: "#e8695a", blue: "#8fb4e3", navy: "#44567a", yellow: "#f6cf5f", green: "#9ccf9a", pink: "#f7b2c4", purple: "#b9a4e6", cream: "#fff6ec", denim: "#7f9ccb", brown: "#b98a62", white: "#ffffff", mint: "#a8ddd0", orange: "#f5a55a", gray: "#b9bcc6" };
export const BOYS = [
  { name: "줄무늬 티와 반바지", hair: ["spiky", H.black], top: ["stripe", K.white, K.red], bottom: ["shorts", K.denim], shoes: K.red, items: "줄무늬 티, 청반바지" },
  { name: "야구 모자와 후드", hair: ["bowl", H.brown], hat: ["cap", K.red], top: ["hoodie", K.gray], bottom: ["shorts", K.navy], eyes: "smile", items: "빨간 모자, 회색 후드" },
  { name: "멜빵바지", hair: ["curly", H.light], top: ["tee", K.yellow], bottom: ["overall", K.denim], mouth: "open", shoes: K.brown, items: "노란 티, 청멜빵바지" },
  { name: "셔츠와 넥타이", hair: ["part", H.black], top: ["shirt", K.blue, K.red], bottom: ["pants", K.navy], glasses: true, mouth: "flat", shoes: K.brown, items: "안경, 셔츠, 넥타이" },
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
  { name: "긴 머리와 밀짚모자", hair: ["sidepart", H.light], back: ["long"], hat: ["straw", K.yellow, K.red], top: ["dress", K.white, K.blue], bottom: ["none"], lashes: true, shoes: K.brown, items: "밀짚모자, 흰 원피스" },
  { name: "당고 머리와 후드", hair: ["fringe", H.pink], back: ["buns"], top: ["hoodie", K.purple], bottom: ["shorts", K.cream], lashes: true, mouth: "cat", items: "보라 후드, 반바지" },
  { name: "포니테일과 멜빵", hair: ["part", H.brown], back: ["pony", K.yellow], top: ["stripe", K.white, K.blue], bottom: ["overall", K.pink], lashes: true, mouth: "open", items: "줄무늬 티, 분홍 멜빵" },
  { name: "땋은 머리와 베레모", hair: ["fringe", H.coral], back: ["braids", K.green], hat: ["beret", K.green], top: ["sweater", K.cream, K.green], bottom: ["skirt", K.brown], lashes: true, glasses: true, items: "베레모, 안경, 스웨터" },
  { name: "토끼 귀 머리띠", hair: ["locks", H.black], back: ["bob"], hat: ["bunny"], top: ["long", K.pink], bottom: ["skirt", K.white], lashes: true, eyes: "big", items: "토끼 귀, 분홍 긴팔" },
  { name: "웨이브와 리본", hair: ["sidepart", H.blond], back: ["wavy"], hat: ["ribbon", K.red], top: ["shirt", K.white, null], bottom: ["skirt", K.red], lashes: true, eyes: "wink", items: "리본, 셔츠, 빨간 치마" },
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
