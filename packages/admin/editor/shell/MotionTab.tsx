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
  MOTION_LIMIT,
  blankTrigger,
  eases,
  easingCss,
  fromPreset,
  motionKinds,
  motionLabel,
  motionPresets,
  type Ease,
  type MotionOn,
  type MotionPreset,
  type MotionState,
  type MotionTrigger,
} from "../../core/motion";
import { Icon, type IconName } from "../icons";
import { TRANSFORM_LABELS } from "./LookDesign";
import { ActionRow, Button, DrillRow, Empty, Group, IconButton, Row, Segmented, SelectBox, Slider, Tooltip, cx } from "./ui";
import { UI_LANG } from "../lang";
import { texts } from "../../i18n";

const T = texts({
  tr: {
    seconds: (value: number) => `${value} sn`,
    secondsUnit: " sn",
    triggers: "Tetikleyiciler",
    allAdded: "Bütün tetikleyiciler eklendi",
    add: "Tetikleyici ekle",
    preview: (name: string) => `${name}: önizle`,
    empty: "Başlamak için + düğmesine basın",
    emptyText: "Hazır bir ayar seçin ya da kendiniz ayarlayın",
    trigger: "Tetikleyici",
    kind: "Tetikleyici türü",
    used: (hint: string) => `${hint} (blokta zaten var)`,
    presets: "Hazır ayarlar",
    blank: "Boş başla",
    part: "Ayar",
    start: "Başlangıç",
    target: "Hedef",
    timing: "Zamanlama",
    opacity: "Opaklık",
    startNote: "Değerler tasarımdaki hâle göredir: blok bu hâlden başlar, tasarımdaki hâline gelir.",
    targetNote: "Değerler tasarımdaki hâle göredir: blok tasarımdaki hâlinden bu hâle gider.",
    ease: "Eğri",
    bounce: "Esneklik",
    bounceInfo: "0: hedefe aşmadan yerleşir; arttıkça hedefi aşıp geri gelir.",
    duration: "Süre",
    delay: "Gecikme",
    play: "Önizle",
    remove: "Tetikleyiciyi kaldır",
  },
  en: {
    seconds: (value: number) => `${value} s`,
    secondsUnit: " s",
    triggers: "Triggers",
    allAdded: "All triggers added",
    add: "Add trigger",
    preview: (name: string) => `${name}: preview`,
    empty: "Press + to start",
    emptyText: "Pick a preset or set it up yourself",
    trigger: "Trigger",
    kind: "Trigger type",
    used: (hint: string) => `${hint} (already on this block)`,
    presets: "Presets",
    blank: "Start from scratch",
    part: "Setting",
    start: "Start",
    target: "Target",
    timing: "Timing",
    opacity: "Opacity",
    startNote: "Values are relative to the design: the block starts from this state and moves to its designed state.",
    targetNote: "Values are relative to the design: the block moves from its designed state to this one.",
    ease: "Curve",
    bounce: "Bounce",
    bounceInfo: "0: settles without overshooting; higher values overshoot the target and come back.",
    duration: "Duration",
    delay: "Delay",
    play: "Preview",
    remove: "Remove trigger",
  },
});

