# 연인 키우기 그림 갤러리

캐릭터, 옷, 가구, 동작을 판으로 모아 보고 PNG로 찍는다. 서버와 DB는 필요 없고, Chrome이 깔려 있어야 한다.
앱과 같은 painter로 그려서 앱에서 보이는 그림이 그대로 나온다. 시각과 난수를 붙들어 두어 코드가 같으면 몇 번을 찍어도 그림이 같다.

## 명령

```sh
pnpm gallery                        # 브라우저로 본다. 그림 코드를 고치면 화면이 새로 고쳐진다
pnpm gallery shoot before           # 모든 판을 찍는다
pnpm gallery diff before after      # 바뀐 칸만 전, 후, 바뀐 곳을 나란히 붙인다
pnpm gallery film motion --clips act-duet/embrace1   # 동작 하나를 실제 속도로 도는 그림으로 남긴다
pnpm gallery jolts act-walk act-duet   # 손, 팔꿈치, 발, 머리가 한 프레임에 튀는 데를 찾는다
pnpm gallery arms act-care              # 얼굴을 가리거나 막대로 접히거나 늘어진 팔을 찾는다
```

찍은 것은 main 체크아웃의 `dist/gallery/<이름>/`에 판마다 PNG와 JSON으로 남는다. 워크트리에서 찍어도 같은 곳에 모이고 git에는 들어가지 않는다.
이름 대신 `/`가 든 경로를 주면 그 폴더에 둔다. 비교한 그림은 `dist/gallery/<앞>-<뒤>/`에 남는다.

`shoot`의 옵션:

- `--only character-top,act-walk`: 그 판만 찍는다. 판의 이름은 `page/main.ts`의 `SHEETS`에 있다.
- `--painter 2d`: GPU를 못 쓰는 기기의 화면처럼 canvas 2D로 찍는다. 기본은 GPU다.
- `--draft <이름>`: 시안을 지금 그림 옆에 나란히 그린다.
- `--who male`: 동작 판에 남자 캐릭터를 세운다. 기본은 여자다.
- `--wear '{"back":["long","#7a5238"],"hat":["straw","#f6cf5f"]}'`: 동작 판에 세운 캐릭터의 차림(`ICharacterSpec`)을 덧입힌다. 머리와 모자가 다를 때의 동작을 볼 때 쓴다. `--wear '{"height":150}'`처럼 키(cm)도 바꾼다.
- `--mate male`, `--mate-wear '{"height":195}'`: 둘이 하는 동작에서 받는 쪽의 성별과 차림을 정한다. 기본은 `--who`와 다른 성별이다. 성별마다 기본 키는 `features/pet/stature.ts`에 있다.
- `--scale 1`: PNG의 폭을 1580px로 줄인다. 기본은 2배다. 비교할 두 벌은 배율이 같아야 한다.
- `--frames 24`: 동작 판에서 동작마다 24장을 찍는다. 기본은 8장이고 한 줄에 8장씩 놓인다.
- `--rows embrace1,embrace2`: 동작 판에서 그 줄만 찍는다. 줄의 이름은 `page/acts.ts`의 `id`다. `venue` 판에서는 찍을 장소를 고른다.

`diff`에 `--all`을 붙이면 그대로인 칸도 넣고, `--out <이름>`으로 남길 폴더를 정한다.

`jolts`는 그림을 찍지 않고 동작을 1/60초마다 돌려서 관절의 자리를 잰다. 앞뒤 프레임보다 혼자 더 간 거리(px)가 큰 순서로 나온다.
판 이름 대신 `act-duet/embrace1`처럼 줄을 고를 수 있고, `--who`, `--wear`, `--mate`, `--mate-wear`는 `shoot`과 같다.
`--above 3`은 그보다 작게 튄 것을 빼고, `--limit 20`은 나오는 줄 수를 정한다. `--out <파일>`은 JSON으로 남기고, `--tracks`를 붙이면 프레임마다의 자리와 팔 각도까지 넣는다.
`act-care`, `act-life`처럼 줄이 많은 판은 따로 돌린다. 한꺼번에 돌리면 페이지가 메모리를 다 써서 죽는다.

`arms`는 같은 방법으로 팔이 어색한 동안을 동작마다 더해 긴 순서로 적는다. 하품이나 먹기처럼 손으로 얼굴을 가리는 것이 그 동작인 것은 빼고, `--all`을 주면 모두 적는다. 물건을 든 팔은 보지 않는다.

