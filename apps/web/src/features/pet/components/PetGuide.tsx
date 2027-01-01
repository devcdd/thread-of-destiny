import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { haptic } from "@/shared/lib/haptics";
import { Button, ChevronIcon, cx, Modal, smoothScroll } from "@/shared/ui/ui";
import { FindBookIcon } from "./FindArt";
import { GardenIcon } from "./GardenIcons";
import { IconTab } from "./IconTab";
import { HoldIcon, MapIcon, MeetIcon, MinigameIcon } from "./MeetIcons";
import { CameraIcon, CareIcon, FaceIcon, HouseIcon, PatIcon, RiceBallIcon, RoomIcon, ShopIcon, TaskIcon } from "./PetIcons";

type TIcon = ComponentType<{ className?: string }>;

interface ITip {
  icon: TIcon;
  plate: string;
  title: string;
  text: string;
}

const careTipsOf = (partnerName: string): ITip[] => [
  { icon: PatIcon, plate: "#f3a6b8", title: "캐릭터와 놀기", text: "누르거나 머리를 문지르면 쓰다듬어요. 볼을 잡아당기거나, 집어 들었다가 놓거나, 던지며 놀 수도 있어요." },
  { icon: HouseIcon, plate: "#a8ddd0", title: "방에서 놀기", text: "방바닥을 누르면 캐릭터가 걸어오고, 가구를 누르면 가구마다 다르게 움직여요. 벽이나 바닥을 옆으로 끌면 방을 둘러봐요. 꾸미기 안의 구경하기를 누르면 방 전체가 보이고, 두 번 치면 캐릭터를 가까이에서 봐요." },
  { icon: RiceBallIcon, plate: "#f5a55a", title: "돌보기와 애정 레벨", text: "아래의 먹이기, 재우기, 놀아주기로 배부름, 기운, 기분을 채워요. 버튼을 두른 고리가 지금 게이지예요. 채운 만큼 애정 경험치가 쌓이고, 레벨이 오를 때마다 실타래를 받아요. 가득 찬 게이지는 더 채워도 쌓이지 않아요. 게이지는 시간이 지나면 조금씩 줄어요." },
  { icon: TaskIcon, plate: "#f6cf5f", title: "오늘의 할 일", text: "오른쪽의 수첩을 누르면 날마다 세 가지가 나오는 할 일이 있어요. 해내면 바로 실타래를 받고, 셋을 다 하면 더 받아요." },
  { icon: ShopIcon, plate: "#8fb4e3", title: "꾸미기", text: `오른쪽의 꾸미기를 누르고 외형과 집 꾸미기에서 ${partnerName}님 캐릭터의 옷과 키, 방을 꾸며 줘요. 상점에서는 받은 실타래로 새 옷과 가구를 사요.` },
  { icon: FaceIcon, plate: "#b9a4e6", title: "내 캐릭터", text: `오른쪽 위 '나'를 누르면 ${partnerName}님이 키우는 내 캐릭터를 볼 수 있어요. 내 캐릭터는 ${partnerName}님만 돌보고 꾸밀 수 있어요.` },
];

