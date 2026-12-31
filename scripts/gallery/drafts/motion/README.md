# 동작 시안

연인 키우기의 동작을 다시 다듬을 때 운영 코드에 넣기 전에 방향을 보는 자리다. 지금은 비어 있어서 `--draft motion`으로 찍으면 지금 그림과 같다.

안아주기, 걷기와 뛰기, 손잡고 걷기, 돌보기 동작, 만세와 폴짝, 손 흔들기는 `apps/web/src/features/pet/actor.ts`와 `rig.ts`로 옮겼다.
쓰다듬기, 하이파이브, 뽀뽀, 기분 동작을 고칠 때 `actor.ts`를 제자리에서 복사해 여기에 두고 고친다. 다 옮기면 이 폴더를 지운다.

```sh
cp apps/web/src/features/pet/actor.ts scripts/gallery/drafts/motion/
pnpm gallery                                   # 움직임 보기에서 "시안 motion 같이 보기"를 누른다
pnpm gallery film motion --draft motion --clips act-duet/caress1,act-duet/five1
```

## 동작을 적는 도구

- `track(t, [[때, 값, 완급], ...])`(`timing.ts`): 자세와 때를 차례로 적는다. 동작마다 예비 동작과 여운의 길이를 다르게 줄 수 있다.
- `pulse(t, from, seconds)`(`timing.ts`): 한 번 꼭 쥐었다 푸는 힘이다. `Math.sin`으로 되풀이하던 것을 대신한다.
- `tempo`(`actor.ts`): 동작이 그 프레임에 쓸 용수철 값을 채널마다 바꾼다. 적지 않으면 `CHANNELS`를 쓴다.
- `IPose.tuck`(`rig.ts`): 상대에게 기댄 쪽의 뒷머리를 머리 뒤로 숨긴다.
- `ARM_REACH`(`rig.ts`): 팔을 늘이는 기본 한도 1.12배다. 손을 머리 옆으로 올리는 동작만 `RAISED_REACH`로 1.5배까지 늘인다.
