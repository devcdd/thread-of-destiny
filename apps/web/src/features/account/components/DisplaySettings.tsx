import { useState } from "react";
import { HAND_FONTS, TEXT_SIZES, type TTextSize } from "@/shared/lib/fonts";
import { canUseGpu, setGpuMode, useGpuMode } from "@/shared/lib/gpuMode";
import { haptic } from "@/shared/lib/haptics";
import { THEME_OPTIONS, type TFont, type TTheme } from "@/shared/lib/settings";
import { Toggle } from "@/shared/ui/Toggle";
import { cx, Segmented, TAP_AREA_Y } from "@/shared/ui/ui";
import { Row, SettingsCard, SettingsScreen, useSettingsBack } from "./SettingsLayout";

export interface IDisplaySettingsProps {
  font: TFont;
  onFontChange: (font: TFont) => void;
  handFontId: string;
  onHandFontChange: (id: string) => void;
  textSize: TTextSize;
  onTextSizeChange: (size: TTextSize) => void;
  theme: TTheme;
  onThemeChange: (theme: TTheme) => void;
}

export const DisplaySettings = ({ font, onFontChange, handFontId, onHandFontChange, textSize, onTextSizeChange, theme, onThemeChange }: IDisplaySettingsProps) => {
  const goBack = useSettingsBack();
  return (
    <SettingsScreen title="화면" onBack={goBack}>
      <SettingsCard>
        <Row label="화면 모드">
          <Segmented options={THEME_OPTIONS} value={theme} onChange={onThemeChange} />
        </Row>
        <Row label="글꼴">
          <div className="relative">
            <select
              aria-label="글꼴"
              value={font === "sans" ? "sans" : handFontId}
              onChange={event => {
                const id = event.target.value;
                if (id === "sans") return onFontChange("sans");
                onHandFontChange(id);
                onFontChange("hand");
              }}
              className="block h-12 w-full appearance-none rounded-xl border border-line bg-card pr-10 pl-4 text-ink outline-none focus:border-ink/40"
            >
              <optgroup label="손글씨">
                {HAND_FONTS.map(({ id, label }) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="기본">
                <option value="sans">프리텐다드</option>
              </optgroup>
            </select>
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 fill-none stroke-muted stroke-2"
            >
              <path d="M6 9.5l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </Row>
        <Row label="글자 크기">
          {/* Segmented는 버튼마다 최소 폭이 있어서 네 개를 두면 큰 글자에서 카드 밖으로 넘친다. 칸 폭을 넷으로 나눠 쓴다. */}
          <div className="grid grid-cols-4 rounded-full border border-line bg-paper p-0.5">
            {TEXT_SIZES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === textSize}
                onClick={() => onTextSizeChange(id)}
                className={cx(
                  "flex min-h-8 min-w-0 items-center justify-center rounded-full px-1 py-1 text-center text-[0.85rem] leading-tight break-keep transition-colors",
                  TAP_AREA_Y,
                  id === textSize ? "bg-ink text-paper" : "text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[0.8rem] text-muted">이 기기의 모든 화면에서 글자와 버튼이 같이 커지거나 작아져요.</p>
        </Row>
        <GpuModeRow />
      </SettingsCard>
    </SettingsScreen>
  );
};

/** 테스트 중인 기능이라 처음에는 꺼져 있다 */
const GpuModeRow = () => {
  const isOn = useGpuMode();
  const [isSupported] = useState(canUseGpu);
  return (
    <Row>
      <Toggle
        label="GPU 모드"
        hint={isSupported ? "연인 키우기를 더 입체감 있게 그려요. 아직 테스트 중이고, 배터리를 더 쓸 수 있어요." : "이 기기에서는 GPU 모드를 쓸 수 없어요."}
        checked={isOn && isSupported}
        disabled={!isSupported}
        onChange={() => {
          haptic("selection");
          setGpuMode(!isOn);
        }}
      />
    </Row>
  );
};