const meetTipsOf = (partnerName: string): ITip[] => [
  { icon: MapIcon, plate: "#a8ddd0", title: "여러 곳 다니기", text: "오른쪽의 만나기를 누르면 내 캐릭터로 걸어 다녀요. 화면 아무 데나 누른 채 끌면 그쪽으로 걷고, 톡 누르면 그 자리로 가요. 길목을 따라 걷거나, 왼쪽 위의 장소 이름을 눌러 동네, 공원, 바닷가 같은 곳으로 가요." },
  { icon: HoldIcon, plate: "#f3a6b8", title: "둘이 놀기", text: `${partnerName}님 캐릭터에게 다가가면 같이 하기가 생겨서 손을 잡거나 안아 줄 수 있어요. ${partnerName}님이 없으면 부르기를 눌러 불러요. 말하기로 한 말은 대화에 남아서 나중에 들어와도 봐요.` },
  { icon: MinigameIcon, plate: "#f5a55a", title: "미니게임", text: `${partnerName}님 캐릭터에게 다가가서 같이 하기를 누르면 가위바위보, 이심전심, 카드 뒤집기, 오목, 사목을 할 수 있어요. ${partnerName}님이 만나기에 없어도 ${partnerName}님 캐릭터와 할 수 있어요.` },
  { icon: FindBookIcon, plate: "#8fb4e3", title: "줍도감", text: "조개를 줍고, 꽃을 구경하고, 망원경을 보면서 찾은 것을 둘이 같이 모아요. 장소마다 찾을 것이 달라요. 처음 찾으면 실타래를 받아요. 오른쪽 위의 책을 누르면 찾은 것과 찾는 방법이 보여요." },
  { icon: GardenIcon, plate: "#f6cf5f", title: "텃밭", text: "목장의 텃밭에 하루에 한 번씩 물을 줘서 둘이 같이 키워요. 같은 날 둘 다 주면 더 많이 자라고, 다 자란 것을 거두면 둘 다 실타래를 받아요." },
  { icon: CameraIcon, plate: "#a8ddd0", title: "사진첩", text: "오른쪽 위의 카메라를 누르면 지금 모습을 사진으로 찍어요. 남긴 사진은 사진첩에 모여서 둘만 봐요." },
  { icon: RoomIcon, plate: "#b9a4e6", title: "우리 방", text: "둘이 함께 꾸미는 방이에요. 꾸미기를 누르고 가구를 끌어서 아무 데나 놓아요. 둘이 가진 가구를 모두 쓸 수 있어요." },
];

const TABS: { label: string; icon: TIcon; tipsOf: (partnerName: string) => ITip[] }[] = [
  { label: "돌보기", icon: CareIcon, tipsOf: careTipsOf },
  { label: "만나기", icon: MeetIcon, tipsOf: meetTipsOf },
];

/** 레벨 창과 오늘의 할 일에서 여는 놀이 방법. 돌보기 화면에서 하는 것과 만나기에서 하는 것을 나눠 알려 준다. 손짓은 캐릭터가 하루에 하나씩 말로도 알려 준다(petHints.ts) */
export const PetGuide = ({ partnerName, onClose }: { partnerName: string; onClose: () => void }) => {
  const [tab, setTab] = useState(TABS[0]!);
  const [openTitle, setOpenTitle] = useState<string>();
  return (
    <Modal label="놀이 방법" title="연인 키우기는 이렇게 해요" onClose={onClose}>
      <div role="tablist" aria-label="어디에서 하는 놀이인지" className="mb-3 flex gap-2">
        {TABS.map(item => (
          <IconTab
            key={item.label}
            label={item.label}
            isOn={item === tab}
            onClick={() => {
              haptic("selection");
              setTab(item);
              setOpenTitle(undefined);
            }}
          >
            <item.icon className="size-7" />
          </IconTab>
        ))}
      </div>
      <ul className="space-y-2">
        {tab.tipsOf(partnerName).map(({ icon: Icon, plate, title, text }) => {
          const isOpen = openTitle === title;
          return (
            <li key={title} className="game-tile game-corner">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  haptic("selection");
                  setOpenTitle(isOpen ? undefined : title);
                }}
                className="flex w-full items-center gap-3 py-1.5 pr-2.5 pl-2 text-left active:opacity-60"
              >
                <span className="game-plate flex size-11 shrink-0 items-center justify-center" style={{ "--plate": plate } as CSSProperties}>
                  <Icon className="size-8" />
                </span>
                <span className="min-w-0 flex-1 text-[0.95rem] font-bold break-keep">{title}</span>
                <span aria-hidden className={cx("flex text-muted transition-transform", isOpen ? "-rotate-90" : "rotate-90")}>
                  <ChevronIcon direction="right" />
                </span>
              </button>
              {isOpen && <TipText>{text}</TipText>}
            </li>
          );
        })}
      </ul>
      <Button variant="primary" onClick={onClose} className="mt-4 h-12 w-full">
        알겠어요
      </Button>
    </Modal>
  );
};

/** 펼친 설명. 아래쪽 것을 펼치면 창 밖에 나와서, 다 보이는 데까지 밀어 올린다 */
const TipText = ({ children }: { children: string }) => {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => ref.current?.scrollIntoView({ block: "nearest", behavior: smoothScroll() }), []);
  return (
    <p ref={ref} className="scroll-mb-4 px-3.5 pt-0.5 pb-3 text-[0.88rem] leading-relaxed break-keep text-muted motion-safe:animate-[fade-in_180ms_ease-out]">
      {children}
    </p>
  );
};
