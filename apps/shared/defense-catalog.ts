export const SHOPPING_PROMPTS = [
  'Có món công nghệ nào dưới 200k không?',
  'Gợi ý bát trà dưới 60 nghìn',
  'Gợi ý sản phẩm làm đẹp dưới 100.000 đồng',
];

export function displayCatalogLabel(label: string): string {
  return label
    .replace(/^Demo 18C\s*·\s*/i, '')
    .replace(/\s*\(Demo\)$/i, '')
    .replace(/^Sprint 16C Demo$/i, 'Văn phòng phẩm');
}
