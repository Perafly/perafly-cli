"use client";

/*
 * Blok panelinin "Animasyon" sekmesi (../../core/motion.ts): üç görünüm.
 *
 *   liste       bloğun tetikleyicileri; her satır "Görününce · 0.8 sn" ve önizleme düğmesi, tıklayınca ayarları
 *   ekle        "+": altı tetikleyici türü (blokta olanlar kapalı), seçilenin hazır ayarları ve "Boş başla"
 *   ayarla      hazır ayarlar, tetikleyicideki hâl (görününce ve kaydırırken başlangıç, ötekilerde hedef) ve zamanlama
 *
 * Hangi görünümün açık olduğunu blok paneli tutar: alt görünümün geri oku yüzen panelin başlığındadır. Her değişiklik
 * bloğun tetikleyici listesinin tamamıdır (`motion` eylemi); hâlin bir değeri elle değişince hazır ayarın adı düşer.
 */
import { useState, type CSSProperties } from "react";
import { TRANSFORM_KEYS, TRANSFORM_RANGES, transformCss } from "../../core/look";
import {
  EASES,
  MOTION_LIMIT,
  MOTION_ON,
  MOTION_PRESETS,
  blankTrigger,
  easingCss,
  fromPreset,
  motionLabel,
  type Ease,
  type MotionOn,
  type MotionPreset,
  type MotionState,
  type MotionTrigger,
} from "../../core/motion";
import { Icon, type IconName } from "../icons";
import { TRANSFORM_LABELS } from "./LookDesign";
import { ActionRow, Button, DrillRow, Empty, Group, IconButton, Row, Segmented, SelectBox, Slider, Tooltip, cx } from "./ui";

export type MotionView = { kind: "list" } | { kind: "add" } | { kind: "edit"; on: MotionOn };

/** Hâli başlangıç olan tetikleyiciler: blok bu hâlden tasarımdaki hâline gelir. Ötekilerde hâl ulaşılan hedeftir */
const STARTS: ReadonlySet<MotionOn> = new Set(["appear", "scroll"]);

const KIND_ICONS: Readonly<Record<MotionOn, IconName>> = {
  appear: "eye",
  hover: "cursor",
  press: "focus",
  loop: "refresh",
  scroll: "arrow-down",
  follow: "drag",
};

/** Süre ve gecikmenin yazımı: "0.8 sn" */
const seconds = (value: number): string => `${Number(value.toFixed(2))} sn`;

/** Hazır ayar karosundaki küçük kare kaymayı bu oranda küçültür: 60 piksellik kayma karonun dışına taşmasın */
const DEMO_SHIFT = 0.25;

/** Karodaki küçük karenin canlandırması: hazır ayarın hâli, üzerine gelince oynar (hareketi azaltan sistemde durur) */
const demoStyle = (preset: MotionPreset): CSSProperties => {
  const state = preset.state;
  const scaled = { ...state, offsetX: (state.offsetX ?? 0) * DEMO_SHIFT, offsetY: (state.offsetY ?? 0) * DEMO_SHIFT };
  return {
    "--pfn-t": transformCss(scaled) || "none",
    "--pfn-o": (state.opacity ?? 100) / 100,
    "--pfn-ease": easingCss(preset.ease ?? "spring", preset.bounce ?? 0.1),
    "--pfn-d": `${Math.min(1.2, Math.max(0.4, preset.duration ?? 0.8))}s`,
  } as CSSProperties;
};

function PresetTile({ preset, applied, onClick }: { preset: MotionPreset; applied?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={cx("pfn-preset", STARTS.has(preset.on) ? "is-start" : "is-target")} aria-pressed={applied} style={demoStyle(preset)} onClick={onClick}>
      <span className="pfn-preset-stage" aria-hidden="true">
        <span className="pfn-preset-dot" />
      </span>
      <span className="pfn-preset-label">{preset.label}</span>
    </button>
  );
}

interface MotionProps {
  /** Bloğun tetikleyicileri */
  motion: readonly MotionTrigger[];
  onMotion: (next: MotionTrigger[]) => void;
  onView: (view: MotionView) => void;
  /** Tetikleyiciyi tuvalde bir kez oynatır; tuval bağlı değilse `null` */
  preview: ((trigger: MotionTrigger) => void) | null;
}

