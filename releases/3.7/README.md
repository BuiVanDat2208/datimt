# IMT Management 3.7

- **Thành viên** cho phép quản trị viên tạo tài khoản quản lý hoặc đổi quyền tài khoản đang có. Đổi quyền sẽ đăng xuất tài khoản đó.
- **Biên bản** dùng thư mục chung làm dự án. Quản trị viên hoặc quản lý tạo thư mục và phân công từng nhân viên. **Chỉ xem** dành cho biên bản. **Tạo và sửa** cho phép làm biên bản, chấm công nhóm và gửi phiếu tài chính. Trong **Chấm công**, chọn đúng dự án rồi xác nhận tên công trình. Phiếu cũ không gắn dự án vẫn xem được.
- **Kho → Nhập kho** để tạo mặt hàng. Dùng mã riêng cho từng máy cần theo dõi. Khi mượn, chọn số lượng, hạn trả, mục đích và chụp ảnh. Mở phiếu mượn để chụp ảnh trả đủ. Đồ chỉ nhập lại sau khi một quản lý khác hoặc quản trị viên xác nhận. Khi bị từ chối, phiếu quay lại trạng thái đang mượn.
- **Thu chi → Lập phiếu** để đề nghị tạm ứng hoặc nộp ảnh hóa đơn, chứng từ kèm từng dòng và đơn giá bằng đồng. Một phiếu cho mỗi hóa đơn. Tạm ứng chỉ duyệt sau khi giao tiền. Hệ thống ghi sổ, không chuyển khoản. Chỉ các phiếu chi đã duyệt được tính vào chi phí. Xem số ứng còn lại bằng tiền đã ứng trừ chi và hoàn ứng, với giả định các khoản chi đều sử dụng tiền ứng. Số âm thể hiện phần chi vượt ứng. Khoản thu được báo cáo riêng.
- Nhân viên chỉ thấy phiếu của mình trong dự án được giao. Quản lý thấy các dự án chung, báo cáo, sổ kho và ca đã gửi. Người lập không được duyệt phiếu tài chính hoặc xác nhận đồ mình trả. Quản trị viên giữ quyền quản lý tài khoản và nhật ký tải biên bản.

### Cài đặt và nhắc hạn

- [Web IMT Management](https://datimt-scan-v2.onrender.com/) hiển thị nhắc quá hạn trong ứng dụng. Mở phiếu đang mượn và nhập tệp lịch .ics để nhận lời nhắc từ ứng dụng lịch. Nếu trả sớm, cần xóa lịch đã nhập.
- [Android 3.7 đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.7.0/IMT_Management_3.7.apk) cập nhật được từ APK 3.5 cùng chữ ký. SHA-256 `ae21d514e9a4c699f7be1d678988ce6a0d7806b652f8cfceb2f43f371df28bc8`.
- [Bản iOS chưa ký](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.7.0) cần ký bằng tài khoản Apple phù hợp trước khi cài. Có thể dùng web trên Safari ngay.
- Bản cài 3.7 đặt lịch cục bộ trên điện thoại. Cho phép thông báo khi mượn hoặc mở phiếu và bấm **Bật nhắc trên máy**. Khi trả trên thiết bị khác, mở lại ứng dụng để đồng bộ. Đăng xuất xóa lịch trên thiết bị. Android nhắc lại theo ngày và có thể bị hệ điều hành trì hoãn. iOS lên lịch tối đa 60 thông báo gần nhất cho tối đa ba lần mỗi phiếu sau mỗi lần đồng bộ.
