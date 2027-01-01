import { useEffect, useState } from "react";
import type { TView } from "./crops";
import type { ICharacterSpec } from "./parts.js";

/** view 자리를 구운 PNG 주소. 다 굽기 전에는 undefined다. view는 crops.ts의 상수처럼 늘 같은 배열이어야 하고, width는 그림의 화소 폭이다 */
export const usePortraitImage = (spec: ICharacterSpec | undefined, view: TView, width: number) => {
  const look = spec && JSON.stringify({ ...spec, name: "" });
  const [baked, setBaked] = useState<{ look: string; url: string }>();
  useEffect(() => {
    if (!look) return;
    let isGone = false;
    void import("./portraitMount")
      .then(({ portraitImage }) => portraitImage(JSON.parse(look) as ICharacterSpec, view, width))
      .then(url => {
        if (!isGone) setBaked({ look, url });
      })
      // 굽지 못하면 부르는 쪽이 선으로 그린 캐릭터를 그대로 쓴다.
      .catch(() => undefined);
    return () => {
      isGone = true;
    };
  }, [look, view, width]);
  return baked?.look === look ? baked?.url : undefined;
};
