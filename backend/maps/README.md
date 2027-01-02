## Địa giới tham khảo

Nguồn [Vietnamese Provinces Database](https://github.com/thanglequoc/vietnamese-provinces-database/tree/8b78ba5118715e1fa81769286724db79346abf52), giấy phép MIT trong tệp LICENSE. Bản đồ dùng các đa giác từ geojson_11Mar2026.zip. Bảng tên lấy từ vn_only_simplified_json_generated_data_vn_units_minified.json cùng phiên bản. Khóa nội bộ là số thư mục tỉnh kèm số tệp xã trong gói đã kiểm tra SHA-256, không phải mã hành chính. Tên trùng hoặc khác chính tả được đối chiếu bằng tọa độ ranh giới trong json/geojson.

Docker tạo chỉ mục một lần khi dựng ảnh máy chủ. Khi chạy trực tiếp với Python 3.11+, dùng lệnh bên dưới từ thư mục gốc. Nếu thiếu bản đồ hoặc nằm sát ranh, ứng dụng vẫn ghi tọa độ và thông báo giới hạn. Không dùng dữ liệu này để xác nhận địa giới pháp lý hoặc suy ra số nhà.

```bash
python backend/maps/build.py /tmp/imt-wards.zip backend/boundaries
```
