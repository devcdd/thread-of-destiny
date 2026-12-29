import { navigate, type TSettingsFocus } from "@/app/router";
import type { IUser } from "@/shared/api/types";
import { haptic } from "@/shared/lib/haptics";
import { ChevronIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { LiveShareSetting } from "./LiveShareSetting";
import { LocationSetting } from "./LocationSetting";
import { Row, rowIdOf, SettingsCard, SettingsScreen, useSettingsBack, useSettingsFocus } from "./SettingsLayout";

export const LocationSettings = ({
  focus,
  partner,
  label,
  partnerLabel,
  hasMap,
  distanceKm,
}: {
  focus?: TSettingsFocus;
  partner: IUser;
  /** 내 위치와 상대 위치의 이름. 등록하지 않았으면 없다 */
  label?: string;
  partnerLabel?: string;
  /** 지도에 찍을 위치가 있고 이 빌드가 지도를 쓸 수 있는지 */
  hasMap: boolean;
  /** 두 사람 모두 위치를 등록했을 때만 있다 */
  distanceKm?: number | null;
}) => {
  const goBack = useSettingsBack(focus);
  useSettingsFocus(focus);
  return (
    <SettingsScreen title="내 위치" onBack={goBack}>
      <SettingsCard>
        <Row
          id={rowIdOf("location")}
          label="등록한 위치"
          action={
            hasMap && (
              <button
                type="button"
                onClick={() => {
                  haptic("selection");
                  navigate("/settings/map");
                }}
                className={cx("-my-2 flex items-center rounded-full py-2 pl-2 text-[0.85rem] font-bold text-thread active:opacity-60", TAP_AREA_Y)}
              >
                지도 보기
                <ChevronIcon direction="right" />
              </button>
            )
          }
        >
          <LocationSetting
            label={label}
            partnerLabel={partnerLabel}
            distanceKm={distanceKm}
            partnerName={partner.nickname}
          />
        </Row>
      </SettingsCard>
      <SettingsCard>
        <Row>
          <LiveShareSetting partner={partner} />
        </Row>
      </SettingsCard>
    </SettingsScreen>
  );
};
