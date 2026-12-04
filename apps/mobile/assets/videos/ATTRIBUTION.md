# Nguồn gốc & Giấy phép Video Dự phòng (Demo Mode)

- **Tệp:** `demo-cc0-fallback.mp4`
- **Nguồn gốc:** MDN Interactive Examples — `https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4`
- **Giấy phép:** CC0 1.0 Universal (Public Domain Dedication)
- **Thông số kỹ thuật đã kiểm tra:**
  - Container: MP4 (`ftyp`, `fastStart: moov` tại byte 36 trước `mdat` tại byte 4274)
  - Video codec: H.264 (`avc1`)
  - Audio codec: AAC (`mp4a`)
  - Dung lượng: ~1.1 MB (`1,128,375` bytes)
  - Thời lượng thực: `5.05` giây
- **Mục đích sử dụng:** Chỉ dùng làm luồng dự phòng cục bộ cho Demo Mode khi không tải được video từ mạng bên thứ ba; không phải video quay sản phẩm thương mại thật và không thay thế signed playback URL từ Backend ở Real Mode.
