import set19 from '../data/tft-set19.json';
import { auditChampionArt, CHAMPION_PLACEHOLDER, resolveChampionAsset } from '../lib/champion-assets/registry';
import './asset-gallery.css';

const kinds = [
  { id: 'square', label: 'Ảnh vuông' },
  { id: 'portrait', label: 'Chân dung' },
  { id: 'splash', label: 'Splash cửa hàng' },
  { id: 'hero', label: 'Ảnh lớn 512' },
  { id: 'board', label: 'Ảnh bàn cờ' },
] as const;

const statusLabels = {
  verified: 'Verified',
  provisional: 'Provisional',
  missing: 'Missing',
  invalid: 'Invalid',
  wrongSet: 'Wrong Set',
  wrongVariant: 'Wrong Variant',
} as const;

type Status = keyof typeof statusLabels;
type Kind = (typeof kinds)[number]['id'];
type RosterChampion = { apiName: string; name: string; cost: number; variantId?: string };

const collator = new Intl.Collator('vi');
const dateFormat = new Intl.DateTimeFormat('vi', { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
const roster: RosterChampion[] = [...set19.champions].sort((a, b) =>
  a.cost - b.cost || collator.compare(a.name, b.name) || collator.compare(a.apiName, b.apiName)
);
const patch = set19.patchLabel.match(/\d+\.\d+/)?.[0] ?? '';
const context = { setNumber: set19.setNumber, patch, channel: 'live', allowPbePreview: true } as const;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase().trim();
}

function sourceLabel(sourceUrl: string): HTMLElement {
  try {
    const url = new URL(sourceUrl);
    if (url.protocol === 'https:') {
      const link = element('a', 'asset-source', url.hostname);
      link.href = url.href;
      link.title = url.href;
      link.target = '_blank';
      link.rel = 'noreferrer';
      return link;
    }
  } catch { /* Expose only valid HTTPS links. */ }
  return element('span', 'asset-source', 'URL nguồn không hợp lệ');
}

function buildArtCell(champion: RosterChampion, kind: Kind, onImageError: () => void) {
  const request = { ...context, apiId: champion.apiName, variantId: champion.variantId, kind };
  const audit = auditChampionArt(request);
  const verifiedForDisplay = resolveChampionAsset(request);
  const asset = verifiedForDisplay ?? audit.asset;
  const cell = element('td', 'asset-cell');
  const status = element('span', 'asset-status');
  const picture = element('div', 'asset-picture');
  picture.dataset.kind = kind;
  const image = element('img');
  image.loading = 'lazy';
  image.decoding = 'async';
  image.alt = '';
  picture.append(image);
  cell.append(picture, status);

  function setStatus(value: Status) {
    cell.dataset.status = value;
    status.textContent = statusLabels[value];
    picture.dataset.placeholder = String(!verifiedForDisplay || value === 'invalid');
  }
  setStatus(audit.status);

  if (verifiedForDisplay) {
    image.addEventListener('error', () => {
      image.src = CHAMPION_PLACEHOLDER;
      setStatus('invalid');
      status.title = 'Trình duyệt không tải được ảnh';
      onImageError();
    }, { once: true });
  }
  image.src = verifiedForDisplay?.url ?? CHAMPION_PLACEHOLDER;

  if (asset) {
    const provenance = element('small', 'asset-provenance',
      `${asset.channel.toUpperCase()} · Set ${asset.setNumber} · ${asset.patch} · ${asset.sourceVersion}`,
    );
    const verifiedDate = new Date(asset.lastVerifiedAt);
    if (Number.isFinite(verifiedDate.getTime())) {
      const checked = element('time', 'asset-date', dateFormat.format(verifiedDate));
      checked.dateTime = asset.lastVerifiedAt;
      checked.title = `Xác minh ${asset.lastVerifiedAt}`;
      provenance.append(' · ', checked);
    }
    cell.append(provenance);
    if (audit.status === 'wrongVariant') {
      cell.append(element('small', 'asset-provenance', `Variant nguồn ${asset.variantId ?? 'mặc định'} · ${asset.sourceId}`));
    }
    cell.append(sourceLabel(asset.sourceUrl));
  } else {
    cell.append(element('small', 'asset-provenance', 'Chưa có nguồn phù hợp'));
  }

  return cell;
}

function start(root: HTMLElement) {
  const header = element('header', 'gallery-header');
  header.append(
    element('h1', '', 'Asset Gallery'),
    element('p', '', `Mùa ${context.setNumber} · Patch ${patch} · ${roster.length} tướng`),
  );

  const filters = element('div', 'gallery-filters');
  const searchLabel = element('label', '', 'Tìm tướng');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Tên hoặc API ID';
  searchLabel.append(search);
  const filterLabel = element('label', '', 'Trạng thái ảnh');
  const filter = element('select');
  filter.append(new Option('Tất cả trạng thái', ''));
  Object.entries(statusLabels).forEach(([value, label]) => filter.append(new Option(label, value)));
  filterLabel.append(filter);
  const result = element('output', 'gallery-results');
  result.setAttribute('aria-live', 'polite');
  filters.append(searchLabel, filterLabel, result);

  const coverage = element('dl', 'gallery-coverage');
  coverage.setAttribute('aria-label', 'Coverage theo loại ảnh');
  const totals = kinds.map(({ label }) => {
    const group = element('div');
    const value = element('dd');
    group.append(element('dt', '', label), value);
    coverage.append(group);
    return value;
  });

  const scroll = element('div', 'gallery-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', 'Bảng ảnh tướng');
  const table = element('table');
  table.setAttribute('aria-label', 'Hình ảnh tướng Set 19');
  const heading = element('tr');
  for (const label of ['Tướng', ...kinds.map(kind => kind.label)]) {
    const column = element('th', '', label);
    column.scope = 'col';
    heading.append(column);
  }
  const head = element('thead');
  head.append(heading);
  const body = element('tbody');

  const rows = roster.map(champion => {
    const row = element('tr');
    row.dataset.apiId = champion.apiName;
    row.dataset.cost = String(champion.cost);
    const name = element('th', 'asset-identity');
    name.scope = 'row';
    name.append(
      element('span', 'asset-name', champion.name),
      element('code', '', champion.apiName),
      element('small', '', `${champion.cost} vàng · Set ${context.setNumber} · ${patch}`),
    );
    if (champion.variantId) name.append(element('small', '', `Variant ${champion.variantId}`));
    const images = kinds.map(({ id }) => buildArtCell(champion, id, refresh));
    row.append(name, ...images);
    body.append(row);
    return { row, images, term: normalize(`${champion.name} ${champion.apiName} ${champion.variantId ?? ''}`) };
  });

  const empty = element('p', 'gallery-empty', 'Không có tướng khớp bộ lọc.');
  table.append(head, body);
  scroll.append(table);
  root.append(header, filters, coverage, element('p', 'gallery-scroll-hint', 'Cuộn ngang để xem đủ các loại ảnh.'), scroll, empty);

  function refresh() {
    const query = normalize(search.value);
    const wantedStatus = filter.value;
    let visible = 0;
    for (const { row, images, term } of rows) {
      const matches = term.includes(query) && (!wantedStatus || images.some(cell => cell.dataset.status === wantedStatus));
      row.hidden = !matches;
      if (matches) visible++;
    }
    result.textContent = `${visible}/${rows.length} tướng`;
    empty.hidden = visible > 0;
    totals.forEach((total, index) => {
      const statuses = rows.map(({ images }) => images[index].dataset.status);
      const verified = statuses.filter(status => status === 'verified').length;
      const provisional = statuses.filter(status => status === 'provisional').length;
      total.textContent = `${verified}/${rows.length} Live · ${provisional} PBE · ${rows.length - verified - provisional} cần kiểm`;
    });
  }

  search.addEventListener('input', refresh);
  filter.addEventListener('change', refresh);
  refresh();
}

const root = document.getElementById('asset-gallery');
if (root) start(root);
