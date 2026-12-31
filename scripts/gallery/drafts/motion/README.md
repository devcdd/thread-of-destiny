# 동작 시안

연인 키우기의 동작을 다시 다듬기 전에 방향을 보려고 몇 개만 고친 것이다. `actor.ts`와 `rig.ts`를 제자리의 파일에서 복사해 고쳤다.

```sh
pnpm gallery                                   # 움직임 보기에서 "시안 motion 같이 보기"를 누른다
pnpm gallery film motion --draft motion --clips act-duet/embrace1,act-walk/step,act-care/hug
diff apps/web/src/features/pet/actor.ts scripts/gallery/drafts/motion/actor.ts
```

## 고친 것

| 동작 | 줄 이름 | 바꾼 것 |
| --- | --- | --- |
| 만나기의 안아주기 | `act-duet/embrace1`부터 `embrace3`, `approach` | 팔을 늘이지 않고(`HUG_REACH` 1.1) 지금의 86칸보다 가까운 72칸까지 다가서서 볼을 맞댄다. 팔을 벌리는 예비 동작, 두 걸음에 다가서고 물러서는 걸음, 두 번 꼭 안는 힘을 넣었다 |
| 걷기와 뛰기 | `act-walk/walk`, `step`, `hurry`, `drive` | 걸음을 느리고 크게 떼고, 든 발이 잠깐 머물고, 머리가 몸보다 늦게 넘어간다. 가는 쪽으로 몸이 기울고 떼기 전에 웅크린다 |
| 손잡고 걷기 | `act-walk/link` | 서는 거리를 94칸에서 118칸으로 벌려 얼굴이 가리지 않는다. 팔은 1.12배까지만 내민다 |
| 돌보기의 안아주기 | `act-care/hug` | 몸을 키웠다 줄이지 않고 하트를 턱 밑으로 끌어안은 채 흔든다 |
| 만세, 폴짝, 새 옷 보여 주기 | `act-mood/cheer`, `hop`, `show` | 뛰기 전에 눌리는 정도를 0.17에서 0.1로 줄이고 덜 출렁이게 했다 |
| 손 흔들기 | `act-mood/wave` | 소매를 2배가 아니라 1.5배만 늘이고 머리를 반대쪽으로 기울인다 |

## 동작을 적는 도구

- `track(t, [[때, 값, 완급], ...])`: 자세와 때를 차례로 적는다. 동작마다 예비 동작과 여운의 길이를 다르게 줄 수 있다.
- `tempo`: 동작이 그 프레임에 쓸 용수철 값을 채널마다 바꾼다. 적지 않으면 `CHANNELS`를 쓴다.
- `pulse(t, from, seconds)`: 한 번 꼭 쥐었다 푸는 힘이다. `Math.sin`으로 되풀이하던 것을 대신한다.
- `IPose.tuck`(`rig.ts`): 상대에게 기댄 쪽의 뒷머리를 머리 뒤로 숨긴다. 양갈래가 상대 얼굴을 덮던 것을 막는다.
- `rig.ts`의 내린 팔은 든 팔처럼 소매만 팔 방향으로 늘인다. 통째로 키우면 팔이 굵어지고 손이 커진다.
