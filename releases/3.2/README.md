# DatIMT 3.2

[**Mở web**](https://datimt-scan-v2.onrender.com/) · [Tệp phát hành](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.2.0)

**Android** — Tải `DatIMT_3.2.apk` và cài đè lên bản 3.0 để dùng trình chọn nhiều ảnh mới. Không cần gỡ bản cũ. SHA-256 của APK là `5ac7a02ff4288ce1862f424f5806d4612fb2a15e1ca1f89a686a11c5c34fdb71`.

**iPhone và iPad** — Mở web trong Safari, chọn **Chia sẻ → Thêm vào Màn hình chính**. Gói `DatIMT_3.2_iOS_UNSIGNED.ipa` chưa ký, dành cho người triển khai. Để cài bản gốc trên thiết bị cần ký bằng tài khoản Apple và hồ sơ cấp phép phù hợp. Mã nguồn Xcode có trong `DatIMT_3.2_iOS_Source.zip`.

## Nối dòng và đọc nhiều ảnh

- Mở biên bản Excel và chọn **Chụp / đọc AI → Nối tiếp → Chọn nhiều ảnh**. Chọn tối đa 10 tệp mỗi đợt. Bạn có thể chụp lần lượt, bỏ hoặc đổi thứ tự ảnh trước khi đọc. Mỗi ảnh được kiểm tra chiều chữ riêng.
- Bấm **Đọc bằng Gemini** một lần cho cả đợt. Ứng dụng xử lý lần lượt và tính hạn mức theo từng lượt đọc. Mỗi ảnh ở chế độ đọc hai lần dùng hai lượt. So sánh với ảnh, sửa các ô cần thiết rồi xác nhận từng tệp theo thứ tự muốn ghi. Đợi thông báo đã lưu trước khi đóng. Dữ liệu chưa xác nhận sẽ mất nếu đóng đợt.
- Các dòng mới nối sau dòng cuối có dữ liệu trên cùng trang. Khi hết dòng, ứng dụng mở rộng các bảng hỗ trợ trước phần nhận xét và chữ ký. Dùng **Thêm dòng** khi nhập tay. Chọn **Đối chiếu và sửa** để kiểm tra ảnh của một dòng cũ và tránh thêm bản trùng.
- Hỗ trợ bảng lặp của mẫu VRV/VRF, nghiệm thu, nhật ký hiện trường, kiểm tra chất lượng và phiếu nhập kho. Mẫu Excel có bố cục hoặc công thức riêng có thể cần thêm dòng trống trong mẫu gốc. Word và PDF vẫn điền theo vị trí.
- Trên điện thoại, chọn **Từng dòng** để xem số đo, chạm một thẻ để xem đủ các cột. Chọn **Bảng Excel** để xem toàn trang. Quản trị viên xem lại từng ảnh và kết quả tại **Nhật ký tải lên**. AI có thể đọc sai chữ hoặc số đo, hãy đối chiếu trước khi chốt.
