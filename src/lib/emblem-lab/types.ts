import type { CompItemFit } from '../../components/comps/comp-item-signals';
import type { BoardUnit, MetaComp } from '../../types/tft';

/** One emblem of the live set, as the picker and the finder read it (built by emblem-rules.ts). */
export interface EmblemDefinition {
  /** Canonical apiName (DA_..._Emblem) */
  id: string;
  /** Vietnamese name: the picker's order and its fallback label (the UI names items through locName) */
  name: string;
  /** The trait it grants */
  traitId: string;
  /** Component ids of its recipe; empty for an emblem that only drops */
  recipe: string[];
  /** The component its group shares (Spatula, Frying Pan); undefined = drop only */
  groupComponentId?: string;
  /** The game's own text for the emblem (Vietnamese / English), without the "Elusive" line */
  description: string;
  descriptionEn?: string;
  /** The holder gets a bonus of its own beyond the trait (Ấn Đồ Tể's damage, Ấn Heartsteel's Bias…) */
  ownEffect: boolean;
  /** That bonus does nothing until the trait is active (Hitmaker's Big Shot, Quản Lý's Spotlight Hex) */
  ownNeedsTrait?: true;
  /**
   * Damage the trait's bonus scales: 'ap' when its text names Ability Power only (Pháp Sư), 'ad' when Attack Damage
   * only (Hitmaker); undefined for anything else. A carry of the other damage type gains nothing from it (owner
   * 24/12/2026: "aphe sát thương mà sao cầm ấn pháp sư … alune nên cầm hợp hơn")
   */
  damage?: 'ap' | 'ad';
}

/** Picker groups: one per shared component (Xẻng, Chảo), then the drop-only emblems */
export interface EmblemGroup {
  /** undefined = the drop-only group ("Chỉ rơi") */
  componentId?: string;
  emblems: EmblemDefinition[];
}

/**
 * Why a selected copy has no place in a comp, so the row says it plainly instead of guessing:
 * 'not-measured': the comp's items were not counted yet (neither itemDeltas nor emblemUse), so nothing is known;
 * 'rare': counted, and players rarely add it here (on under ITEM_HIT_SHARE of its boards);
 * 'no-holder': it would fit, but no unit the data names (or the rules allow) can take it;
 * 'no-extra-holder': a repeat copy, and the data names no other unit players give one to (the tier list holds one
 *   copy of an item, so a second one has no answer there; legal units may well exist).
 */
export type EmblemNoFitReason = 'not-measured' | 'rare' | 'no-holder' | 'no-extra-holder';

export interface EmblemFit {
  emblemId: string;
  /**
   * 'data': this comp uses the emblem like the tier list's "Đồ đang có" counts a hit (compItemUsage share ≥
   *   ITEM_HIT_SHARE);
   * 'rule': players rarely add it, but the emblem's trait is one of the comp's own traits and the copy either lifts it
   *   to a new breakpoint or, for an emblem with a bonus of its own, sits on the comp's carry;
   * 'none': no use for this copy here (`reason` says why).
   */
  source: 'data' | 'rule' | 'none';
  /** 'none' fits only */
  reason?: EmblemNoFitReason;
  /** Data fits from counted boards only: compItemUsage's share of the comp's boards carrying it (0..1); absent when
   *  the comp has no counted boards and its listed build stands in */
  share?: number;
  /**
   * Who takes this copy. Data fits: the unit the tier list's chip names for the emblem (its wearer, the next one for
   * a repeat copy), else the unit its board shows wearing it; absent when neither names one (the chip shows no face).
   * Rule fits: the lineup unit players give it to most, else the rules' pick (never a late-game unit). Unset on 'none' fits.
   */
  holderId?: string;
  /** Who names the holder: 'data' = players (the tier list chip's wearer, its board, another counted holder); 'rule' = a
   *  copy the comp rarely uses */
  holderSource?: 'data' | 'rule';
  /** The data's holder is not on the representative board: named, not placed (no ring, no breakpoint) */
  offBoard?: boolean;
  /** The holder only fields on level 9+ boards (7-cost, or unlocked at level 9+) */
  lateGame?: boolean;
  /** With lateGame: a legal holder for the boards before level 9, players' own choice first */
  earlyHolderId?: string;
}

/** A unit of the representative board (as the tier list row shows it, its own emblems on) with the selected copies
 *  placed. `items` never takes more than 3 slots and holds every emblem in `emblemIds` (an added copy takes the
 *  place of the last item when no slot is free). */
export interface EmblemBoardUnit extends BoardUnit {
  /** Selected copies this unit holds in the plan, matched to an emblem the board shows on it or added (the ring on
   *  its portrait, the framed item) */
  emblemIds: string[];
}

/** A trait the placed emblems lift to a new breakpoint: from 5 to 7 ("Pentakill 5 → 7"); from 0 = was inactive */
export interface EmblemTraitStep {
  traitId: string;
  from: number;
  to: number;
}

/** A placed emblem's trait that reaches no new breakpoint: its count on the board, the breakpoint that is on (0 = none)
 *  and the next one ("Pentakill 6/7"; absent at the top) */
export interface EmblemTraitStand {
  traitId: string;
  count: number;
  tier: number;
  next?: number;
}

/** A comp the tier list's "Đồ đang có" ranks for the same picks */
export interface EmblemCompRow {
  comp: MetaComp;
  /** The tier list's fit for the same picks (its Rất hợp / Hợp / Tạm chip and wearers) */
  itemFit: CompItemFit;
  /** One per selected copy, in selection order */
  fits: EmblemFit[];
  steps: EmblemTraitStep[];
  stands: EmblemTraitStand[];
  /** The representative board with the copies placed: what "Mở Xếp bài" opens */
  board: EmblemBoardUnit[];
  /** The comp's detail numbers (emblemUse included) are pooled from every server ("số liệu toàn cầu") */
  globalData: boolean;
}

/**
 * 'no-data-yet': the comps' items were not counted yet (neither itemDeltas nor emblemUse), on every comp (a bracket
 * built before any count) or on some played comp while no comp has a data row (a comp borrowing an older GLOBAL
 * row): say the numbers are on their way, never "no comp uses it". 'empty': measured,
 * and no comp uses the selection.
 */
export type EmblemFinderStatus = 'ok' | 'no-data-yet' | 'empty';

export interface EmblemFinderNotes {
  /** Two or more distinct emblems selected and no data row uses every one of them (repeat copies are one emblem) */
  noCompUsesAll: boolean;
  /** Per distinct selected emblem: every unit of the set that already has its trait, dearest first */
  natives: Array<{ emblemId: string; unitIds: string[] }>;
}

export interface EmblemFinderResult {
  /** Data rows, best fit first (the tier list's "Đồ đang có" order) */
  rows: EmblemCompRow[];
  status: EmblemFinderStatus;
  notes: EmblemFinderNotes;
}

/** One line of the "which comp for each emblem" table shown before anything is picked */
export interface EmblemOverviewRow {
  emblem: EmblemDefinition;
  /** The emblem's first data row; undefined when no comp uses it */
  top?: EmblemCompRow;
}

/** One line of the comp drawer's "Ấn hay ghép" block. The holder is set only when players use it (emblemUse): the
 *  block reports what players do, never the rules' pick. */
export interface EmblemUseLine {
  emblemId: string;
  share: number;
  holderId?: string;
  lateGame?: boolean;
  earlyHolderId?: string;
}