## 판

| 이름 | 내용 |
| --- | --- |
| `character-*` | 남녀 캐릭터의 기본 모습과 표정, 그리고 머리, 모자, 안경, 상의, 하의, 소품을 하나씩 입힌 모습 |
| `crops` | 꾸미기 칸, 기분 고르기, 동그란 얼굴, 콕 찌르기처럼 캐릭터를 잘라 쓰는 칸. 머리나 옷을 고친 뒤 부위가 칸 밖으로 나가지 않는지 본다. 자르는 자리는 `features/pet/crops.ts`에 있다 |
| `furniture-home`, `furniture-home-objet` | 각자의 집에 놓이는 크기의 가구와 오브제. 모든 칸의 배율이 같고 옆에 캐릭터가 선다 |
| `furniture-home-room` | 각자의 집에 가구를 놓은 배치를 방째로 본 것. 원래 자리에 놓은 집과 끌어서 놓은 집, 앞으로 끌어올수록 커지는 정도가 나온다 |
| `furniture-ours`, `furniture-ours-objet` | 우리 방에 놓이는 크기의 가구와 오브제 |
| `venue` | 만나기의 장소를 휴대폰 화면째로 본 것. `--rows forest-day,spa-night`처럼 장소와 때(`day`, `golden`, `night`)를 붙여 아무 장소나 고른다. `park-night-rain`처럼 날씨(`partly`, `cloudy`, `rain`, `snow`)를 더 붙일 수 있다. `forest-day@1880`처럼 x를 붙이면 그 자리를 가운데에 두고 찍는다 |
| `face` | 얼굴만 크게 잘라 표정이 바뀌는 때, 깜빡임, 눈길, 말하는 입을 12칸씩 시간 순서로 늘어놓은 것. 줄은 `smile`, `surprise`, `blink`, `blink-sleepy`, `look-side`, `say`, `shy`, `proud` 같은 것이다. `face.js`나 `features/pet/expression.ts`를 고치면 본다 |
| `arm-joints` | 팔을 든 각과 팔꿈치를 굽힌 각을 바꿔 가며 어깨, 겨드랑이, 팔꿈치를 크게 본 것. `--rows 1.2,held`처럼 든 각을 고른다. `held` 줄은 물건을 든 팔이 몸을 돌리는 동안 접혔다 넘어가는 모습이다 |
| `arm-tops` | 상의마다 팔을 내리고, 들고, 접고, 돌아선 모습. 소매나 어깨를 고치면 꼭 본다. `--rows sweater,padding`처럼 상의를 고른다. 11벌을 넘기면 PNG가 16384px보다 길어져서 아래쪽에 위의 그림이 되풀이되니 나눠 찍는다 |
| `critter` | 만나기에 사는 동물(`meet/critters`). 첫 칸은 사람 옆에 세운 크기고, 나머지 칸은 쳐다보기, 딴짓, 쓰다듬는 동안을 차례로 늘어놓은 것이다. `--rows cat,sheep`처럼 동물을 고른다 |
| `seat` | 만나기에서 앉는 자리마다 두 사람을 앉힌 모습. 한 사람 자리에는 `--who`로 고른 캐릭터가 앉는다. `--wear`와 `--mate-wear`로 키를 바꿔 볼 수 있다. 자리를 더하거나 앉는 자세를 고친 뒤 엉덩이와 발이 자리에 맞는지 본다. `--rows park/bench,lake`처럼 자리나 장소를 고른다 |
| `meet-seat` | 만나기의 무대를 그대로 돌려 둘이 나란히 앉은 뒤 다가앉고, 기대고, 손을 포개는 모습을 차례로 늘어놓은 것. 줄 이름은 `park-bench`처럼 장소와 자리의 id고, 뒤에 `-night`, `-rain`, `-rise`(일어나기), `-say`, `-hug`, `-kiss`와 `-kissed`(뽀뽀받기), `-stroke`와 `-stroked`, `-wave`, `-love`, `-rainhug`, `-rainstroke`, `-sololove`(혼자 앉아 하트), `-alone`(혼자 앉기), `-stars`(밤에 혼자 별 가리키기), `-unwrap`(감싼 팔 풀기), `-invite`(옆자리 권하기)를 붙일 수 있다. 고르지 않으면 공원의 벤치와 돗자리만 그린다. `features/pet/meet/seatLife.ts`나 `seatActs.ts`를 고치면 `--wear '{"height":140}' --mate-wear '{"height":200}'`처럼 키를 바꿔 가며 본다 |
| `seat-wear` | 하의와 다리까지 내려오는 상의마다 남녀를 바닥과 의자에 앉힌 모습. 옷을 더하거나 `features/pet/seated.ts`를 고친 뒤 다리와 자락이 접힌 모양을 본다 |
| `meet-toy` | 만나기의 무대(`meetStage`)를 그대로 돌려 캐릭터가 놀 것마다 걸어가서 쓰는 모습을 5장씩 늘어놓은 것. 손이 물건에 닿는지 본다. 줄 이름은 `village-cat`처럼 장소와 놀 것의 id다 |
| `meet-act` | 안무가 있는 놀 것마다 여러 쪽에서 쓰는 모습과 상대 캐릭터가 쓰는 모습. 줄 이름은 `park-pond-left`처럼 장소, 놀 것, 선 쪽이고 쪽은 `left`, `right`, `front`, `back`, `far`, `mate` 가운데 하나다. `--rows`에 적으면 안무가 없는 놀 것도 나온다. 기본은 8장이고 `--frames 24`로 늘린다 |
| `meet-duo` | 상대가 놀 것을 쓰는 동안 곁에 선 사람까지 담기게 넓게 비춘 모습. 줄 이름은 `camp-guitar-near`처럼 `meet-act`와 같고, 고르지 않으면 건너편에서 보는 `near`를 그린다 |
| `meet-body` | 만나기에서 우산, 물, 먹기, 안무, 탈것, 표현, 말풍선, 문과 가구가 몸에 맞물리는 모습. 줄은 `rain`, `hand`, `act`, `eat`, `ride`, `wade`, `soak`, `emote`, `say`, `eyes`(가까이 서서 눈 맞추기), `door`, `home`, `print`(눈밭에 남긴 발자국), `duo`(걸어가서 둘이 하는 동작), `pet`(둘이 같이 쓰다듬기와 이어서 쓰다듬기)으로 시작한다. 두 판은 줄이 많아서 한 번에 다 찍으면 PNG가 너무 길어진다. `--rows`로 나눠 찍는다 |
| `outing` | 돌보기에서 나가는 산책길(낮과 밤)과 노래 무대 |
| `body-turn` | 몸을 돌린 자세(`turn`)에서 머리, 모자, 안경, 상의, 하의, 든 물건, 눈과 입을 하나씩 바꿔 입힌 모습. 옷이나 머리를 더하면 돌아선 몸에서도 이어지는지 본다. 줄은 `angles`, `stride`, `hair`, `back`, `hat`, `glasses`, `top`, `bottom`, `held`, `eyes`, `mouth`다 |
| `body-rear` | 뒷모습에서 머리, 모자, 안경, 상의, 하의, 든 물건을 하나씩 바꿔 입힌 것. 곧게 등을 보인 모습과 비스듬히 돌아선 모습을 나란히 놓는다. 줄은 `body-turn`에서 `eyes`와 `mouth`를 뺀 것에 목욕 차림 `bath`를 더한 것이다 |
| `meet-way` | 공원에서 여덟 방향으로 걷고 뛰는 모습과, 멈추거나 방향을 바꿀 때 앞뒤가 바뀌는 모습. 줄은 `walk-back-right`, `run-front`, `stop-back`, `start-back`, `turn-side-back`, `turn-back-side`, `turn-front-back`, `turn-back-front`와 우산을 쓴 `rain-back`, 물건을 든 `held-back`, `both-back`, 손을 잡은 `link-back`이다. 판이 길면 아래가 잘리니 `--rows`로 나눠서 `--scale 1`은 스무 줄, `--scale 2`는 열 줄까지만 찍는다 |
| `act-*` | 동작마다 8장을 시간 순서로 늘어놓은 것. 돌보기는 앱의 `petStage`를 그대로 돌린다. `act-walk`의 `planted`와 `plantedRun`은 카메라를 세워 둬서 디딘 발이 밀리는지 보이고, `start`, `stop`, `reverse`는 걸음이 바뀌는 때를 촘촘히 찍는다. `act-touch`는 손가락으로 누르고 당기고 들어 던지는 것을 흉내 낸다 |
| `act-life` | 돌보기 화면을 열어 두면 캐릭터가 혼자 하는 일. 줄의 이름은 `plant-water`, `shelf-read`, `sofa-doze`, `retrotv-watch`처럼 가구와 할 일(`homeLife/furniture.ts`의 `kind`)이고, 가구 없이 하는 것은 `stretch`, `hum`처럼 할 일만 적는다. 처음에는 몇 줄만 찍고 나머지는 `--rows`로 고른다. 앞에 `night-`를 붙이면 밤이다 |
| `act-care-close` | 돌보기를 캐릭터 가까이서 크게 본 것. 줄은 `sleep`, `walk`, `hug`, `pat`, `sing`, `love`와 `onigiri`, `donut` 같은 음식 이름이고, `low-feed`(게이지가 낮을 때), `again-pat`(이어서 누를 때), `still-sleep`(움직임 줄이기), `night-pat`(밤)처럼 앞에 말을 붙인 줄도 있다. 고친 뒤에는 `--frames 24`로 찍어 본다 |
| `draft-lineup`, `draft-look` | 남녀가 나란히 선 모습과, 눈과 입과 옷 몇 가지를 지금 것과 시안으로 번갈아 놓은 것 |
| `draft-acts` | 손 흔들기, 걷는 한 걸음, 만나기의 안아주기를 지금 것과 시안으로 줄마다 놓은 것. 팔과 다리의 길이, 걸을 때 손발이 움직인 폭을 재서 JSON의 `notes`에 남긴다 |
| `draft-room`, `draft-small` | 가구를 놓은 방과 가구 옆에 세운 모습, 지도 핀과 위젯, 연인 키우기 카드의 크기로 줄인 모습 |

