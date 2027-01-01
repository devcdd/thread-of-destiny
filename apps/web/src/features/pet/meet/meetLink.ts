import { leaveMeet, postMeet } from "@/features/pet/api";
import { onMeetBeat } from "./meetBus";
import type { TMeetStage } from "./meetStage";
import { createMeetSync } from "./meetSync";

const TICK_MS = 60;

/**
 * 만나기 화면을 상대와 잇는다. 화면이 보이는 동안만 열어 두고, close를 부르면 상대 화면에서 내 캐릭터가 집으로 돌아간다.
 * push는 상대에게 알릴 한 일을 싣고, flush는 다음 박자를 기다리지 않고 올린다. onGame은 미니게임의 판을 받는다
 */
export const openMeetLink = (stage: Pick<TMeetStage, "state" | "remote" | "letGo">, onGame: (raw: unknown) => void) => {
  // 상대 화면은 내가 나간 것으로 보고 손을 놓았다. 아직 모르는 화면도 있어서 놓았다고 알린다.
  const onLapse = () => {
    stage.letGo();
    sync.push({ k: "link", on: 0 });
  };
  const sync = createMeetSync({ post: postMeet, state: stage.state, onPartner: stage.remote, onGame, onLapse });
  const stopListening = onMeetBeat(sync.receive);
  const timer = setInterval(sync.tick, TICK_MS);
  sync.flush();
  return {
    push: sync.push,
    flush: sync.flush,
    close() {
      clearInterval(timer);
      stopListening();
      sync.stop();
      leaveMeet().catch(() => undefined);
    },
  };
};

export type TMeetLink = ReturnType<typeof openMeetLink>;