/** Tetikleyici türleri, hazır ayarlar ve eğrilerin seçenekleri, arayüzün dilinde */
const MOTION_ON = motionKinds(UI_LANG);
const MOTION_PRESETS = motionPresets(UI_LANG);
const EASE_OPTIONS = eases(UI_LANG).map((item) => ({ value: item.ease, label: item.label }));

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
const seconds = (value: number): string => T.seconds(Number(value.toFixed(2)));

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
      title={T.triggers}
      action={<IconButton icon="plus" label={motion.length >= MOTION_LIMIT ? T.allAdded : T.add} size="sm" tip="top" disabled={motion.length >= MOTION_LIMIT} onClick={() => onView({ kind: "add" })} />}
    >
      {motion.length ? (
        <ul className="pfn-triggers">
          {motion.map((trigger) => (
            <li key={trigger.on} className="pfn-trigger">
              <DrillRow
                label={motionLabel(trigger.on, UI_LANG)}
                icon={KIND_ICONS[trigger.on]}
                value={
                  <span className="pfn-time">
                    <Icon name="timer" size={14} />
                    {seconds(trigger.duration)}
                  </span>
                }
                onClick={() => onView({ kind: "edit", on: trigger.on })}
              />
              <IconButton icon="play" label={T.preview(motionLabel(trigger.on, UI_LANG))} size="sm" tip="top" disabled={!preview} onClick={() => preview?.(trigger)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="pfn-empty">
          <Empty icon="sparkle" title={T.empty} text={T.emptyText} />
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
      <Group title={T.trigger}>
        <div className="pfn-kinds" role="group" aria-label={T.kind}>
          {MOTION_ON.map((item) => (
            <Tooltip key={item.on} label={used.has(item.on) ? T.used(item.hint) : item.hint} side="bottom">
              <button type="button" className="pfn-kind" aria-pressed={kind === item.on} disabled={used.has(item.on)} onClick={() => setPicked(item.on)}>
                <Icon name={KIND_ICONS[item.on]} size={20} />
                <span>{item.label}</span>
              </button>
            </Tooltip>
          ))}
        </div>
      </Group>
      <Group title={T.presets}>
        <div className="pfn-presets">
          {MOTION_PRESETS.filter((preset) => preset.on === kind).map((preset) => (
            <PresetTile key={preset.name} preset={preset} onClick={() => add(fromPreset(preset))} />
          ))}
        </div>
        <div className="pfn-blank">
          <Button variant="light" block icon="plus" onClick={() => add(blankTrigger(kind))}>
            {T.blank}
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
      <Group title={T.presets}>
        <div className="pfn-presets">
          {MOTION_PRESETS.filter((preset) => preset.on === trigger.on).map((preset) => (
            <PresetTile key={preset.name} preset={preset} applied={trigger.preset === preset.name} onClick={() => replace({ ...fromPreset(preset), delay: trigger.delay })} />
          ))}
        </div>
      </Group>
      <div className="pfn-part">
        <Segmented
          block
          label={T.part}
          value={part}
          onChange={setPart}
          options={[
            { value: "state", label: start ? T.start : T.target },
            { value: "timing", label: T.timing },
          ]}
        />
      </div>
      {part === "state" ? (
        <div className="pfn-rows">
          <Row label={T.opacity}>
            <Slider label={T.opacity} min={0} max={100} unit="%" value={trigger.state.opacity ?? 100} onChange={(value) => setState({ opacity: value })} />
          </Row>
          {TRANSFORM_KEYS.map((key) => {
            const range = TRANSFORM_RANGES[key];
            return (
              <Row key={key} label={TRANSFORM_LABELS[key]}>
                <Slider label={TRANSFORM_LABELS[key]} min={range.min} max={range.max} unit={range.unit} value={trigger.state[key] ?? range.neutral} onChange={(value) => setState({ [key]: value })} />
              </Row>
            );
          })}
          <p className="pfn-note">{start ? T.startNote : T.targetNote}</p>
        </div>
      ) : (
        <div className="pfn-rows">
          <Row label={T.ease}>
            <SelectBox<Ease> label={T.ease} value={ease} options={EASE_OPTIONS} onChange={(value) => replace({ ...trigger, ease: value })} />
          </Row>
          {ease === "spring" ? (
            <Row label={T.bounce} info={T.bounceInfo}>
              <Slider label={T.bounce} min={0} max={1} step={0.05} value={trigger.bounce} onChange={(value) => replace({ ...trigger, bounce: value })} />
            </Row>
          ) : null}
          <Row label={T.duration}>
            <Slider label={T.duration} min={0.1} max={20} step={0.1} unit={T.secondsUnit} value={trigger.duration} onChange={(value) => replace({ ...trigger, duration: value })} />
          </Row>
          <Row label={T.delay}>
            <Slider label={T.delay} min={0} max={10} step={0.1} unit={T.secondsUnit} value={trigger.delay} onChange={(value) => replace({ ...trigger, delay: value })} />
          </Row>
        </div>
      )}
      <div className="pfn-actions">
        <Button variant="light" block icon="play" disabled={!preview} onClick={() => preview?.(trigger)}>
          {T.play}
        </Button>
      </div>
      <ActionRow
        label={T.remove}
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
