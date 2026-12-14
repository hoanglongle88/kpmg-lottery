# KPMG YEP Lucky Draw

Ứng dụng React + TypeScript để MC quay số từ danh sách Excel. File được đọc trực tiếp trong trình duyệt.

## Chạy ứng dụng

```bash
npm install
npm run dev
```

## Cấu trúc file Excel

Trang tính đầu tiên chỉ cần hai cột `STT` và `Số vé`. STT phải có giá trị và không trùng; số vé gồm đúng 4 chữ số. Nếu Excel lưu số 42 dưới dạng số, ứng dụng hiểu là `0042`. File có STT hoặc số vé trùng, hay dòng không hợp lệ, sẽ bị từ chối để MC sửa trước khi quay.

Chọn một file `.xlsx`, `.xls` hoặc `.csv`. Nút **Tải file mẫu** tạo một bảng trống có sẵn tiêu đề cột. Danh sách và kết quả phiên quay được lưu trên chính trình duyệt của MC để có thể tiếp tục sau khi tải lại trang; dữ liệu không được gửi lên máy chủ.

Mỗi lượt chọn ngẫu nhiên một vé chưa trúng trong danh sách đã nạp. Bốn ô dừng lần lượt theo số vé đó; khi trúng, số chuyển sang vàng và phóng to thu nhỏ, màn hình chỉ hiện “Congratulation”. Vé đã trúng không được chọn lại cho đến khi đặt lại lượt quay hoặc nạp danh sách mới.

Việc chọn vé dùng `crypto.getRandomValues()` và cách chọn chỉ số tránh lệch xác suất. Ứng dụng tính SHA-256 của file import, ghi lại danh sách vé hợp lệ, từng kết quả, thao tác đặt lại và xóa phiên. Mục **Lịch sử** có nút tải nhật ký JSON. Nhật ký được lưu trong bộ nhớ trình duyệt (`localStorage`) cho đến khi MC xóa trong mục **Hệ thống**; nó chứa STT và số vé. Nhật ký giúp đối chiếu nhưng không phải bằng chứng chống sửa đổi độc lập.

```bash
npm run build
npm run preview
```

## Trình chiếu trên sân khấu

Bấm **Điều khiển** ở góc phải để nạp danh sách và xem lịch sử. Đóng bảng để chỉ hiển thị phần quay số cho khán giả. Nút bật hoặc tắt toàn màn hình nằm trong mục **Hệ thống**. Nền `public/desert-stage.png` được tạo từ ảnh tham chiếu sa mạc do người dùng cung cấp bằng công cụ imagegen; logo `public/kpmg-logo.svg` là tài sản SVG KPMG từ Wikimedia Commons.

## Nhạc nền

Trong bảng điều khiển MC, mục **Nhạc nền** cho phép chọn file âm thanh từ thiết bị, phát hoặc tạm dừng, điều chỉnh âm lượng và đổi hoặc gỡ bài. Nhạc phát lặp và tiếp tục khi đóng bảng điều khiển. MC cần bấm **Phát nhạc** sau khi chọn file; trình duyệt không tự phát âm thanh trước thao tác của người dùng. File nhạc chỉ được đọc trong phiên trình duyệt hiện tại.

## Các mục trong bảng điều khiển MC

- **Quay số:** nạp Excel, tải file mẫu và xem số vé đã nạp/còn lại.
- **Lịch sử:** xem số vé trúng và đặt lại lịch sử quay.
- **Hệ thống:** bật toàn màn hình, quản lý nhạc nền và xóa dữ liệu phiên quay.
- **In vé:** nạp Excel có cột `STT`, `Số vé` riêng với phiên quay, xem trước và đối chiếu danh sách, rồi mở bản in A4 dọc. Mỗi trang có tối đa 4 vé kích thước thật **15 × 5,5 cm**. Trong trang in, chọn **In / Lưu PDF**, tỷ lệ **100%** và tắt đầu trang/chân trang của trình duyệt. Vé nằm trên nền trong suốt, không có nền navy của ảnh mẫu. Chữ số dùng đường vector để không phụ thuộc font trên máy in.
- **In phôi bảng:** trong mục **In ấn**, chọn **In phôi bảng** để tải PDF một trang khổ thành phẩm **1200 × 2000 mm** từ `Phôi bảng.jpg`. PDF nhúng nguyên JPEG, không nén lại và không thêm viền/bleed. Ảnh nguồn 1536 × 2560 px đạt khoảng 32,5 dpi tại khổ này; cần file thiết kế gốc độ phân giải cao nếu xưởng yêu cầu bản in sắc nét hơn.

Artwork in vé ở `public/ticket-blank.png` được làm sạch từ `Phôi vé.PNG`: bỏ nền ngoài và chừa vùng số để chèn số vé dạng đường vector. Vùng ảnh hữu dụng khi in ở kích thước thật đạt khoảng **300 dpi**. Artwork được nới theo chiều ngang để đạt khổ 15 × 5,5 cm. Bản in dùng RGB và không có bleed/đường bế riêng; nếu gửi xưởng in offset hoặc cần bế theo khuôn, nên đối chiếu mẫu giấy và yêu cầu bleed/CMYK của xưởng trước khi sản xuất hàng loạt.

Viền ngoài, nét đứt và đường xé của phôi in dùng màu **#C5A049**. Số vé dùng nét vector từ Alfa Slab One (heavy slab serif); dòng `YEAR END PARTY 2026` dùng nét vector từ Libre Baskerville Bold (classic bold serif). Font nguồn và giấy phép OFL nằm trong `src/assets/ticket-fonts/`. Các phần chữ còn lại cùng logo KPMG được giữ theo artwork tham chiếu: `WONDER WEST` kiểu slab serif hẹp, `YOUR LUCKY NUMBER` serif đậm, `DANANG / KPMG DANANG` sans serif, KPMG là logotype gốc.
