
export type MockProduct = {
  id: string;
  name: string;
  category: string;
  price_amount: string;
  original_price?: string;
  icon: string;
  sold: number;
};

export const PRODUCTS: MockProduct[] = [
  { id: "p1", name: "Tai nghe Bluetooth Pro", category: "Công nghệ", price_amount: "449000", original_price: "690000", icon: "🎧", sold: 234 },
  { id: "p2", name: "Áo thun Cotton Premium", category: "Thời trang", price_amount: "159000", original_price: "249000", icon: "👕", sold: 578 },
  { id: "p3", name: "Đồng hồ thông minh", category: "Công nghệ", price_amount: "1290000", original_price: "1890000", icon: "⌚", sold: 128 },
  { id: "p4", name: "Giày thể thao Urban", category: "Thời trang", price_amount: "599000", original_price: "850000", icon: "👟", sold: 369 },
  { id: "p5", name: "Balo du lịch đa năng", category: "Phụ kiện", price_amount: "329000", icon: "🎒", sold: 142 },
  { id: "p6", name: "Đèn bàn LED hiện đại", category: "Gia dụng", price_amount: "219000", icon: "💡", sold: 95 },
  { id: "p7", name: "Máy ảnh kỹ thuật số", category: "Công nghệ", price_amount: "2490000", icon: "📷", sold: 67 },
  { id: "p8", name: "Túi xách thời trang", category: "Phụ kiện", price_amount: "389000", icon: "👜", sold: 218 },
];

export function formatVND(value: string) {
  return `${Number(value).toLocaleString("vi-VN")} ₫`;
}
