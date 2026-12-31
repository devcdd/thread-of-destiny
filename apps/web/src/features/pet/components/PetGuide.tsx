import type { ComponentType, CSSProperties } from "react";
import { Button, Modal } from "@/shared/ui/ui";
import { AffectionIcon, FaceIcon, HouseIcon, PatIcon, RiceBallIcon, ShopIcon } from "./PetIcons";

interface ITip {
  icon: ComponentType<{ className?: string }>;
  plate: string;
  title: string;
  text: string;
}

const tipsOf = (partnerName: string): ITip[] => [
  { icon: PatIcon, plate: "#f3a6b8", title: "캐릭터와 놀기", text: "누르거나 머리를 문지르면 쓰다듬어요. 볼을 잡아당기거나, 집어 들었다가 놓거나, 던지며 놀 수도 있어요." },
  { icon: HouseIcon, plate: "#a8ddd0", title: "방에서 놀기", text: "방바닥을 누르면 캐릭터가 걸어오고, 가구를 누르면 가구마다 다르게 움직여요. 벽이나 바닥을 옆으로 끌면 방을 둘러봐요. 카메라를 누르면 방 전체가 보이고, 두 번 치면 캐릭터를 가까이에서 봐요." },
  { icon: RiceBallIcon, plate: "#f5a55a", title: "돌보기", text: "아래 버튼으로 배부름, 기운, 기분 게이지를 채워요. 게이지는 시간이 지나면 조금씩 줄어요." },
  { icon: AffectionIcon, plate: "#f6cf5f", title: "애정 레벨", text: "게이지를 채운 만큼 애정 경험치가 쌓여서 레벨이 올라요. 레벨마다 실타래 보상을 받아요." },
  { icon: ShopIcon, plate: "#8fb4e3", title: "꾸미기", text: `왼쪽의 외형과 집 꾸미기에서 ${partnerName}님 캐릭터의 옷과 방을 꾸며 줘요. 상점에서는 받은 실타래로 새 옷과 가구를 사요.` },
  { icon: FaceIcon, plate: "#b9a4e6", title: "내 캐릭터", text: `오른쪽 위 '나'를 누르면 ${partnerName}님이 키우는 내 캐릭터를 볼 수 있어요. 내 캐릭터는 ${partnerName}님만 돌보고 꾸밀 수 있어요.` },
];

/** 레벨 팝업에서 여는 놀이 방법. 돌보기와 게이지, 애정 레벨과 보상이 어떻게 이어지는지 알려 준다. 손짓은 캐릭터가 하루에 하나씩 말로도 알려 준다(petHints.ts) */
export const PetGuide = ({ partnerName, onClose }: { partnerName: string; onClose: () => void }) => (
  <Modal label="놀이 방법" title="연인 키우기는 이렇게 해요" onClose={onClose}>
    <ul className="space-y-2">
      {tipsOf(partnerName).map(({ icon: Icon, plate, title, text }) => (
        <li key={title} className="game-tile flex items-start gap-3 rounded-2xl px-3 py-2.5">
          <span className="game-plate flex size-12 shrink-0 items-center justify-center" style={{ "--plate": plate } as CSSProperties}>
            <Icon className="size-9" />
          </span>
          <span className="min-w-0 flex-1 break-keep">
            <span className="block text-[0.95rem] font-bold">{title}</span>
            <span className="mt-0.5 block text-[0.85rem] leading-snug text-muted">{text}</span>
          </span>
        </li>
      ))}
    </ul>
    <Button variant="primary" onClick={onClose} className="mt-5 h-12 w-full">
      알겠어요
    </Button>
  </Modal>
);
