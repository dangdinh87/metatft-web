import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getChampionArtRecordForSet } from '../../data/gameData';
import { getAcademyItemCatalog } from '../../data/roll-academy-items';
import {
  buildRealisticScenario, realisticDraft, REALISTIC_PRESETS, TRAINING_ARMORIES, TRAINING_LOOT, type RealisticDraft, type StartingUnit,
} from '../../data/roll-academy-realistic';
import { tx } from '../../lib/i18n/tx';
import { preloadAcademyIcons } from '../../lib/roll-academy/academy-assets';
import type {
  AcademyChampion, AcademyDifficulty, AcademyItemDefinition, AcademyRules, AcademyStars, LobbyPreset, TrainingScenario,
} from '../../lib/roll-academy/types';
import { ChevronIcon, CloseIcon, PlusIcon } from '../common/ui-icons';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect } from '../primitives/TftSelect';
import { AcademyArtwork } from './AcademyArtwork';
import { AcademyItemIcon } from './AcademyItems';
import { NumberField } from './AdvancedSetup';
import { ArtTiles, type ArtTileSpec, type TileCue } from './ChallengeTiles';
import { ChallengeModal } from './ChallengeModal';
import { academyLobbyName, useAcademyNames } from './academy-display';
import { CostPill, difficultyName } from './challenge-pills';
import { TargetPicker } from './TargetPicker';
import './challenge-config.css';
import './realistic-setup.css';

type Preset = (typeof REALISTIC_PRESETS)[number];

const LOBBIES: readonly LobbyPreset[] = ['realistic', 'contested', 'dynamic', 'free'];
const DIFFICULTIES: readonly AcademyDifficulty[] = ['easy', 'standard', 'hard'];
const MAX_TARGETS = 6;
const spring = { type: 'spring', stiffness: 520, damping: 40, mass: 0.7 } as const;

const stars = (count: number) => '★'.repeat(count);

/** The preset's numbers with an empty seed: every start rolls a new shop sequence unless a seed is typed. */
function freshDraft(preset: Preset): RealisticDraft {
  return { ...realisticDraft(preset), seed: '' };
}

/** Quick picks around the scenario's own value, plus the current one so an exact value from Advanced stays visible. */
function around(base: number, step: number, current: number, min: number, max: number): number[] {
  return [...new Set([base - step, base, base + step, current])].filter((value) => value >= min && value <= max).sort((a, b) => a - b);
}

/** Official 512px art for a scenario: its featured champions, shop art if a hero texture is missing. */
function presetArt(rules: AcademyRules, preset: Preset): string[] {
  return preset.art.flatMap((id) => {
    const record = getChampionArtRecordForSet(rules.setNumber, id, 'hero', undefined, rules.patch)
      ?? getChampionArtRecordForSet(rules.setNumber, id, 'splash', undefined, rules.patch);
    return record?.url ? [record.url] : [];
  });
}

/** Orb / box / armory glyph, the same shapes the arena drops (own drawing, no Riot HUD art). */
function DropGlyph({ kind }: { kind: 'orb' | 'box' | 'armory' }) {
  return (
    <svg className="ra-rs-glyph" data-kind={kind} viewBox="0 0 28 28" aria-hidden="true">
      {kind === 'orb'
        ? <><circle cx="14" cy="14" r="10" /><path d="M14 7l2 4.9L21 14l-5 2.1L14 21l-2-4.9L7 14l5-2.1Z" /></>
        : <><path d="M4 11h20v12H4zM4 11l2-5h16l2 5" /><path d="M12 12h4v5h-4z" /></>}
    </svg>
  );
}

function ItemIcon({ item, className = 'ra-rs-item' }: { item: AcademyItemDefinition | undefined; className?: string }) {
  const label = item ? tx(item.nameEn, item.name) : '';
  return <span className={className} title={label} role="img" aria-label={label}><AcademyItemIcon definition={item} /></span>;
}

