import { useEffect, useRef, useState } from "react";
import { usePet } from "@/features/pet/queries";
import { syncWidgetSession } from "@/features/widget/widget";

/** 앱 안에서 늘 떠 있으면서 홈 화면 위젯이 쓸 토큰과 캐릭터 그림을 앱에 넘긴다. 화면에는 아무것도 그리지 않는다 */
export const WidgetSync = ({ userId, isLinked }: { userId: string; isLinked: boolean }) => {
  // 앱이 가진 그림의 key. 위젯을 모르는 앱이면 undefined로 남아서 아래 일을 하지 않는다.
  const [nativeKey, setNativeKey] = useState<string>();
  const sentKeyRef = useRef<string>(undefined);

  useEffect(() => {
    let isStale = false;
    void syncWidgetSession(userId)
      .then(key => {
        if (isStale) return;
        sentKeyRef.current = key;
        setNativeKey(key);
      })
      .catch(() => undefined);
    return () => {
      isStale = true;
    };
  }, [userId]);

  const { data: pet } = usePet({ enabled: isLinked && nativeKey !== undefined });

  useEffect(() => {
    if (!pet || nativeKey === undefined) return;
    // 그림을 만드는 코드는 서버용 React 렌더러를 끌고 와서 앱 안에서만 따로 받는다.
    void import("./widgetAssets")
      .then(async ({ widgetAssetsKey, sendWidgetAssets }) => {
        const key = widgetAssetsKey(pet);
        if (key === sentKeyRef.current) return;
        sentKeyRef.current = key;
        await sendWidgetAssets(pet, key);
      })
      .catch(() => {
        // 다음에 캐릭터가 바뀌거나 앱을 다시 열 때 다시 보낸다.
        sentKeyRef.current = undefined;
      });
  }, [pet, nativeKey]);

  return null;
};
