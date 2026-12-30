import { useEffect, useState } from "react";
import type { ICharacterSpec } from "./parts.js";

const WHOLE = [-10, -44, 220, 264];

/** 온몸을 구운 PNG 주소. 다 굽기 전에는 undefined다. width는 그림의 화소 폭이다 */
export const usePortraitImage = (spec: ICharacterSpec | undefined, width: number) => {
  const look = spec && JSON.stringify({ ...spec, name: "" });
  const [baked, setBaked] = useState<{ look: string; url: string }>();
  useEffect(() => {
    if (!look) return;
    let isGone = false;
    void import("./portraitMount")
      .then(({ portraitImage }) => portraitImage(JSON.parse(look) as ICharacterSpec, WHOLE, width))
      .then(url => {
        if (!isGone) setBaked({ look, url });
      })
      // 굽지 못하면 부르는 쪽이 선으로 그린 캐릭터를 그대로 쓴다.
      .catch(() => undefined);
    return () => {
      isGone = true;
    };
  }, [look, width]);
  return baked?.look === look ? baked?.url : undefined;
};
