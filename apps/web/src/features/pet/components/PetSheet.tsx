import type { ReactNode } from "react";

/** 방 아래를 채우는 시트. 안에 화면 전체를 덮는 팝업이 있어서 fixed의 기준이 바뀌는 transform이나 z-index를 주지 않는다 */
export const PetSheet = ({ children }: { children: ReactNode }) => (
  <div className="absolute inset-x-0 top-[calc(var(--room)-0.875rem)] bottom-0 flex flex-col rounded-t-3xl bg-paper shadow-[inset_0_2px_0_rgb(255_255_255/0.75),0_-5px_16px_rgb(58_34_24/0.22)] dark:shadow-[inset_0_2px_0_rgb(255_255_255/0.1),0_-5px_16px_rgb(0_0_0/0.4)]">
    {children}
  </div>
);