옷과 가구는 `options.ts`와 `home.ts`의 목록에서 읽어서 새로 더한 것도 저절로 나온다. 동작(`TAct`)을 더하면 `page/acts.ts`에 넣을 때까지 타입 검사가 막는다.

## 움직임 보기

멈춘 그림으로는 빠르기와 완급을 알 수 없어서, 동작 판의 줄 하나하나를 실제 속도로 돌려 본다. 동작의 이름은 `act-duet/embrace1`처럼 판과 줄의 이름을 붙인 것이다.

만나기에서 놀 것을 쓰는 동작은 `meet/park-pond-left`처럼 `meet/` 뒤에 `meet-act`의 줄 이름을 붙인다. 휴대폰과 같은 크기의 무대를 돌려서 카메라와 효과까지 나온다.

- 브라우저: `pnpm gallery`를 띄우고 `움직임 보기`를 누른다. 동작을 고르면 되풀이해서 돌고, 0.5배와 0.25배로 늦추거나 멈출 수 있다. 시안을 같이 고르면 지금 것 옆에 나란히 돈다.
- 파일: `pnpm gallery film <이름> --clips act-duet/embrace1,act-walk/step`은 동작마다 `dist/gallery/<이름>/act-duet-embrace1.webp`를 남긴다. 한 장씩 그려서 이어 붙여서 기기가 느려도 빠르기가 실제와 같다.
  - `--fps 30`: 초당 장수다. `--format gif`나 `--format mp4`로 바꿀 수 있다. WebP는 `img2webp`(`brew install webp`), 나머지는 `ffmpeg`가 있어야 한다.
  - `--draft`, `--who`, `--wear`, `--mate`, `--mate-wear`, `--painter`, `--scale`은 `shoot`과 같다.

