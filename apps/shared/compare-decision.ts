import { confirmedRequirements, normalizeShoppingText, parseShoppingBudget, publicSpecs, sameProductType, shoppingType, type ShoppingCard } from './shopping-tools';

export function matchesProductName(name: string, query: string) {
  const normalized = normalizeShoppingText(name);
  return normalizeShoppingText(query).split(' ').filter(Boolean).every(term => normalized.includes(term));
}

export function compareDecision<T extends ShoppingCard>(products: T[], need: string, explicitBudget: number | null) {
  const text = normalizeShoppingText(need);
  const budget = explicitBudget ?? parseShoppingBudget(need);
  const money = (amount: number) => `${amount.toLocaleString('vi-VN')} ₫`;
  const mentionedTypes = [...new Set(products.map(product => shoppingType(product.name)).filter((type): type is string => Boolean(type)))]
    .filter(type => ` ${text} `.includes(` ${type} `));
  const targetType = mentionedTypes.length > 1 ? null : shoppingType(need);
  const originalNeed = need.toLowerCase().normalize('NFC');
  const negatedMechanical = /\b(khong|khong can|khong muon|khong thich) ban phim co\b/.test(text);
  const mechanical = /\bban phim co\b/.test(text) && !originalNeed.includes('bàn phím có') && !negatedMechanical;
  const work = /\b(lap trinh|sinh vien|hoc tap|lam viec|van phong)\b/.test(text) && !/\bkhong (can |muon )?(lap trinh|hoc tap|lam viec)\b/.test(text);
  const explicitCriteria = [
    { id: 'waterproof', pattern: /\b(chong nuoc|khang nuoc|chong tham)\b/ },
    { id: 'long_battery', pattern: /\b(pin lau|thoi luong pin cao)\b/ },
    { id: 'lightweight', pattern: /\b(nhe|de mang theo)\b/ },
    { id: 'sports_ready', pattern: /\b(chay bo|the thao|tap luyen)\b/ },
  ].filter(criterion => criterion.pattern.test(text) && !/\bkhong\b/.test(text)).map(criterion => criterion.id);
  const supportedNeed = Boolean(targetType || mechanical || work || explicitCriteria.length);
  const rows = products.map(product => {
    const specs = publicSpecs(product.attributes);
    const typeMatch = targetType === null || shoppingType(product.name) === targetType;
    const mechanicalMatch = /(?:^|\s)bàn phím cơ(?:\s|$)/u.test(product.name.toLowerCase().normalize('NFC')) ||
      specs.some(spec => spec.value.split(',').some(value => value.trim().toLowerCase().normalize('NFC') === 'phím cơ'));
    const workMatch = confirmedRequirements(product, ['work_study']).length > 0;
    const missingCriteria = explicitCriteria.filter(criterion => !confirmedRequirements(product,[criterion]).length);
    const price = Number(product.price_amount);
    const withinBudget = budget === null ? null : price <= budget;
    const advantages = specs.slice(0, 5).map(spec => `${spec.key}: ${spec.value}`);
    if (product.in_stock) advantages.push('Còn hàng.');
    if (withinBudget === true) advantages.push(`Nằm trong ngân sách (còn ${money(budget! - price)}).`);
    const limits: string[] = [];
    if (!product.in_stock) limits.push('Hiện hết hàng.');
    if (withinBudget === false) limits.push(`Vượt ngân sách ${money(price - budget!)}.`);
    if (!typeMatch) limits.push('Khác loại mặt hàng được nhận diện trong nhu cầu.');
    if (mechanical && !mechanicalMatch) limits.push('Chưa xác nhận đây là bàn phím cơ.');
    if (work && !workMatch) limits.push('Chưa có công dụng học tập/làm việc được công bố rõ.');
    if (work && text.includes('lap trinh') && shoppingType(product.name) === 'ban phim') limits.push('Chưa xác nhận trải nghiệm gõ phím, độ thoải mái hoặc hiệu năng khi lập trình.');
    if (missingCriteria.length) limits.push('Chưa xác nhận đầy đủ tính năng bạn yêu cầu.');
    if (shoppingType(product.name) === 'ban phim') {
      const keys = specs.map(spec => normalizeShoppingText(spec.key));
      if (!keys.some(key => key.includes('ket noi'))) limits.push('Chưa có chuẩn kết nối được xác nhận.');
      if (!keys.some(key => /switch|loai phim/.test(key))) limits.push('Chưa có loại switch/phím được xác nhận.');
    }
    if (!specs.length) limits.push('Chưa có thông số kỹ thuật.');
    if (!product.description?.trim()) limits.push('Chưa có mô tả chi tiết.');
    const matched = typeMatch && (!mechanical || mechanicalMatch) && (!work || workMatch) && !missingCriteria.length;
    const suitability = !supportedNeed ? 'Chưa nhận diện được nhu cầu cụ thể; xem thông tin công bố.' :
      matched ? 'Khớp các điều kiện đã nhận diện từ nhu cầu.' : 'Còn điều kiện chưa phù hợp hoặc chưa có thông tin xác nhận.';
    return { product, advantages, limits, suitability, withinBudget, matched, price };
  });
  const candidates = rows.filter(row => row.product.in_stock && row.withinBudget !== false).sort((a,b) => a.price-b.price);
  const matching = candidates.filter(row => row.matched);
  const winner = supportedNeed ? matching[0] : candidates[0];
  const differences = rows.length >= 2 ? [
    `Chênh lệch giá giữa sản phẩm rẻ nhất và đắt nhất: ${money(Math.max(...rows.map(row => row.price))-Math.min(...rows.map(row => row.price)))}.`,
    ...(rows.every(row => sameProductType(rows[0].product,row.product)) ? [] : ['Các sản phẩm khác loại. So sánh theo nhu cầu, giá, ngân sách và tồn kho; không xếp hạng chất lượng chung.']),
  ] : [];
  if (rows.length >= 2 && rows.every(row => sameProductType(rows[0].product,row.product))) {
    const specs = rows.map(row => new Map(publicSpecs(row.product.attributes).map(spec => [spec.key,spec.value])));
    for (const key of new Set(specs.flatMap(fields => [...fields.keys()]))) {
      const values = specs.map(fields => fields.get(key) ?? 'Chưa có thông tin');
      if (new Set(values).size > 1) differences.push(`${key}: ${rows.map((row,index) => `${row.product.name}: ${values[index]}`).join('; ')}.`);
    }
  }
  let reason = 'Chọn từ 2 đến 4 sản phẩm để phân tích.';
  if (rows.length >= 2) {
    if (!winner) reason = candidates.length ? 'Chưa đủ dữ liệu để xác nhận một sản phẩm đáp ứng nhu cầu đã nhận diện. Kiểm tra các thông tin còn thiếu trước khi mua.' : 'Không có sản phẩm còn hàng đáp ứng ngân sách hiện tại.';
    else reason = `Có thể cân nhắc ${winner.product.name} vì ${supportedNeed ? 'khớp các điều kiện đã nhận diện, ' : ''}còn hàng${budget !== null ? ', nằm trong ngân sách' : ''} và có giá thấp nhất trong các lựa chọn phù hợp với các điều kiện này. ${supportedNeed ? '' : 'Mức phù hợp với nhu cầu cụ thể chưa được xác nhận. '}Đây là gợi ý có điều kiện; cần kiểm tra thông số chưa xác nhận.`;
  }
  return {budget, rows, differences, recommendation: rows.length >= 2 ? winner?.product ?? null : null, reason};
}