/** Tetikleyiciler listesi */
export function MotionList({ motion, onView, preview }: Omit<MotionProps, "onMotion">) {
  return (
    <Group
      title="Tetikleyiciler"
      action={<IconButton icon="plus" label={motion.length >= MOTION_LIMIT ? "Bütün tetikleyiciler eklendi" : "Tetikleyici ekle"} size="sm" tip="top" disabled={motion.length >= MOTION_LIMIT} onClick={() => onView({ kind: "add" })} />}
    >
      {motion.length ? (
        <ul className="pfn-triggers">
          {motion.map((trigger) => (
            <li key={trigger.on} className="pfn-trigger">
              <DrillRow
                label={motionLabel(trigger.on)}
                icon={KIND_ICONS[trigger.on]}
                value={
                  <span className="pfn-time">
                    <Icon name="timer" size={14} />
                    {seconds(trigger.duration)}
                  </span>
                }
                onClick={() => onView({ kind: "edit", on: trigger.on })}
              />
              <IconButton icon="play" label={`${motionLabel(trigger.on)}: önizle`} size="sm" tip="top" disabled={!preview} onClick={() => preview?.(trigger)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="pfn-empty">
          <Empty icon="sparkle" title="Başlamak için + düğmesine basın" text="Hazır bir ayar seçin ya da kendiniz ayarlayın" />
        </div>
      )}
    </Group>
  );
}

/** "+": tetikleyici türü ve hazır ayarı seçilir; seçilen eklenir ve ayarları açılır */
export function MotionAdd({ motion, onMotion, onView }: Omit<MotionProps, "preview">) {
  const used = new Set(motion.map((trigger) => trigger.on));
  const [picked, setPicked] = useState<MotionOn | null>(null);
  const kind = picked !== null && !used.has(picked) ? picked : MOTION_ON.find((item) => !used.has(item.on))?.on;
  if (!kind) return null;
  const add = (trigger: MotionTrigger) => {
    onMotion([...motion, trigger]);
    onView({ kind: "edit", on: trigger.on });
  };
  return (
    <>
      <Group title="Tetikleyici">
        <div className="pfn-kinds" role="group" aria-label="Tetikleyici türü">
          {MOTION_ON.map((item) => (
            <Tooltip key={item.on} label={used.has(item.on) ? `${item.hint} (blokta zaten var)` : item.hint} side="bottom">
              <button type="button" className="pfn-kind" aria-pressed={kind === item.on} disabled={used.has(item.on)} onClick={() => setPicked(item.on)}>
                <Icon name={KIND_ICONS[item.on]} size={20} />
                <span>{item.label}</span>
              </button>
            </Tooltip>
          ))}
        </div>
      </Group>
      <Group title="Hazır ayarlar">
        <div className="pfn-presets">
          {MOTION_PRESETS.filter((preset) => preset.on === kind).map((preset) => (
            <PresetTile key={preset.name} preset={preset} onClick={() => add(fromPreset(preset))} />
          ))}
        </div>
        <div className="pfn-blank">
          <Button variant="light" block icon="plus" onClick={() => add(blankTrigger(kind))}>
            Boş başla
          </Button>
        </div>
      </Group>
    </>
  );
}

type Part = "state" | "timing";

/** Bir tetikleyicinin ayarları */
export function MotionEdit({ trigger, motion, onMotion, onView, preview }: MotionProps & { trigger: MotionTrigger }) {
  const [part, setPart] = useState<Part>("state");
  const start = STARTS.has(trigger.on);
  const replace = (next: MotionTrigger) => onMotion(motion.map((item) => (item.on === trigger.on ? next : item)));
  const setState = (patch: MotionState) => {
    const next: MotionTrigger = { ...trigger, state: { ...trigger.state, ...patch } };
    // Elle değişen hâl artık hazır ayarın kendisi değildir
    delete next.preset;
    replace(next);
  };
  const ease = trigger.ease;
  return (
    <>
      <Group title="Hazır ayarlar">
        <div className="pfn-presets">
          {MOTION_PRESETS.filter((preset) => preset.on === trigger.on).map((preset) => (
            <PresetTile key={preset.name} preset={preset} applied={trigger.preset === preset.name} onClick={() => replace({ ...fromPreset(preset), delay: trigger.delay })} />
          ))}
        </div>
      </Group>
      <div className="pfn-part">
        <Segmented
          block
          label="Ayar"
          value={part}
          onChange={setPart}
          options={[
            { value: "state", label: start ? "Başlangıç" : "Hedef" },
            { value: "timing", label: "Zamanlama" },
          ]}
        />
      </div>
      {part === "state" ? (
        <div className="pfn-rows">
          <Row label="Opaklık">
            <Slider label="Opaklık" min={0} max={100} unit="%" value={trigger.state.opacity ?? 100} onChange={(value) => setState({ opacity: value })} />
          </Row>
          {TRANSFORM_KEYS.map((key) => {
            const range = TRANSFORM_RANGES[key];
            return (
              <Row key={key} label={TRANSFORM_LABELS[key]}>
                <Slider label={TRANSFORM_LABELS[key]} min={range.min} max={range.max} unit={range.unit} value={trigger.state[key] ?? range.neutral} onChange={(value) => setState({ [key]: value })} />
              </Row>
            );
          })}
          <p className="pfn-note">{start ? "Değerler tasarımdaki hâle göredir: blok bu hâlden başlar, tasarımdaki hâline gelir." : "Değerler tasarımdaki hâle göredir: blok tasarımdaki hâlinden bu hâle gider."}</p>
        </div>
      ) : (
        <div className="pfn-rows">
          <Row label="Eğri">
            <SelectBox<Ease> label="Eğri" value={ease} options={EASES.map((item) => ({ value: item.ease, label: item.label }))} onChange={(value) => replace({ ...trigger, ease: value })} />
          </Row>
          {ease === "spring" ? (
            <Row label="Esneklik" info="0: hedefe aşmadan yerleşir; arttıkça hedefi aşıp geri gelir.">
              <Slider label="Esneklik" min={0} max={1} step={0.05} value={trigger.bounce} onChange={(value) => replace({ ...trigger, bounce: value })} />
            </Row>
          ) : null}
          <Row label="Süre">
            <Slider label="Süre" min={0.1} max={20} step={0.1} unit=" sn" value={trigger.duration} onChange={(value) => replace({ ...trigger, duration: value })} />
          </Row>
          <Row label="Gecikme">
            <Slider label="Gecikme" min={0} max={10} step={0.1} unit=" sn" value={trigger.delay} onChange={(value) => replace({ ...trigger, delay: value })} />
          </Row>
        </div>
      )}
      <div className="pfn-actions">
        <Button variant="light" block icon="play" disabled={!preview} onClick={() => preview?.(trigger)}>
          Önizle
        </Button>
      </div>
      <ActionRow
        label="Tetikleyiciyi kaldır"
        icon="trash"
        tone="danger"
        onClick={() => {
          onMotion(motion.filter((item) => item.on !== trigger.on));
          onView({ kind: "list" });
        }}
      />
    </>
  );
}