## 동작을 고칠 때

동작은 `apps/web/src/features/pet/actor.ts`의 `stepAct`에 동작마다 한 가지씩 있다. GPU와 canvas 2D가 같은 자세(`rig.ts`의 `warpOf`)로 그려서 한 곳만 고치면 된다.
고치기 전에 `shoot`과 `film`으로 찍어 두고, 고친 뒤에 같은 줄을 다시 찍어 `diff`로 비교한다. 팔 길이와 몸이 눌리는 범위 같은 한도는 `actor.test.ts`가 지킨다.

- `track(t, [[때, 값, 완급], ...])`(`timing.ts`): 자세와 때를 차례로 적는다. 동작마다 예비 동작과 여운의 길이를 다르게 줄 수 있다.
- `pulse(t, from, seconds)`(`timing.ts`): 한 번 올라왔다 내려가는 힘이다. `Math.sin`으로 되풀이하던 것을 대신한다.
- `tempo`(`actor.ts`): 동작이 그 프레임에 쓸 용수철 값을 채널마다 바꾼다. 적지 않으면 `CHANNELS`를 쓴다.
- 머리, 몸, 팔은 같은 흐름을 0.1초쯤씩 늦춰 읽어서 차례로 움직이게 한다. 한꺼번에 움직이면 판자처럼 보인다.
- `ARM_REACH`(`rig.ts`): 팔을 늘이는 기본 한도 1.12배다. 더 멀리 닿아야 하면 팔을 늘이지 않고 다가서거나 몸을 기울이고, 가까운 데 닿을 때는 `bendTo`로 팔꿈치를 굽힌다.
- `foldL`, `foldR`(`IPose`): 팔꿈치를 굽힌다. `ARM_FOLD`보다 크게 굽힌 팔은 얼굴 뒤에 그려서, 머리 옆으로 든 손이 자기 얼굴을 가로지르지 않는다.
- `IPose.tuck`(`rig.ts`): 상대에게 기댄 쪽의 뒷머리를 머리 뒤로 숨긴다.
- `turn`(`IPose`): 몸을 돌린다. -1은 왼쪽, 1은 오른쪽으로 돌아선 3/4 옆모습이다. 상대나 물건을 볼 때는 얼굴만 옮기는 `yaw` 대신 `target.turn = side * 0.85`처럼 적는다. 안무에서는 `m.pose({ turn })`으로 준다. 얼굴도 같이 돌아서 `yaw`는 작게 준다.
  - `headTurn`은 몸을 두고 머리만 더 돌린다. 상대에게 몸을 붙이고도 얼굴은 이쪽에 보이게 둘 때 쓴다.
  - `twist`는 골반을 두고 어깨만 더 돌린다. 던지거나 칠 때 뒤로 빼는 데 쓴다.
  - 돌아선 몸에서도 `bendTo`와 `m.hand`는 적은 점에 닿는다. 각도로 적은 팔(`armL`, `foldL`)은 몸이 돌면 가리키는 데가 달라져서 점으로 적는다.
  - 몸이 돌 때 어깨가 옮겨 가는 거리와 몸 뒤로 가는 팔은 `armTurnOf`(`turn.ts`)가 정한다. 앉거나 꿇은 다리는 돌지 않는다.
  - 뒷모습은 `rearOf`(`rig.ts`)로 차림을 바꿔 그린다. 걷는 동안에만 쓰고, 앉거나 안무를 하는 뒷모습은 없다.
