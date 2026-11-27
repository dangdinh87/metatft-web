/**
 * Text helpers shared by the CommunityDragon sync scripts: resolve @Variable@ placeholders from
 * ability variables / item effects, replace %i:scaleX% icons with readable stat labels, strip markup.
 * `lang` is a site locale ('vi', 'en', 'ko', 'ja', 'zh-tw', 'th', 'id', 'pt-br', 'es').
 */

/** Stat-scaling labels per locale, as each region's client words them (EN abbreviations otherwise). */
const SCALE_LABELS = {
  vi: { ad: ' (SMCK) ', ap: ' (SMPT) ', hp: ' (Máu) ', armor: ' (Giáp) ', mr: ' (Kháng Phép) ', as: ' (Tốc Đánh) ' },
  en: { ad: ' (AD) ', ap: ' (AP) ', hp: ' (Health) ', armor: ' (Armor) ', mr: ' (MR) ', as: ' (AS) ' },
  ko: { ad: ' (공격력) ', ap: ' (주문력) ', hp: ' (체력) ', armor: ' (방어력) ', mr: ' (마법 저항력) ', as: ' (공격 속도) ' },
  ja: { ad: ' (攻撃力) ', ap: ' (魔力) ', hp: ' (体力) ', armor: ' (物理防御) ', mr: ' (魔法防御) ', as: ' (攻撃速度) ' },
  'zh-tw': { ad: ' (攻擊力) ', ap: ' (魔法攻擊) ', hp: ' (生命) ', armor: ' (護甲) ', mr: ' (魔法防禦) ', as: ' (攻速) ' },
  th: { ad: ' (AD) ', ap: ' (AP) ', hp: ' (HP) ', armor: ' (เกราะ) ', mr: ' (ต้านเวท) ', as: ' (AS) ' },
  id: { ad: ' (AD) ', ap: ' (AP) ', hp: ' (HP) ', armor: ' (Armor) ', mr: ' (MR) ', as: ' (AS) ' },
  'pt-br': { ad: ' (DdA) ', ap: ' (PH) ', hp: ' (Vida) ', armor: ' (Armadura) ', mr: ' (RM) ', as: ' (VA) ' },
  es: { ad: ' (DA) ', ap: ' (PH) ', hp: ' (Vida) ', armor: ' (Armadura) ', mr: ' (RM) ', as: ' (VA) ' },
};

/**
 * CommunityDragon exports many variable names only as an FNV-1a 32-bit hash of the lowercased
 * name, written "{8912eb52}". Hashing the placeholder name lets us match those values.
 */
export function fnv1aKey(name) {
  let h = 0x811c9dc5;
  for (const byte of Buffer.from(String(name).toLowerCase(), 'utf-8')) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `{${h.toString(16).padStart(8, '0')}}`;
}

function buildVarLookup(variables, effects) {
  const map = new Map();
  if (Array.isArray(variables)) {
    for (const v of variables) {
      if (!v || !v.name) continue;
      const val = Array.isArray(v.value)
        ? v.value.slice(1, 4).filter((n) => typeof n === 'number')
        : v.value;
      map.set(v.name.toLowerCase(), val);
    }
  }
  if (effects && typeof effects === 'object') {
    for (const [k, val] of Object.entries(effects)) {
      // Hashed keys ("{8912eb52}") are kept as-is and matched through fnv1aKey()
      if (typeof val === 'number') {
        map.set(k.toLowerCase(), val);
      }
    }
  }
  return map;
}

