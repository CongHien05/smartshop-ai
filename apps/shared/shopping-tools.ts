export type ShoppingCard = {
  id: string; name: string; category_id: string; shop_id: string;
  price_amount: string; in_stock: boolean;
  description?: string | null; attributes?: Record<string, unknown>;
};

export async function readAllPages<T extends { id: string }>(
  load: (cursor?: string) => Promise<{ items: T[]; next_cursor: string | null }>,
): Promise<T[]> {
  const items = new Map<string, T>();
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await load(cursor);
    for (const item of page.items) items.set(item.id, item);
    cursor = page.next_cursor ?? undefined;
    if (cursor && seen.has(cursor)) throw new Error('Không thể tải đầy đủ danh mục.');
    if (cursor) seen.add(cursor);
  } while (cursor);
  return [...items.values()];
}

export function normalizeShoppingText(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

const TYPES = [
  ['tai nghe', 'headphone', 'earphone'], ['cap usb c', 'cap ben usb c', 'cap sac', 'day sac'],
  ['bo chia cong', 'hub usb c'], ['ban phim', 'keyboard'], ['chuot', 'mouse'], ['loa', 'speaker'],
  ['ao thun', 'ao phong'], ['ao khoac', 'hoodie'], ['ao so mi'], ['ao'], ['quan'],
  ['giay the thao', 'giay chay bo'], ['giay', 'sneaker'], ['ba lo', 'balo'], ['tui'],
  ['dong ho'], ['webcam'], ['den ban', 'den'], ['day nhay'], ['rubik'], ['bat tra', 'chen tra'],
  ['binh gom', 'binh su'], ['gio dan', 'gio co', 'gio soi', 'gio mini'], ['son duong'], ['son mong tay'],
  ['xa phong'], ['but chi', 'but may'], ['so tay', 'so cham'], ['guong'], ['tranh'],
] as const;

function containsPhrase(text: string, word: string) {
  return ` ${text} `.includes(` ${word} `);
}

export function shoppingType(name: string): string | null {
  const text = normalizeShoppingText(name);
  const original = name.toLowerCase().normalize('NFC');
  return TYPES.find(aliases => {
    if (aliases[0].startsWith('giay') && /\bgiấy\b/u.test(original) && !original.includes('giày')) return false;
    return aliases.some(alias => containsPhrase(text, alias));
  })?.[0] ?? null;
}

export function sameProductType(a: ShoppingCard, b: ShoppingCard) {
  const type = shoppingType(a.name);
  return type !== null && type === shoppingType(b.name) && a.category_id === b.category_id;
}

const META_KEYS = new Set(['demo sku', 'demo sprint', 'image source', 'anh', 'qa run', 'source', 'source url', 'license', 'sha 256', 'storage path', 'id', 'brand', 'thuong hieu', 'sku']);
const SPEC_NAMES: Record<string,string> = {
  color:'Màu sắc', colour:'Màu sắc', mau:'Màu sắc', 'mau sac':'Màu sắc',
  size:'Kích cỡ', sizes:'Kích cỡ', co:'Kích cỡ', 'kich co':'Kích cỡ',
  material:'Chất liệu', 'chat lieu':'Chất liệu', fabric:'Chất liệu', vai:'Chất liệu',
  usage:'Công dụng', 'cong dung':'Công dụng', features:'Đặc điểm', 'dac diem':'Đặc điểm',
  connection:'Kết nối', waterproof:'Kháng nước', 'water resistance':'Kháng nước', battery:'Pin',
};
export function publicSpecs(attributes: Record<string, unknown> = {}) {
  const specs = new Map<string,string>();
  for (const [key,value] of Object.entries(attributes)) {
    const normalized = normalizeShoppingText(key);
    if (META_KEYS.has(normalized) || value == null || value === '') continue;
    const items = (Array.isArray(value) ? value : [value]).filter(v => ['string','number','boolean'].includes(typeof v));
    const label = SPEC_NAMES[normalized] ?? key;
    if (items.length) {
      const valueText = items.map(v => typeof v === 'boolean' ? (v ? 'Có' : 'Không') : String(v)).join(', ');
      const old = specs.get(label);
      specs.set(label, old && old !== valueText ? `${old}; ${valueText}` : valueText);
    }
  }
  return [...specs].map(([key,value]) => ({key,value}));
}

const REQUIREMENTS: Record<string, readonly string[]> = {
  waterproof: ['chong nuoc', 'khang nuoc', 'chong tham'],
  long_battery: ['pin lau', 'thoi luong pin cao'],
  lightweight: ['nhe', 'de mang theo'],
  sports_ready: ['the thao', 'chay bo', 'tap luyen'],
  work_study: ['lam viec', 'hoc tap', 'hoc online'],
};
export function confirmedRequirements(product: ShoppingCard, requested: string[]) {
  // Only explicitly published attribute values contribute; no inference from loose description tokens.
  const fields = Object.entries(product.attributes ?? {}).filter(([key]) => {
    const k = normalizeShoppingText(key);
    return ['usage','cong dung','dac diem','features','waterproof','water resistance','lightweight','battery','sports ready','work study'].includes(k);
  });
  return requested.filter(id => fields.some(([key, value]) => {
    const k = normalizeShoppingText(key);
    if (typeof value === 'boolean') return value && k === normalizeShoppingText(id);
    const phrases = (Array.isArray(value) ? value : [value]).map(v => normalizeShoppingText(String(v)));
    return phrases.some(phrase => !/\b(khong|chua|khong ro|not|no|unknown)\b/.test(phrase) &&
      (REQUIREMENTS[id] ?? []).some(term => phrase === term || phrase === `phu hop ${term}` || phrase === `dung cho ${term}`));
  }));
}

export function parseShoppingBudget(text: string): number | null {
  const clean = text.toLowerCase().normalize('NFC');
  const scaled = clean.match(/(\d+(?:[.,]\d+)?)\s*(triệu|tr\b|nghìn|ngàn|k\b)/u);
  if (scaled) return Math.round(Number(scaled[1].replace(',', '.')) * (/triệu|^tr$/.test(scaled[2]) ? 1_000_000 : 1_000));
  const amount = clean.match(/(\d{1,3}(?:[.,]\d{3})+|\d+)\s*(?:đồng|vnd|₫|đ\b)/u);
  return amount ? Number(amount[1].replace(/[.,]/g,'')) : null;
}

export const SHOPPING_MISSIONS = ['700k mua tai nghe và cáp USB-C', '600k mua áo thun và giày', '1 triệu mua tai nghe và giày'];
const TYPE_LABELS: Record<string,string> = {
  'tai nghe':'tai nghe','cap usb c':'cáp USB-C','bo chia cong':'bộ chia cổng','ban phim':'bàn phím',
  chuot:'chuột',loa:'loa','ao thun':'áo thun','ao khoac':'áo khoác','ao so mi':'áo sơ mi',ao:'áo',quan:'quần',
  'giay the thao':'giày thể thao',giay:'giày','ba lo':'ba lô',tui:'túi','dong ho':'đồng hồ',webcam:'webcam','den ban':'đèn bàn',
  'day nhay':'dây nhảy',rubik:'Rubik','bat tra':'bát trà','binh gom':'bình gốm','gio dan':'giỏ đan',
  'son duong':'son dưỡng','son mong tay':'sơn móng tay','xa phong':'xà phòng','but chi':'bút','so tay':'sổ tay',guong:'gương',tranh:'tranh',
};

export function planShopping<T extends ShoppingCard>(params: {
  text: string; budget: number | null; products: T[]; shops: ReadonlyMap<string,string>;
  categoryIds?: string[]; categoryNames?: ReadonlyMap<string,string>; requirements?: string[];
}) {
  const text = normalizeShoppingText(params.text);
  const budget = params.budget ?? parseShoppingBudget(params.text);
  // Consume longer phrases before generic types so "áo thun" does not also request "áo".
  let remaining = ` ${text} `;
  const needs: typeof TYPES[number][] = [];
  for (const aliases of TYPES) {
    if (aliases[0].startsWith('giay') && params.text.toLowerCase().normalize('NFC').includes('giấy') && !params.text.toLowerCase().normalize('NFC').includes('giày')) continue;
    const match = aliases.find(alias => remaining.includes(` ${alias} `));
    if (!match) continue;
    needs.push(aliases);
    remaining = remaining.replaceAll(` ${match} `, ' ');
  }
  const selected: T[] = [];
  const missing: string[] = [];
  const available = params.products.filter(p => p.in_stock).sort((a,b) => Number(a.price_amount)-Number(b.price_amount));
  const choose = (candidates: T[], label: string) => {
    const pick = candidates.find(p => !selected.some(s => s.id === p.id));
    if (pick) selected.push(pick); else missing.push(`Chưa tìm thấy mặt hàng phù hợp: ${label}.`);
  };
  for (const aliases of needs) {
    const kind = aliases[0];
    choose(available.filter(p => {
      const productKind = shoppingType(p.name);
      if (kind === 'giay') return productKind === 'giay' || productKind === 'giay the thao';
      if (kind === 'ao') return productKind?.startsWith('ao ') || productKind === 'ao';
      return productKind === kind;
    }), TYPE_LABELS[kind] ?? kind);
  }
  for (const id of params.categoryIds ?? []) {
    if (!selected.some(p => p.category_id === id)) choose(available.filter(p => p.category_id === id), params.categoryNames?.get(id) ?? 'danh mục đã chọn');
  }
  if (!needs.length && !(params.categoryIds?.length)) missing.push('Hãy nêu loại mặt hàng bạn muốn mua.');
  const totalVnd = selected.reduce((sum, p) => sum + Number(p.price_amount), 0);
  const groups = new Map<string,{shopId:string;shopName:string;products:T[];subtotalVnd:number}>();
  for (const p of selected) {
    const group = groups.get(p.shop_id) ?? {shopId:p.shop_id,shopName:params.shops.get(p.shop_id) ?? 'Cửa hàng',products:[],subtotalVnd:0};
    group.products.push(p); group.subtotalVnd += Number(p.price_amount); groups.set(p.shop_id,group);
  }
  const sellerGroups = [...groups.values()];
  const withinBudget = selected.length && budget !== null ? totalVnd <= budget : null;
  const tradeOffs = [];
  if (missing.length) tradeOffs.push('Kế hoạch chưa đáp ứng đầy đủ nhu cầu.');
  if (withinBudget === false) tradeOffs.push(`Tổng tiền vượt ngân sách ${(totalVnd-budget!).toLocaleString('vi-VN')} ₫.`);
  if (sellerGroups.length > 1) tradeOffs.push(`Cần thanh toán riêng ${sellerGroups.length} cửa hàng.`);
  if (params.requirements?.length && selected.some(p => confirmedRequirements(p,params.requirements!).length < params.requirements!.length)) tradeOffs.push('Chưa có đủ thông tin xác nhận các tiêu chí ưu tiên.');
  if (!selected.length) tradeOffs.push('Chưa lập được phương án mua sắm.');
  if (!tradeOffs.length) tradeOffs.push('Đã tìm được các món theo nhu cầu đã nhận diện.');
  return {selected, totalVnd, budgetVnd:budget, withinBudget, unfulfilledNeeds:missing, tradeOffs, sellerGroups};
}