- `isClasping`(`IPose`): 상대의 몸을 감싸는 중이라고 알린다. 켜면 먼 팔은 상대의 몸 뒤로, 가까운 팔은 상대의 몸 앞으로 지나가게 두 사람을 번갈아 그린다. 차례는 `claspedArmOf`(`rig.ts`)에 적혀 있다.
- `treadTo`, `meetAt`, `onMate`(`actor.ts`): 둘이 하는 동작의 도구다. `treadTo`는 두 걸음에 다가서고 물러서면서 디딘 발을 붙들고, `meetAt`은 두 사람의 얼굴이나 어깨의 높이를 맞추고, `onMate`는 상대 몸의 한 점을 내 좌표로 바꿔 준다.
  - 손은 `unfoldTo`로 가슴 앞을 거쳐 보낸다. 곧은 팔로 들면 상대의 몸과 얼굴을 휘젓는다.
  - 고친 뒤에는 `--wear '{"height":140}' --mate-wear '{"height":200}'`과 그 반대, 같은 키를 모두 본다. 안은 손이 등에서 미끄러지는지는 `actor.test.ts`가 잰다.
- `createGait`(`gait.ts`): 걸음이다. 디딘 발을 바닥의 좌표에 붙들어 두고 몸이 그 위를 지나가게 해서 발이 미끄러지지 않는다. 걸음의 박자와 보폭은 여기서, 팔과 몸통은 `actor.ts`의 `stride`에서 고친다. 발이 미끄러지는지는 `actor.test.ts`가 잰다.
- `ACT_BEAT`(`actor.ts`): 걷다가 시작한 동작과 둘이 하는 동작이 시작하기 전에 서 있는 시간이다.
- `stepFidget`(`actor.ts`): 가만히 서 있을 때 가끔 하는 몸짓이다. 움직임 줄이기에서는 하지 않는다.
  - `act-idle` 판의 `shift`, `glance`, `heels`, `tilt`, `swing`, `breath` 줄에서 몸짓을 하나씩 본다.
