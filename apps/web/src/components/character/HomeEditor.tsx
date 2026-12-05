import type { ReactNode } from "react";
import { cx } from "../ui";
import { FLOORS, FURNITURE_LABELS, PATTERNS, WALLS, type IHome } from "./home";
import { CLOTH_COLORS } from "./options";
import { LockIcon } from "./PetIcons";

/**
 * 방 꾸미기 고르개. 미리 보기는 화면 위쪽 방이 맡고, 저장은 부르는 쪽이 한다.
 * 가구는 canPlace가 false면 자물쇠를 달고 놓지 못하게 막는다
 */
export const HomeEditor = ({ home, onChange, canPlace }: { home: IHome; onChange: (home: IHome) => void; canPlace: (name: string) => boolean }) => {
  const set = (patch: Partial<IHome>) => onChange({ ...home, ...patch });
  const toggle = (name: string) =>
    set({ furniture: home.furniture.includes(name) ? home.furniture.filter(item => item !== name) : [...home.furniture, name] });

  return (
    <>
      <Field label="벽지 색">
        <div className="flex flex-wrap gap-2">
          {Object.entries(WALLS).map(([key, { label, color }]) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-pressed={home.wall === key}
              onClick={() => set({ wall: key as IHome["wall"] })}
              className={cx("size-8 rounded-full border border-ink/20 active:opacity-60", home.wall === key && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
              style={{ background: color }}
            />
          ))}
        </div>
      </Field>
      <Field label="벽지 무늬">
        <Chips options={PATTERNS} value={home.pattern} onPick={key => set({ pattern: key as IHome["pattern"] })} />
      </Field>
      <Field label="바닥">
        <Chips
          options={Object.fromEntries(Object.entries(FLOORS).map(([key, { label }]) => [key, label]))}
          value={home.floor}
          onPick={key => set({ floor: key as IHome["floor"] })}
        />
      </Field>
      <Field label="커튼 색">
        <div className="flex flex-wrap gap-2">
          {CLOTH_COLORS.map(color => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={home.curtain === color}
              onClick={() => set({ curtain: color })}
              className={cx("size-7 rounded-full border border-ink/20 active:opacity-60", home.curtain === color && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
              style={{ background: color }}
            />
          ))}
        </div>
      </Field>
      <Field label="가구">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(FURNITURE_LABELS).map(([name, label]) => {
            const locked = !canPlace(name);
            const on = home.furniture.includes(name);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                disabled={locked}
                onClick={() => toggle(name)}
                className={cx(CHIP, "inline-flex items-center gap-1", on ? CHIP_ON : CHIP_OFF, locked && "border-dashed text-muted")}
              >
                {locked && <LockIcon />}
                {label}
              </button>
            );
          })}
        </div>
      </Field>
    </>
  );
};

const CHIP = "rounded-full border px-3 py-1 text-[0.85rem] active:opacity-60";
const CHIP_ON = "border-ink bg-ink font-bold text-paper";
const CHIP_OFF = "border-line text-ink hover:border-ink/30";

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="mt-3 first:mt-0">
    <p className="mb-1.5 px-0.5 text-[0.8rem] text-muted">{label}</p>
    {children}
  </div>
);

const Chips = ({ options, value, onPick }: { options: Record<string, string>; value: string; onPick: (key: string) => void }) => (
  <div className="flex flex-wrap gap-1.5">
    {Object.entries(options).map(([key, label]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onPick(key)} className={cx(CHIP, value === key ? CHIP_ON : CHIP_OFF)}>
        {label}
      </button>
    ))}
  </div>
);
