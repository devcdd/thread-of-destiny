import { useEffect, useId, useMemo, useState, type CSSProperties } from "react";
import type { TGiftKind } from "@/features/gifts/api";
import { scopeSvgIds } from "@/shared/lib/svgIds";
import { cx } from "@/shared/ui/ui";

// 그림은 4프레임 애니메이션이 든 SVG다. still/은 캘린더 칸처럼 작고 많이 늘어놓는 자리에 쓰는 정지 그림(작은 크기용 첫 프레임)이다.
// 처음 쓸 때 파일별로 따로 받아서 첫 화면 번들을 키우지 않는다.
const loaders = import.meta.glob<string>("/src/assets/gifts/**/*.svg", { query: "?raw", import: "default" });
const cache = new Map<string, string>();

/**
 * 선물 그림. 인라인으로 넣어야 선이 다크 모드(--color-ink)를 따르고 포장지와 리본이 accent 색으로 물든다.
 * small은 48px 이하용 그림이고, still은 움직이지 않는 작은 그림이다. 크기는 className으로 정한다
 */
export const GiftArt = ({
  kind,
  small = false,
  still = false,
  accent,
  className,
}: {
  kind: TGiftKind;
  small?: boolean;
  still?: boolean;
  accent?: string;
  className?: string;
}) => {
  const path = still ? `/src/assets/gifts/still/${kind}.svg` : `/src/assets/gifts/${kind}${small ? "-sm" : ""}.svg`;
  const [svg, setSvg] = useState(() => cache.get(path));
  // useId가 주는 값에는 url(#...)에 쓸 수 없는 글자가 섞여 있어서 글자와 숫자만 남긴다.
  const scope = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const html = useMemo(() => (svg ? scopeSvgIds(svg, scope) : undefined), [svg, scope]);
  useEffect(() => {
    const cached = cache.get(path);
    if (cached) {
      setSvg(cached);
      return;
    }
    let isAlive = true;
    void loaders[path]?.().then(text => {
      cache.set(path, text);
      if (isAlive) setSvg(text);
    });
    return () => {
      isAlive = false;
    };
  }, [path]);
  return (
    <span
      aria-hidden
      className={cx("block shrink-0 [&>svg]:size-full", className)}
      style={accent ? ({ "--doodle-accent": accent } as CSSProperties) : undefined}
      // 저장소에 든 그림 파일만 넣는다.
      dangerouslySetInnerHTML={html ? { __html: html } : undefined}
    />
  );
};