- `putHand`(`actor.ts`): 혼자 하는 동작에서 빈손을 그림판의 점으로 보낸다. 입이나 이마처럼 얼굴 앞으로 가는 손에는 `layer: 1`을 준다.
  - 손이 지나는 길은 `alongHand`로 적는다. 가슴 가운데에서 머리 위로 곧장 올리면 아래팔이 팔꿈치를 크게 돌아 손이 튀니, 빗장뼈나 몸 옆을 지나게 한다.
- `CHEER_LEAPS`(`actor.ts`): 만세의 변주다. 만나기에서는 어느 것인지를 소식의 `n`으로 보내서 두 화면이 같은 만세를 한다. `act-mood` 판의 `cheer`, `cheer1`, `cheer2` 줄에서 본다.
- `sitDown`, `riseTo`(`actor.ts`): 의자와 바닥에 내려앉고 일어난다. 물속처럼 깊거나 높은 자리에는 뛰어서 드나든다.
- `talk`(`actor.ts`): 말풍선이 뜰 때 하던 일 위에 얹는 손짓과 끄덕임이다. 손을 잡았거나 우산을 쓰면 고개만 움직인다.

## 놀 것의 안무를 만들 때

만나기에서 놀 것을 쓰는 동작은 `actor.ts`에 더하지 않고 `features/pet/meet/routines/<장소>.ts`에 놀 것의 id마다 하나씩 적는다. 없는 놀 것은 `meetStage.ts`의 `TOY_ACTS`로 돈다.
쓸 수 있는 도구와 좌표는 `features/pet/routine.ts`의 `IRoutine`과 `IMoves`에 적혀 있다. 물건을 던지는 본보기는 `park.ts`의 `pond`, 손에 들고 바꿔 가는 본보기는 `spa.ts`의 `egg`다.

```ts
export const snow: TRoutines = {
  snowball: {
    seconds: 2.4,
    hit: 1.1,            // 손이 닿거나 놓는 때. 이 전에 걸어가면 아무 일도 없던 것이 된다
    effect: "landing",   // 던진 것이 떨어질 때 효과를 낸다. 비우면 hit에 낸다
    stand: { out: 70 },  // 놀 것에서 떨어져 설 거리. 배율과 키는 무대가 곱한다
    play(m) {
      const down = m.hold(0, 0.4, 0.3, 0.3);
      m.pose({ crouch: 34 * down, bow: 18 * down });
      m.hand("near", m.path([[0, m.hang("near")], [0.4, m.floor(27, 4)], [0.7, m.body(15, 88)]]));
      if (m.t >= 0.4 && m.t < 1.1) m.carry("near", SNOWBALL, { grip: "pinch" });
      if (m.passed(1.1)) m.toss("near", SNOWBALL, m.target, { arc: 50, seconds: 0.6 });
      m.look(m.flying ?? { x: m.target.x, y: m.target.ground });
    },
  },
};
```