/** Editable list for Advanced: one row per entry, each with a remove button, and an add button under it. */
function Rows<T>({ title, values, limit, addValue, onChange, render }: {
  title: string;
  values: readonly T[];
  limit: number;
  addValue: T;
  onChange: (next: T[]) => void;
  render: (value: T, update: (next: T) => void, index: number) => ReactNode;
}) {
  return (
    <div className="ra-rs-rows" role="group" aria-label={title}>
      <span className="ra-config-label">{title}</span>
      {values.map((value, index) => (
        <div className="ra-rs-row" key={index}>
          {render(value, (next) => onChange(values.map((previous, at) => (at === index ? next : previous))), index)}
          <button type="button" className="ra-rs-remove" aria-label={tx('Remove row {n}', 'Xóa dòng {n}', { n: index + 1 })}
            onClick={() => onChange(values.filter((_, at) => at !== index))}>
            <CloseIcon className="size-3.5" />
          </button>
        </div>
      ))}
      <button type="button" className="ra-rs-add" disabled={values.length >= limit} onClick={() => onChange([...values, addValue])}>
        <PlusIcon className="size-3.5" />{tx('Add', 'Thêm')}
      </button>
    </div>
  );
}

/**
 * Realistic Roll Down: eight scenarios that mix rolling with loot, items and the tactician. Same pattern as the
 * roll-only challenges: art tiles, and a click opens the setup modal (brief + quick values, the rest under Advanced).
 */
