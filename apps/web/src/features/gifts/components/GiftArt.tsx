import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { TGiftKind } from "@/features/gifts/api";
import { scopeSvgIds } from "@/shared/lib/svgIds";
import { cx } from "@/shared/ui/ui";

type TBaker = typeof import("@/features/gifts/giftBaker");

// 처음 쓸 때 파일별로 따로 받아서 첫 화면 번들을 키우지 않는다.
const loaders = import.meta.glob<string>("/src/assets/gifts/*.svg", { query: "?raw", import: "default" });
const cache = new Map<string, string>();
/** 굽는 코드는 캔버스 그림을 쓰는 화면끼리 나눠 갖는 덩어리라 첫 화면에 넣지 않고 처음 그릴 때 받는다 */
let baker: TBaker | undefined;

const DEFAULT_ACCENT = "#e27e73";
const HEX = /^#[0-9a-f]{6}$/i;

/** 선물 그림. SVG를 볼록하게 구워 보여 주고 포장지와 리본은 accent 색으로 물들인다. still은 움직이지 않는 그림이다. 크기는 className으로 정한다 */
export const GiftArt = ({ kind, still = false, accent, className }: { kind: TGiftKind; still?: boolean; accent?: string; className?: string }) => {
  const path = `/src/assets/gifts/${kind}.svg`;
  const hostRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [svg, setSvg] = useState(() => cache.get(path));
  const [icon, setIcon] = useState<HTMLCanvasElement>();
  const [isFlat, setIsFlat] = useState(false);
  const color = accent && HEX.test(accent) ? accent : DEFAULT_ACCENT;
  // useId가 주는 값에는 url(#...)에 쓸 수 없는 글자가 섞여 있어서 글자와 숫자만 남긴다.
  const scope = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const html = useMemo(() => (svg && isFlat ? scopeSvgIds(svg, scope) : undefined), [svg, isFlat, scope]);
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
  useLayoutEffect(() => {
    if (!svg) return;
    let isGone = false;
    let stop: (() => void) | void;
    const begin = () => {
      stop = baker?.bakeGift(kind, svg, color, hostRef.current?.clientWidth ?? 0, made => {
        if (!isGone) setIcon(made);
      });
    };
    if (baker) begin();
    else
      import("@/features/gifts/giftBaker").then(
        loaded => {
          baker = loaded;
          if (!isGone) begin();
        },
        () => {
          if (!isGone) setIsFlat(true);
        },
      );
    return () => {
      isGone = true;
      stop?.();
    };
  }, [kind, svg, color]);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !icon) return;
    canvas.width = icon.width;
    canvas.height = icon.height;
    canvas.getContext("2d")?.drawImage(icon, 0, 0);
  }, [icon]);
  const swing = !still && "motion-safe:gift-sway";
  if (html)
    return (
      <span
        aria-hidden
        className={cx("block shrink-0 [&>svg]:size-full", swing, className)}
        style={{ "--doodle-accent": color } as CSSProperties}
        // 저장소에 든 그림 파일만 넣는다.
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  return (
    <span ref={hostRef} aria-hidden className={cx("block shrink-0", swing, className)}>
      {icon && <canvas ref={canvasRef} className="size-full" />}
    </span>
  );
};
