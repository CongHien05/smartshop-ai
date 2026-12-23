import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmedRequirements, planShopping, publicSpecs, readAllPages, sameProductType } from './shopping-tools';

const card = (id:string,name:string,price:number,shop_id='a',category_id='tech') => ({
  id,name,price_amount:String(price),shop_id,category_id,in_stock:true,
});
const products = [card('1','Tai nghe chụp tai',579000),card('2','Cáp bện USB-C hai đầu',119000),
  card('3','Áo thun cổ tròn',149000,'b','fashion'),card('4','Giày vải thấp cổ',359000,'b','fashion'),
  card('5','Sổ tay giấy tái chế',19000,'b','stationery')];
const shops = new Map([['a','Cửa hàng A'],['b','Cửa hàng B']]);

test('Vietnamese shopping plans use actual candidates, totals and shop groups', () => {
  for (const [text,total,groups] of [['700k mua tai nghe và cáp USB-C',698000,1],['600 nghìn mua áo thun và giày',508000,1],['1 triệu mua tai nghe và giày',938000,2]] as const) {
    const plan = planShopping({text,budget:null,products,shops});
    assert.equal(plan.totalVnd,total);
    assert.equal(plan.sellerGroups.length,groups);
    assert.equal(plan.withinBudget,true);
    assert.deepEqual(plan.unfulfilledNeeds,[]);
  }
  const missing = planShopping({text:'200.000 đồng mua webcam',budget:null,products,shops});
  assert.equal(missing.budgetVnd,200000);
  assert.equal(missing.withinBudget,null);
  assert.equal(missing.selected.length,0);
  assert.equal(planShopping({text:'900k mua giày thể thao',budget:null,products,shops}).selected.length,0);
});

test('comparison distinguishes known specifications, missing values and different types', () => {
  assert.deepEqual(publicSpecs({demo_sku:'x',demo_sprint:22,image_source:'x',Ảnh:'minh họa',color:'đen',waterproof:false}),[{key:'Màu sắc',value:'đen'},{key:'Kháng nước',value:'Không'}]);
  assert.deepEqual(confirmedRequirements({...products[1],attributes:{'Đặc điểm':['USB-C','Không chống nước']}},['long_battery','waterproof']),[]);
  assert.equal(sameProductType(products[0],products[1]),false);
  assert.equal(sameProductType(products[0],card('5','Tai nghe Bluetooth',199000)),true);
});

test('catalogue cursor pagination deduplicates and rejects repeated cursor', async () => {
  const items = await readAllPages(async cursor => cursor ? {items:[products[0],products[1]],next_cursor:null} : {items:[products[0]],next_cursor:'next'});
  assert.deepEqual(items.map(x=>x.id),['1','2']);
  await assert.rejects(readAllPages(async () => ({items:[],next_cursor:'same'})));
});