- `play`는 프레임마다 불린다. 부르지 않은 몸과 손은 선 자세로 돌아가니, 끝에서 따로 되돌리지 않는다. 물건은 `carry`를 부르는 동안만 손에 있다.
- 놀 것이 있는 쪽 손이 `near`다. 왼쪽과 오른쪽을 나눠 적지 않는다.
- 손이 갈 점은 `body`(몸), `floor`(선 바닥), `spot`(장소), `mate`(상대), `hang`(내린 손)으로 만든다. 그러면 배율과 키가 달라도 닿는다. 팔을 휘두를 때만 `arm`으로 관절을 적는다.
- 소리와 진동과 표시는 `if (m.passed(때))` 안에서 낸다. 놀 것의 효과와 소리, 줍도감, 할 일은 `hit`과 `effect`에 맞춰 무대가 낸다. `venueProps`의 `apply`가 내던 그림을 안무가 대신 내면 `apply`에서는 뺀다.
- 손이 몸을 가로지르거나 머리로 올라갈 때는 팔꿈치 둘레를 바깥으로 도는 점을 `path`에 하나 넣는다. 곧장 지나가면 아래팔이 뒤집힌다.
- 얼굴 앞에 오는 팔은 `layer`로 차례를 정한다. 머리 뒤로 빼는 팔은 `-1`, 입에 대는 팔은 `1`이다.
- 몸이 `TURN_SWAP`보다 돌아선 동안과 아닌 동안은 팔꿈치가 반대쪽에 놓인다. 손이 가슴 앞에 있을 때 `turn`을 넣거나 빼면 팔이 뒤집히니, 두 손이 내려가거나 뻗어 있을 때 바꾼다.
- 설 자리가 놀 것의 가운데가 아니면 `stand.at`에 옆으로 떨어진 거리를, 늘 한쪽에만 서야 하면 `stand.from`을 적는다. 사과처럼 값마다 손이 갈 데가 다르면 `target`도 같이 적는다.
- 모래성처럼 값마다 동작이 다르면 `by`로 단계마다 `seconds`, `hit`, `play`를 준다(`builds.ts`). 그림은 `hit`에 바뀌니 그때 손이 바뀌는 자리에 닿아 있어야 한다.
- 장소에 놓인 것을 집을 때는 그 그림을 `heldNode`로 만들고(`things.tsx`) `carry`의 `scale`에 `1 / m.scale`을 준다. 그러면 놓여 있던 크기로 들린다. 덤불에서 열매만 빠지게 하려면 그림에 `data-part="fruit"`를 적는다.
- 낚싯줄이나 구르는 눈덩이처럼 놀 것이 그릴 것은 `m.tell`로 값을 넘기고 `venueProps`의 `tell`이 `createHeard`로 받는다. 손에 든 것의 끝은 `m.held`가 주는 함수로 넘겨야 몸보다 한 프레임 늦지 않는다.
- 불멍처럼 이어지는 동작은 `loop: { from, to, rounds }`로 되풀이할 사이를 정한다. 다시 누르면 `to`부터 이어서 마친다.
- 모닥불이나 등대처럼 켤 때와 끌 때의 동작이 다르면 켜는 안무에 끄는 안무를 `by`로 얹는다(`lights.ts`의 `switched`).
- 손으로 움직이는 장치는 손이 닿은 동안 `m.tell`로 각도나 기운 정도를 넘기고, `venueProps`의 `createHold`가 그 값을 받아 그린다. 손이 갈 점도 같은 값에서 구해야 손과 장치가 붙어 다닌다(`pulls.ts`). 안무가 끊기면 값이 비니 그때 놓은 것으로 그린다.
- 두 손으로 쥐는 도구는 물건을 한 손에 `carry`하고, 다른 손은 그 물건의 각도에서 구한 점으로 보낸다(`tools.ts`의 `striker`). 크게 휘두르는 동안은 `hz`와 `elbowHz`를 같이 올린다.
- 쓰다듬기처럼 다시 눌러 이어서 하는 동작은 `again: { from, to }`를 적는다. 손이 닿은 뒤 `to` 전에 다시 누르면 `from`으로 돌아가고 `hit`의 효과도 다시 난다.
- 동물을 만지는 손은 `m.touch("head")`와 `m.touch("back")`을 따라간다. 동물이 비비거나 고개를 숙이며 움직인 만큼이 들어 있다. 동물을 더하면 `meet/critters`의 그 파일에 `limbs`를 적고 `routines/petting.ts`에 만질 자리와 손길을 한 줄로 더한다.
- 이름을 그대로 적어야만 나오는 줄이 있다. `-left-after1`부터 `-after5`는 그만큼 쓴 뒤라 쌓는 단계와 남은 사과를 보고, `-rain`은 우산을 쓴 채로, `-both`는 상대와 함께, `-join`은 이어 하는 상대에게 끼어든 것을, `-solo`는 혼자 노는 상대 캐릭터가 나에게 끼어든 것을, `-stop`은 `hit` 바로 뒤에 걸어 나가는 것을, `-end`는 이어지는 안무에서 그만하기를 누른 뒤를 본다.
- `routines.test.ts`가 적어 둔 안무를 모두 돌려서 손이 튀거나 발이 미끄러지는 프레임을 찾는다. 손이 물건에 닿는지는 같은 파일의 `TOUCHES`에 때와 자리를 적어 잰다. 움직이는 장치는 `HOLDS`에 적으면 쥐고 있는 동안을 프레임마다 잰다. 그다음 `film`으로 왼쪽과 오른쪽, `mate`, `--wear '{"height":140}'`과 `'{"height":200}'`을 본다.