function formatNum(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '';
  if (Math.abs(n) >= 10) return String(Math.round(n));
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function cleanDesc(raw, variables, effects, lang = 'vi') {
  if (!raw || typeof raw !== 'string') return '';
  const lookup = buildVarLookup(variables, effects);

  const scaleLabels = SCALE_LABELS[lang] ?? SCALE_LABELS.en;

  let text = raw
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/row>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/%i:scaleAD%/gi, scaleLabels.ad)
    .replace(/%i:scaleAP%/gi, scaleLabels.ap)
    .replace(/%i:scaleHealth%/gi, scaleLabels.hp)
    .replace(/%i:scaleArmor%/gi, scaleLabels.armor)
    .replace(/%i:scaleMR%/gi, scaleLabels.mr)
    .replace(/%i:scaleAS%/gi, scaleLabels.as)
    .replace(/%i:[^%]+%/g, '');

  text = text.replace(/@([^@]+)@/g, (_, expr) => {
    const cleanExpr = expr.replace(/^TFTUnitProperty\.[^:]*:/i, '');
    const multMatch = cleanExpr.match(/^(.+?)\*(\d+(?:\.\d+)?)$/);
    const key = (multMatch ? multMatch[1] : cleanExpr).replace(/^Modified/i, '').toLowerCase();
    const mult = multMatch ? Number(multMatch[2]) : 1;

    const baseName = multMatch ? multMatch[1] : cleanExpr;
    const found =
      lookup.get(key) ??
      lookup.get(cleanExpr.toLowerCase()) ??
      lookup.get(fnv1aKey(baseName)) ??
      lookup.get(fnv1aKey(baseName.replace(/^Modified/i, '')));
    if (found === undefined) return '';
    if (Array.isArray(found)) {
      if (found.length === 0) return '';
      const formatted = found.map((x) => formatNum(x * mult));
      if (formatted.every((v) => v === formatted[0])) return formatted[0];
      return formatted.join('/');
    }
    if (typeof found === 'number') {
      return formatNum(found * mult);
    }
    return '';
  });

  text = text
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/:\s*%/g, '')
    .replace(/\b%%+/g, '');

  if (lang === 'vi') {
    text = text
      .replace(/(?:gây|tăng|giảm|nhận|hồi)\s*\+\s*(?=\()/gi, 'gây ')
      .replace(/\+\s+(?=sát thương|máu|giáp)/gi, '')
      .replace(/trong\s+giây\b/gi, 'trong thoáng chốc')
      .replace(/đi\s+%/gi, '')
      .replace(/tối thiểu\s*\)/gi, 'tối thiểu)')
      .replace(/\(tối thiểu\)/gi, '')
      .replace(/\(SMCK\)\s*\(SMPT\)/g, '(SMCK / SMPT)');
  } else if (lang === 'en') {
    text = text
      .replace(/\(AD\)\s*\(AP\)/g, '(AD / AP)')
      .replace(/\bfor\s+seconds\b/gi, 'briefly');
  } else {
    // Other locales: just merge back-to-back scaling labels, e.g. "(공격력) (주문력)" → "(공격력 / 주문력)"
    const esc = (x) => x.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const { ad, ap } = scaleLabels;
    text = text.replace(
      new RegExp(`${esc(ad)}\\s*${esc(ap)}`, 'g'),
      `(${ad.trim().slice(1, -1)} / ${ap.trim().slice(1, -1)})`
    );
  }

  text = text
    .replace(/,\s*(?=[)\n])/g, '')
    .replace(/\(\s*,/g, '(')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  return dropFlavorTail(text);
}

/**
 * Riot closes some augment descriptions with a cosmetic credit inside <tftitemrules>, e.g.
 * "TFT Paris Open, 2025" or "Magic N' Mayhem Tactician's Crown, 2024". Players read it as part of
 * the effect, so drop trailing short lines that end in a year. Then drop a trailing label whose
 * value was a runtime-only placeholder ("Health Gained:" with nothing after it).
 * Real rules in that tag ("[Consumable - …]") never end in a year and stay.
 */
export function dropFlavorTail(text) {
  if (!text || typeof text !== 'string') return text;
  const lines = text.split('\n');
  const trimEnd = () => {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  };
  trimEnd();
  while (lines.length > 1 && lines[lines.length - 1].length <= 90 && /,?\s*20\d\d\s*\.?\s*$/.test(lines[lines.length - 1])) {
    lines.pop();
    trimEnd();
  }
  while (lines.length > 1 && /^[^\n.!?。]{1,40}[:：]\s*$/.test(lines[lines.length - 1])) {
    lines.pop();
    trimEnd();
  }
  return lines.join('\n').trim();
}

/**
 * Trait descriptions hold one `<row>` per breakpoint, and each breakpoint has its own variable
 * set. Resolve the intro with the first breakpoint's values and row i with breakpoint i (its
 * @MinUnits@ included), then hand the result to cleanDesc for markup cleanup.
 */
export function cleanTraitDesc(raw, effects, lang = 'vi') {
  if (!raw || typeof raw !== 'string') return '';
  const effs = Array.isArray(effects) ? effects : [];
  if (effs.length === 0) return cleanDesc(raw, null, null, lang);
  const withMin = (e) => ({ ...(e?.variables || {}), MinUnits: e?.minUnits, MaxUnits: e?.maxUnits });
  const parts = raw.split(/<row>/i);
  const intro = cleanDescRaw(parts[0], withMin(effs[0]));
  const rows = parts.slice(1).map((chunk, i) => {
    const eff = effs[Math.min(i, effs.length - 1)];
    return '<row>' + cleanDescRaw(chunk, withMin(eff));
  });
  return cleanDesc(intro + rows.join(''), null, null, lang);
}

/** Substitutes @Var@ placeholders only (no markup cleanup), so the row structure survives. */
function cleanDescRaw(text, effects) {
  const lookup = buildVarLookup(null, effects);
  return text.replace(/@([^@]+)@/g, (whole, expr) => {
    const multMatch = expr.match(/^(.+?)\*(\d+(?:\.\d+)?)$/);
    const name = multMatch ? multMatch[1] : expr;
    const mult = multMatch ? Number(multMatch[2]) : 1;
    const found = lookup.get(name.toLowerCase()) ?? lookup.get(fnv1aKey(name));
    return typeof found === 'number' ? formatNum(found * mult) : whole;
  });
}