export function RealisticSetup({ rules, roster, disabled, onStart, onCue }: {
  rules: AcademyRules;
  roster: readonly AcademyChampion[];
  disabled: boolean;
  onStart: (scenario: TrainingScenario, highlight: boolean) => void;
  onCue?: (cue: TileCue) => void;
}) {
  const catalog = useMemo(() => getAcademyItemCatalog(rules), [rules]);
  const name = useAcademyNames();
  const [selected, setSelected] = useState<Preset>(REALISTIC_PRESETS[0]);
  const [draft, setDraft] = useState<RealisticDraft>(() => freshDraft(REALISTIC_PRESETS[0]));
  const [open, setOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLDivElement>(null);
  const { startingItems, startingUnits, equipment: goals, loot, armories } = draft;

  // Warm the item icons this scenario can show, so the bench and armories never pop in mid-run
  useEffect(() => {
    const needed = new Set(startingItems);
    for (const { itemId } of startingUnits) if (itemId) needed.add(itemId);
    for (const { itemId } of goals) needed.add(itemId);
    for (const orb of TRAINING_LOOT) {
      if (!loot.includes(orb.id)) continue;
      for (const reward of orb.reward ? [orb.reward] : orb.rewards ?? []) for (const id of reward.itemIds ?? []) needed.add(id);
    }
    for (const armory of TRAINING_ARMORIES) if (armories?.includes(armory.id)) for (const id of armory.itemIds) needed.add(id);
    const icons = catalog.flatMap((item) => item.icon && (needed.has(item.id)
      || (item.supported !== false && item.recipe?.every((ingredient) => needed.has(ingredient)))) ? [item.icon] : []);
    void preloadAcademyIcons(icons);
  }, [catalog, startingItems, startingUnits, goals, loot, armories]);

  const tiles = useMemo<ArtTileSpec[]>(() => REALISTIC_PRESETS.map((preset) => ({
    id: preset.id,
    title: tx(preset.en, preset.vi),
    meta: tx('Level {level} · {gold} gold · {seconds}s', 'Cấp {level} · {gold} vàng · {seconds}s',
      { level: preset.draft.level, gold: preset.draft.gold, seconds: preset.draft.seconds }),
    difficulty: preset.draft.difficulty,
    art: presetArt(rules, preset),
    dataKey: 'realistic-preset',
  })), [rules]);

  const itemById = useMemo(() => new Map(catalog.map((item) => [item.id, item])), [catalog]);
  const costOf = useMemo(() => new Map(roster.map((champion) => [champion.id, champion.cost])), [roster]);

  const choose = useCallback(<K extends keyof RealisticDraft>(key: K, value: RealisticDraft[K]) => {
    setError('');
    setDraft((current) => ({ ...current, [key]: value }));
  }, []);

  const openPreset = (id: string, from: HTMLElement) => {
    const preset = REALISTIC_PRESETS.find((entry) => entry.id === id) ?? REALISTIC_PRESETS[0];
    // Reopening the same scenario keeps the edits; another one starts from its own numbers
    if (preset.id !== selected.id) setDraft(freshDraft(preset));
    setSelected(preset);
    setOpener(from);
    setPicking(false);
    setError('');
    setOpen(true);
  };

  const cancel = useCallback(() => { setOpen(false); setError(''); }, []);

  const toggleTarget = (id: string) => {
    setError('');
    setDraft((current) => {
      const has = current.targetIds.includes(id);
      if (!has && current.targetIds.length >= MAX_TARGETS) return current;
      const targetIds = has ? current.targetIds.filter((target) => target !== id) : [...current.targetIds, id];
      return { ...current, targetIds, equipment: current.equipment.filter((goal) => targetIds.includes(goal.championId)) };
    });
  };

  const start = () => {
    if (draft.targetIds.length === 0) {
      setError(tx('Pick at least one target.', 'Chọn ít nhất 1 tướng mục tiêu.'));
      return;
    }
    try {
      const seed = draft.seed.trim() || globalThis.crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
      const scenario = buildRealisticScenario(rules, roster, catalog, { ...draft, seed });
      setOpen(false);
      onStart(scenario, false);
    } catch {
      setError(tx('Check the targets, starting units and equipment.', 'Kiểm tra tướng mục tiêu, tướng đầu lượt và trang bị.'));
    }
  };

  if (catalog.length === 0 || roster.length === 0) return null;

  const champions = roster.map(({ id }) => ({ value: id, label: name(id) })).sort((a, b) => a.label.localeCompare(b.label));
  const supported = catalog.filter((item) => item.supported !== false);
  const itemOptions = supported.map((item) => ({ value: item.id, label: tx(item.nameEn, item.name) })).sort((a, b) => a.label.localeCompare(b.label));
  const equipOptions = itemOptions.filter(({ value }) => itemById.get(value)?.category !== 'consumable');
  const rewardOptions = TRAINING_LOOT.map((orb) => ({ value: orb.id, label: tx(orb.labelEn ?? orb.label, orb.label) }));
  const armoryOptions = TRAINING_ARMORIES.map((armory) => ({ value: armory.id, label: tx(armory.labelEn ?? armory.label, armory.label) }));
  const starOptions = ([1, 2, 3] as const).map((value) => ({ value: String(value), label: tx('{n} star', '{n} sao', { n: value }) }));
  const targetOptions = champions.filter(({ value }) => draft.targetIds.includes(value));
  const base = selected.draft;
  const seg = (values: number[], label: (value: number) => string) => values.map((value) => ({ value: String(value), label: label(value) }));
  const drops = [
    ...draft.loot.map((id, index) => {
      const orb = TRAINING_LOOT.find((entry) => entry.id === id);
      return { key: `loot-${index}`, kind: orb?.kind ?? 'orb', label: orb ? tx(orb.labelEn ?? orb.label, orb.label) : id };
    }),
    ...(draft.armories ?? []).map((id, index) => {
      const armory = TRAINING_ARMORIES.find((entry) => entry.id === id);
      return { key: `armory-${index}`, kind: 'armory' as const, label: armory ? tx(armory.labelEn ?? armory.label, armory.label) : id };
    }),
  ];
  const opponents = draft.lobby === 'free'
    ? academyLobbyName('free')
    : tx('{lobby} · {n} contesting', '{lobby} · {n} đối thủ tranh bài', { lobby: academyLobbyName(draft.lobby), n: draft.opponentCount });

  return (
    <>
      <h2 className="ra-section-heading font-tft-display">{tx('Realistic roll down', 'Roll thực chiến')}</h2>
      <ArtTiles tiles={tiles} variant="wide" label={tx('Realistic scenarios', 'Kịch bản thực chiến')} onOpen={openPreset} onCue={onCue} />

      <ChallengeModal
        open={open}
        head={{
          id: `realistic-${selected.id}`,
          title: tx(selected.en, selected.vi),
          help: tx(selected.helpEn, selected.helpVi),
          difficulty: draft.difficulty,
          art: presetArt(rules, selected),
        }}
        opener={opener}
        startDisabled={disabled}
        onStart={start}
        onCancel={cancel}
      >
        <div className="ra-config">
          {/* Targets: removable chips with the star goal, "+" opens the roster picker */}
          <div className="ra-config-group">
            <span className="ra-config-label">{tx('Targets · {stars}', 'Mục tiêu · {stars}', { stars: stars(draft.targetStars) })}</span>
            <div className="ra-chips">
              <AnimatePresence initial={false} mode="popLayout">
                {draft.targetIds.map((id) => (
                  <motion.button layout key={id} type="button" className="ra-chip" aria-label={tx('Remove {name}', 'Bỏ {name}', { name: name(id) })}
                    onClick={() => toggleTarget(id)} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }} transition={spring}>
                    <AcademyArtwork rules={rules} id={id} cost={costOf.get(id)} type="square" className="ra-chip-art" />
                    <span className="ra-chip-name">{name(id)}</span>
                    {costOf.has(id) && <CostPill cost={costOf.get(id) ?? 1} />}
                    <CloseIcon className="ra-chip-x" />
                  </motion.button>
                ))}
              </AnimatePresence>
              <button type="button" className="ra-add" aria-expanded={picking} data-open={picking}
                aria-label={tx('Add target champions', 'Thêm tướng mục tiêu')} onClick={() => setPicking(!picking)}>
                <PlusIcon className="size-4" />
              </button>
            </div>
            <AnimatePresence initial={false}>
              {picking && (
                <motion.div key="picker" ref={picker} className="ra-picker-wrap" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
                  onAnimationComplete={() => picker.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })}>
                  <TargetPicker rules={rules} roster={roster} targetIds={draft.targetIds} single={false} onToggle={toggleTarget} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Quick values around the scenario's own numbers */}
          <div className="ra-config-segs">
            <div className="ra-config-group">
              <span className="ra-config-label">{tx('Level', 'Cấp')}</span>
              <TftSegmented size="md" value={String(draft.level)} ariaLabel={tx('Starting level', 'Cấp khởi đầu')}
                options={seg(around(base.level, 1, draft.level, rules.minLevel, rules.maxLevel), String)}
                onChange={(value) => choose('level', Number(value))} />
            </div>
            <div className="ra-config-group">
              <span className="ra-config-label">{tx('Gold', 'Vàng')}</span>
              <TftSegmented size="md" value={String(draft.gold)} ariaLabel={tx('Starting gold', 'Vàng khởi đầu')}
                options={seg(around(base.gold, 20, draft.gold, 0, 999), String)} onChange={(value) => choose('gold', Number(value))} />
            </div>
            <div className="ra-config-group">
              <span className="ra-config-label">{tx('Time', 'Thời gian')}</span>
              <TftSegmented size="md" value={String(draft.seconds)} ariaLabel={tx('Time limit', 'Giới hạn thời gian')}
                options={seg(around(base.seconds, 15, draft.seconds, 10, 300), (value) => `${value}s`)} onChange={(value) => choose('seconds', Number(value))} />
            </div>
          </div>

          {/* What the round starts with and what drops during it */}
          <div className="ra-rs-cols">
            <div className="ra-config-group">
              <span className="ra-config-label">{tx('You start with', 'Bắt đầu với')}</span>
              <div className="ra-rs-start">
              <div className="ra-rs-units">
                {draft.startingUnits.map((unit, index) => (
                  <span className="ra-rs-unit" key={index} title={`${name(unit.championId)} · ${unit.zone === 'board' ? tx('board', 'trên sân') : tx('bench', 'hàng chờ')}`}>
                    <span className="ra-rs-unit-frame">
                      <AcademyArtwork rules={rules} id={unit.championId} cost={costOf.get(unit.championId)} type="square" className="ra-rs-unit-art" />
                      {unit.itemId && <ItemIcon item={itemById.get(unit.itemId)} className="ra-rs-unit-item" />}
                    </span>
                    <span className="ra-rs-stars">{stars(unit.stars)}</span>
                  </span>
                ))}
              </div>
              {draft.startingItems.length > 0 && (
                <div className="ra-rs-units" role="group" aria-label={tx('Item bench', 'Đồ trong kho')}>
                  {draft.startingItems.map((id, index) => <ItemIcon key={index} item={itemById.get(id)} />)}
                </div>
              )}
              </div>
            </div>
            <div className="ra-config-group">
              <span className="ra-config-label">{tx('Drops this round · {n}', 'Rơi trong lượt · {n}', { n: drops.length })}</span>
              <div className="ra-chips">
                {drops.map((drop) => (
                  <span className="ra-rs-drop" key={drop.key}><DropGlyph kind={drop.kind} />{drop.label}</span>
                ))}
              </div>
            </div>
          </div>

          {draft.equipment.length > 0 && (
            <div className="ra-config-group">
              <span className="ra-config-label">{tx('Build', 'Lắp đồ')}</span>
              <div className="ra-chips">
                {draft.equipment.map((goal, index) => (
                  <span className="ra-rs-drop" key={index}>
                    <ItemIcon item={itemById.get(goal.itemId)} className="ra-rs-item ra-rs-item-sm" />
                    {itemById.get(goal.itemId) ? tx(itemById.get(goal.itemId)!.nameEn, itemById.get(goal.itemId)!.name) : goal.itemId}
                    <ChevronIcon direction="right" className="size-3 ra-rs-arrow" />
                    {name(goal.championId)}
                  </span>
                ))}
              </div>
            </div>
          )}

          <p className="ra-rs-lobby">{opponents} · {difficultyName(draft.difficulty)}</p>

          <div className="ra-config-notes" aria-live="polite">
            {draft.targetIds.length === 0 && <p className="ra-setting-help">{tx('No target yet.', 'Chưa chọn tướng mục tiêu.')}</p>}
            {error && <p role="alert" className="ra-error">{error}</p>}
          </div>
        </div>

        {/* Everything else: lobby, difficulty, seed and the exact lists */}
        <details className="ra-preferences ra-advanced">
          <summary>{tx('Advanced', 'Nâng cao')}<ChevronIcon className="ra-advanced-chevron" /></summary>
          <div className="ra-preferences-body ra-rs-advanced">
            <div className="ra-setup-fields">
              <div className="ra-field">
                <span>{tx('Lobby', 'Lobby')}</span>
                <TftSelect value={draft.lobby} options={LOBBIES.map((value) => ({ value, label: academyLobbyName(value) }))}
                  onChange={(lobby) => choose('lobby', lobby)} ariaLabel={tx('Lobby', 'Lobby')} />
              </div>
              <div className="ra-field">
                <span>{tx('Difficulty', 'Độ khó')}</span>
                <TftSelect value={draft.difficulty} options={DIFFICULTIES.map((value) => ({ value, label: difficultyName(value) }))}
                  onChange={(difficulty) => choose('difficulty', difficulty)} ariaLabel={tx('Difficulty', 'Độ khó')} />
              </div>
              {draft.lobby !== 'free' && (
                <NumberField label={tx('Contesting opponents', 'Đối thủ tranh bài')} value={draft.opponentCount}
                  onChange={(value) => choose('opponentCount', value)} min={0} max={7} />
              )}
              <div className="ra-field">
                <span>{tx('Target stars', 'Số sao cần đạt')}</span>
                <TftSelect value={String(draft.targetStars)} options={starOptions}
                  onChange={(value) => choose('targetStars', Number(value) as AcademyStars)} ariaLabel={tx('Target stars', 'Số sao cần đạt')} />
              </div>
              <label className="ra-field">
                <span>{tx('Seed', 'Seed')}</span>
                <input className="ra-number font-mono-num" type="text" value={draft.seed} maxLength={128}
                  placeholder={tx('Random', 'Ngẫu nhiên')} onChange={(event) => choose('seed', event.currentTarget.value)} />
              </label>
            </div>

            <Rows<StartingUnit> title={tx('Board and bench', 'Sân và hàng chờ')} values={draft.startingUnits} limit={16}
              addValue={{ championId: champions[0].value, zone: 'bench', stars: 1 }} onChange={(next) => choose('startingUnits', next)}
              render={(unit, change) => <>
                <TftSelect value={unit.championId} options={champions} onChange={(championId) => change({ ...unit, championId })} ariaLabel={tx('Champion', 'Tướng')} />
                <TftSelect value={String(unit.stars)} options={starOptions} onChange={(value) => change({ ...unit, stars: Number(value) as AcademyStars })} ariaLabel={tx('Stars', 'Sao')} />
                <TftSelect value={unit.zone} options={[{ value: 'board', label: tx('Board', 'Sân') }, { value: 'bench', label: tx('Bench', 'Hàng chờ') }]}
                  onChange={(zone) => change({ ...unit, zone: zone as StartingUnit['zone'] })} ariaLabel={tx('Position', 'Vị trí')} />
                <TftSelect value={unit.itemId ?? ''} options={[{ value: '', label: tx('No item', 'Không đồ') }, ...equipOptions]}
                  onChange={(itemId) => change({ ...unit, itemId: itemId || undefined })} ariaLabel={tx('Equipped item', 'Đồ đang mang')} />
              </>} />
            <Rows<string> title={tx('Item bench', 'Đồ trong kho')} values={draft.startingItems} limit={20} addValue={itemOptions[0].value}
              onChange={(next) => choose('startingItems', next)}
              render={(id, change) => <TftSelect value={id} options={itemOptions} onChange={change} ariaLabel={tx('Item', 'Trang bị')} />} />
            <Rows<string> title={tx('Orbs and boxes', 'Cầu và hộp')} values={draft.loot} limit={8} addValue={rewardOptions[0].value}
              onChange={(next) => choose('loot', next)}
              render={(id, change) => <TftSelect value={id} options={rewardOptions} onChange={change} ariaLabel={tx('Drop', 'Phần thưởng')} />} />
            <Rows<string> title={tx('Armories', 'Rương chọn đồ')} values={draft.armories ?? []} limit={6} addValue={armoryOptions[0].value}
              onChange={(next) => choose('armories', next)}
              render={(id, change) => <TftSelect value={id} options={armoryOptions} onChange={change} ariaLabel={tx('Armory', 'Rương chọn đồ')} />} />
            {targetOptions.length > 0 && (
              <Rows title={tx('Items to build', 'Đồ cần lắp')} values={draft.equipment} limit={12}
                addValue={{ championId: targetOptions[0].value, itemId: equipOptions[0].value }} onChange={(next) => choose('equipment', next)}
                render={(goal, change) => <>
                  <TftSelect value={goal.itemId} options={equipOptions} onChange={(itemId) => change({ ...goal, itemId })} ariaLabel={tx('Item', 'Trang bị')} />
                  <TftSelect value={goal.championId} options={targetOptions} onChange={(championId) => change({ ...goal, championId })} ariaLabel={tx('Champion', 'Tướng')} />
                </>} />
            )}
          </div>
        </details>
      </ChallengeModal>
    </>
  );
}
