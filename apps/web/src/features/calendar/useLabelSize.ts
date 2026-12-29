import { useLayoutEffect, useState } from "react";
import { nativeApp } from "@/shared/lib/nativeApp";
import { findLabelSize, saveLabelSize, savedLabelSize, type TLabelSize } from "./labelSize";

export const useLabelSize = () => {
  const [size, setSize] = useState(savedLabelSize);
  // 기준 크기가 html에 있어서 배율도 html에 넣어야 곱해진다. 처음 그릴 때 크기가 튀지 않게 화면에 나오기 전에 넣는다.
  useLayoutEffect(() => document.documentElement.style.setProperty("--calendar-label-scale", String(size.scale)), [size]);
  const pick = (id: TLabelSize) => {
    const next = findLabelSize(id);
    saveLabelSize(id);
    setSize(next);
    void nativeApp.setWidgetLabelScale(next.scale).catch(() => undefined);
  };
  return [size.id, pick] as const;
};
