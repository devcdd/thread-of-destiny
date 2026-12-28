import { useState, type ComponentProps } from "react";
import { useChatSize } from "@/features/chat/chatSize";
import { updateWorkMode, useWorkMode } from "@/features/chat/workMode";
import { ChatPage } from "./ChatPage";
import { ChatSettings } from "./ChatSettings";
import { WorkChat } from "./WorkChat";
import { WorkEventsDialog } from "./WorkEventsDialog";

/** 소곤소곤 탭의 첫 화면. 업무모드를 켰으면 채팅 대신 업무용 달력처럼 보이는 화면을 연다. 설정 시트는 업무모드를 켜고 꺼도 닫히지 않게 두 화면 밖에 둔다 */
export const ChatScreen = (props: Omit<ComponentProps<typeof ChatPage>, "size" | "isSettingsOpen" | "onOpenSettings">) => {
  const work = useWorkMode();
  const [size, setSize] = useChatSize();
  const [opened, setOpened] = useState<"settings" | "events">();
  const settings = { isSettingsOpen: opened !== undefined, onOpenSettings: () => setOpened("settings") };
  return (
    <div className={work.isOn ? "work-mode" : undefined}>
      {work.isOn ? <WorkChat me={props.me} work={work} scale={size.scale} {...settings} /> : <ChatPage {...props} size={size} {...settings} />}
      {opened === "settings" && (
        <ChatSettings
          size={size.id}
          onSizeChange={setSize}
          onEditEvents={() => setOpened("events")}
          // 시트에서 일정 창을 열었으면, 시트가 다 내려갔다는 알림이 그 창을 닫지 않게 한다.
          onClose={() => setOpened(current => (current === "settings" ? undefined : current))}
        />
      )}
      {opened === "events" && <WorkEventsDialog events={work.events} onSave={events => updateWorkMode({ events })} onClose={() => setOpened(undefined)} />}
    </div>
  );
};