## 프레임 시간 재기

돌보기와 만나기의 장면을 휴대폰 크기(390x800, 화소 배율 3)로 돌려서 한 프레임에 쓰는 CPU 시간을 잰다. 그리는 코드를 고쳐서 느려졌는지 볼 때 쓴다.

```sh
git worktree add --detach <폴더>/before main          # 견줄 커밋을 따로 꺼내서 pnpm install을 한다
pnpm gallery perf walk --against <폴더>/before --rows home-walk,park-rain
```

- 값은 1/60초마다 화면 스레드와 GPU 프로세스가 CPU를 쓴 시간(ms)의 중앙값이고, 괄호 안은 가장 작은 값과 큰 값이다. `GPU 프로세스`는 그래픽 카드가 그리는 시간이 아니다. 잰 값은 `dist/gallery/<이름>/frames.json`에 남는다.
- `--against`에 폴더를 쉼표로 이어 주면 모두 한 번에 번갈아 잰다. 컴퓨터가 바쁘면 값이 크게 흔들려서, 따로 잰 두 값을 견주지 않고 번갈아 잰 값끼리만 견준다. 줄 끝의 `부하`가 높거나 범위가 겹치면 `--rounds`를 늘려 다시 잰다.
- `--rows`로 장면을 고른다. 이름은 `page/perf.ts`의 `SCENES`에 있다. 비우면 모두 재는데 20분 넘게 걸린다.
- `--slow 4`: 화면 스레드를 4배 늦춰서 오래된 휴대폰을 흉내 낸다. 값은 `frames-x4.json`에 남는다.
- `--profile <경로>`: 장면마다 `<경로>-<장면>-<폴더>.cpuprofile`을 남기고 오래 걸린 함수를 적는다. Chrome 개발자 도구의 Performance에서 연다.
- `--memory`: canvas와 텍스처가 차지하는 크기와 프레임마다 부르는 그리기 명령의 수를 적는다.
- `--shots <이름>`: 잰 장면을 PNG로 남긴다.

## 시안 나란히 보기

그림체나 치수처럼 여러 방향을 놓고 골라야 할 때 쓴다. `drafts/<이름>/`에 `apps/web/src/features/pet` 아래와 같은 경로로 고친 파일을 둔다. 고칠 파일만 있으면 되고 나머지는 지금 것을 쓴다.

```sh
mkdir -p scripts/gallery/drafts/round
cp apps/web/src/features/pet/clothes.js scripts/gallery/drafts/round/   # 복사한 것을 고친다
pnpm gallery shoot round --draft round --only character-top
```

- `clothes.js`, `hair.js`, `parts.js`, `rig.ts`, `actor.ts`, `components/furnitureArt.tsx`, `gpu/` 아래의 셰이더까지 무엇이든 바꿔 끼운다. import는 제자리에 있을 때와 똑같이 쓴다.
- 분홍 테두리가 시안이다. `--draft a,b`로 여러 개를 같이 볼 수 있다.
- 칸은 지금 코드의 목록으로 만든다. 시안에만 있는 새 옷은 `options.ts`에 이름을 넣어야 칸이 생긴다.
- 시안은 타입 검사를 받지 않는다. 고른 것은 제자리로 옮기고 시안 폴더는 지운다.
- 시안 폴더에 `draft.json`을 두면 `label`이 칸의 이름표로 쓰이고, `extends`에 적은 다른 시안 위에 얹힌다. 치수 파일 하나만 다른 시안을 여럿 만들 때 쓴다.
- 손잡고 걷는 줄은 두 사람을 `actor.ts`의 `LINK_GAP`만큼 띄워 세운다. 그 거리를 바꾼 시안은 시안의 값으로 선다.
- `draft-acts`가 재는 값은 390px 화면의 px다. 어깨나 손의 자리는 `rig.ts`의 `MEASURE`에서 읽고, `MEASURE`는 `body.js`를 따라간다.
