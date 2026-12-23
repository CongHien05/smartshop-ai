import test from 'node:test';
import assert from 'node:assert/strict';
import { compareDecision, matchesProductName } from './compare-decision';

const keyboard = { id: 'g300', name: 'Bàn Phím G300', category_id: 'tech', shop_id: 'a', price_amount: '150000', in_stock: true, description: 'Dùng để nhập văn bản, học tập và làm việc.', attributes: {usage: ['học tập', 'làm việc'], features: ['Đèn nhiều màu trong ảnh']} };
const mechanical = {...keyboard, id: 'cream', name:'Bàn phím cơ nhỏ gọn màu kem', price_amount:'849000', attributes:{usage:['học tập','làm việc'], features:['Phím cơ']}};
test('tìm tên có dấu/không dấu và nhiều từ', () => {
  assert.ok(matchesProductName(mechanical.name,'ban phim kem'));
  assert.ok(matchesProductName(keyboard.name,'bàn phím G300'));
  assert.ok(!matchesProductName(keyboard.name,'tai nghe'));
});
test('lập trình 500k và ưu tiên cơ 1 triệu', () => {
  const a = compareDecision([keyboard,mechanical],'Tôi là sinh viên IT, cần bàn phím để lập trình, ngân sách 500k',null);
  assert.equal(a.budget,500000); assert.equal(a.recommendation?.id,'g300'); assert.ok(a.rows[1].limits.some(v => v.includes('Vượt ngân sách')));
  const b = compareDecision([keyboard,mechanical],'Ưu tiên bàn phím cơ, ngân sách 1 triệu',null);
  assert.equal(b.recommendation?.id,'cream'); assert.ok(b.rows[0].limits.some(v => v.includes('Chưa xác nhận')));
  assert.ok(b.rows[1].limits.some(v => v.includes('switch')));
  assert.equal(compareDecision([keyboard,mechanical],'Ưu tiên bàn phím cơ dưới 500k',null).recommendation,null);
});
test('khác nhóm sản phẩm, ngân sách và dữ liệu chưa xác minh', () => {
  const shoe = {...keyboard,id:'shoe',name:'Giày vải thấp cổ màu ngà',category_id:'fashion',price_amount:'359000',attributes:{}};
  const headphone = {...keyboard,id:'headphone',name:'Tai nghe chụp tai đệm đen',price_amount:'579000',attributes:{}};
  const a = compareDecision([shoe,headphone],'Ngân sách 500k',null);
  assert.equal(a.recommendation?.id,'shoe'); assert.ok(a.differences.some(v => v.includes('khác loại')));
  assert.equal(compareDecision([shoe,headphone],'Cần tai nghe chống nước, ngân sách 1 triệu',null).recommendation,null);
  assert.equal(compareDecision([shoe,headphone],'500k',100000).recommendation,null);
});
