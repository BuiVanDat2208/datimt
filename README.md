# IMT Management 3.9.1 · Sổ biên bản dùng chung

[**Mở ứng dụng**](https://datimt-scan-v2.onrender.com/) · [Web](web/) · [Máy chủ](backend/app/) · [Android](Mobile/Android/) · [iOS](Mobile/iOS/) · [Mẫu Excel](backend/templates/)

IMT Management giúp đội kỹ thuật chụp ghi chép viết tay, đối chiếu số liệu do Gemini đọc và điền vào mẫu Excel, Word hoặc PDF. Mỗi công trình có thể có một thư mục riêng với nhiều biên bản. Nhóm dùng chung một cơ sở dữ liệu và cần kết nối Internet khi làm việc trên bản trực tuyến.

> [**Tải bản Android và xem cách cài trên iPhone**](releases/3.9.1/README.md) · Mã nguồn phát hành nằm trên nhánh `main`. Dịch vụ Render hiện dùng nhánh `datimt-scan-v2`.

## IMT Management 3.9.1 · Nhắc trả đồ bằng giọng nói

- [Tải APK Android 3.9.1 đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.9.1/IMT_Management_3.9.1.apk) hoặc [dùng web](https://datimt-scan-v2.onrender.com/). Mã SHA-256 của APK là `e7a22ae55ab1b0d45c28ab94ff4f6d740e96717b9c6be2bce6220f6ea27fdf0b`. Bản IPA cần được ký với tài khoản Apple phù hợp.
- Khi phiếu mượn đến hạn và chưa gửi trả, bản cài dùng âm báo khoảng 4,6 giây với hai lần đọc “Trả đồ về kho”. Âm thanh dùng giọng tổng hợp tiếng Việt và tiếng bíp, lưu ngay trong ứng dụng. Không đọc tên nhân viên hay chi tiết phiếu. Âm lượng và việc hiện thông báo tùy cài đặt máy.
- **Android** có nhịp rung dài ngắt quãng, nút **Tắt lượt này** và kênh **Quá hạn trả đồ · Giọng nói**. Chạm chuông → **Gửi thử trên máy**. Nếu cần, vào **Cài đặt thông báo** để cho phép âm thanh, rung và hiển thị nổi. **iOS** dùng cùng âm thanh và để hệ điều hành điều khiển rung. Cả hai cần quyền thông báo. Không tự thay đổi âm lượng, chế độ im lặng hay Không làm phiền.
- Bản cài đặt lịch trên máy sau khi đồng bộ. Android tiếp tục nhắc theo ngày. iOS lên lịch tối đa ba lượt gần nhất cho mỗi phiếu trong giới hạn 60 thông báo. Khi trả đồ, hãy để app đồng bộ. Nếu trả trên máy khác, mở lại IMT trên máy đã hẹn để hủy lịch cũ. Nhấn tắt chỉ dừng lượt đang báo, không làm thay đổi phiếu.
- **Web** có **Nghe thử nhắc trả đồ** trong mục chuông. Khi tab đang mở, trình duyệt cần cho phép phát âm thanh. Có thể bấm **Nghe lời nhắc** nếu máy không tự đọc. Các phiếu cùng đến hạn được gộp trong một lượt khi xử lý cùng lúc. Web Push dùng âm báo hệ thống khi đóng web, có yêu cầu rung trên trình duyệt hỗ trợ. Máy chủ miễn phí ngủ có thể làm tin đẩy đến muộn.


### Kiểm tra 3.9.1

53 bài kiểm thử máy chủ đạt trên PostgreSQL cục bộ. Chromium phát đúng tệp âm thanh, chỉ yêu cầu một lượt cho hai phiếu cùng hạn, cho tắt và dừng khi không còn phiếu. Bài thử kiểm tra lệnh rung bằng mô phỏng, chưa đo độ rung và âm lượng trên máy thật. Với 50 tài khoản đồng thời, 50 lượt lưu khác ô thành công, một lượt lưu cùng ô thành công và 49 lần ghi đè bị chặn đúng dự kiến. 95% lượt mở trang chủ trong 1,33 giây và sửa khác ô trong 1,39 giây. Đăng nhập đồng loạt mất tối đa 32,55 giây trên máy thử. Chưa đo tải đồng thời trên Render hoặc Gemini.

## Các tính năng từ bản 3.9

- [Mở trên web](https://datimt-scan-v2.onrender.com/) hoặc [tải APK Android đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.9.1/IMT_Management_3.9.1.apk) bằng tài khoản có quyền xem kho. Mã SHA-256 của APK là `e7a22ae55ab1b0d45c28ab94ff4f6d740e96717b9c6be2bce6220f6ea27fdf0b`.
- Trên iPhone, mở web bằng Safari và chọn **Chia sẻ → Thêm vào Màn hình chính** để dùng ngay. Bản IPA đính kèm chưa ký. Cần ký bằng tài khoản Apple và hồ sơ cấp phép phù hợp để cài bản native.
- **Tải lại** giữ màn hình, bộ lọc và vị trí cuộn trong cùng tab khi tài khoản và vai trò vẫn khớp. App lấy lại dữ liệu từ máy chủ. Hãy lưu trước khi tải lại vì ảnh và thông tin đang nhập dở sẽ mất. Nếu lưu bị gián đoạn, kiểm tra kết quả trước khi thử lại.
- Thanh điều hướng trên điện thoại nằm dưới cùng. Thông báo mới có biểu ngữ khi đang dùng. Chạm chuông rồi chọn **Xem thử biểu ngữ**. Với APK hoặc IPA mới, thử thêm **Gửi thử trên máy** và kiểm tra **Cài đặt thông báo**. Trên Android hãy cho phép hiện nổi cho kênh nhắc trả đồ nếu máy chỉ hiện biểu tượng. Khi đóng app native, máy chỉ lên lịch nhắc trả đồ. Để nhận tin dự án khi đóng web, bật Web Push trong trình duyệt hỗ trợ hoặc trong ứng dụng web đã thêm vào Màn hình chính trên iPhone. Việc giao tin còn phụ thuộc vào máy chủ, mạng và cài đặt điện thoại.
- **Chấm công → chọn dự án → Tầng hầm hoặc nơi sóng yếu**. Kiểm tra địa chỉ và chọn tầng hoặc nhập khu vực. Có thể lấy điểm tham chiếu trước khi xuống hầm, lưu tạm tối đa 15 phút trên màn hình này. Phiếu hiển thị nguồn vị trí. Nếu thiếu GPS mới, cần có dự án, địa chỉ, khu vực và người gửi xác nhận. Nếu vị trí thiếu, là điểm tham chiếu hoặc sai số trên 100 m, một quản lý khác phải ghi cách xác minh trước khi duyệt. Cần mạng để gửi ảnh. Không tự xác định được tầng bằng GPS.

### Kiểm thử bản 3.9

- 52 bài kiểm thử máy chủ với PostgreSQL. Chromium kiểm tra giao diện từ 320 đến 1280 px, tách tài khoản, chuyển trang, thông báo, tầng hầm, gián đoạn khi lưu, phục hồi sau mất mạng, đăng xuất và bộ nhớ đệm.
- Dùng `PYTHONPATH=backend IMT_TEST_USERS=50 python backend/tests/load_local.py` ở thư mục dự án với môi trường Python đã cài thư viện. Mặc định dùng SQLite tạm. Với PostgreSQL chỉ dùng cơ sở dữ liệu trống, tạm thời trên 127.0.0.1 và đặt `TEST_EMPTY_DATABASE=yes`. Tuyệt đối không dùng dữ liệu vận hành.
- Kết quả trên máy thử PostgreSQL với 50 tài khoản đồng thời, 95% lượt mở trang chủ trong 1,23 giây, truy cập hỗn hợp trong 1,19 giây và ghi ô khác nhau trong 1,64 giây. Kiểm tra lại đủ 50 giá trị. Khi cùng sửa một ô từ cùng giá trị ban đầu, một lượt lưu thành công và 49 xung đột được báo để tránh ghi đè. Cả 50 lần đăng nhập thành công, chậm nhất 27,45 giây. Chưa đo tải thực trên Render, gọi AI đồng thời hoặc kiểm tra thiết bị vật lý.

### Nâng cấp dữ liệu chấm công

Với PostgreSQL đã có bảng chấm công trước 3.9, áp dụng một lần trước khi cập nhật máy chủ. Thay đổi chỉ cho phép ba trường để trống khi mất tín hiệu. Máy chủ kiểm tra đủ bộ tọa độ hoặc yêu cầu xác minh địa điểm. SQLite dùng cho thử nghiệm nên tạo cơ sở dữ liệu trống mới hoặc chuyển cấu trúc bảng trước khi thử.

```sql
ALTER TABLE public.attendance ALTER COLUMN lat DROP NOT NULL, ALTER COLUMN lng DROP NOT NULL, ALTER COLUMN accuracy DROP NOT NULL;
```

## Nhật ký tải lên

Trong **Biên bản → Nhật ký tải lên**, quản trị và quản lý có thể xem theo dự án, nhóm hoặc người gửi, rồi chọn một dòng để lọc tiếp. Số lượt tính trên toàn bộ kết quả. Danh sách chi tiết hiển thị 25 lượt mỗi trang theo giờ Việt Nam.

- Bấm **Giả lập 20 dự án** để thực hành trên 2.000 báo cáo, 5 tổ và 100 người gửi. Chọn **Dự án 1** để xem 100 lượt, chọn **Nhân viên 1** để xem 5 lượt của người này trong dự án. Bấm **Thoát giả lập** để trở về dữ liệu thật. Chế độ này chỉ tạo dòng minh họa để lọc, không lưu vào dự án hay gửi thông báo.
- Trong **Xếp nhóm**, chọn một hoặc nhiều tài khoản và nhập tên tổ. Mỗi người thuộc một nhóm thống kê tại một thời điểm. Thay đổi áp dụng cho lượt mới. Lượt chưa có nhóm giữ nhãn **Chưa xếp nhóm**. Quyền truy cập vẫn do **Phân công** quyết định.
- **Bộ lọc** cho phép chọn khoảng ngày và loại hoạt động. Chọn **Báo cáo** để chỉ đếm báo cáo đã lập, **Tạo dự án** để xem ai khởi tạo từ bản 3.8. Với dữ liệu cũ thiếu thông tin người tạo, hệ thống không suy đoán từ chủ thư mục.
- Tìm theo tài khoản, mã báo cáo, tên biên bản hoặc dự án. Chọn **Đối chiếu** để xem dữ liệu đọc ảnh hoặc **Excel** và **PDF** để tải từng báo cáo thật. Quản lý chỉ xem nhật ký của dự án chung, quản trị có thể xem cả thư mục riêng. Nhân viên không được xem nhật ký tổng.

## Quản lý dự án

- Vào **Dự án → Tạo dự án**, đặt tên, địa điểm, ngân sách và **Phân công**. Thư mục chung đang có dùng lại được. Quyền chỉ xem dành cho biên bản. Nhân viên có quyền tạo và sửa xem được các phiếu và báo cáo của mình trong dự án.
- Chọn **Thu chi** hoặc **Mượn đồ** trong dự án. Với phiếu mượn cũ, quản lý lọc **Chưa gắn dự án** trong Kho rồi gắn đúng dự án một lần.
- Vào **Báo cáo → Lập báo cáo** để chốt số liệu theo thời gian lập phiếu, ghi chú và tải Excel hoặc PDF. Chỉ phiếu đã duyệt được cộng tiền. Vật dụng còn mượn được liệt kê cả khi mượn trước kỳ. Báo cáo đã lưu giữ nguyên khi có thay đổi về sau.

## Thông báo trên điện thoại

Mở [IMT Management](https://datimt-scan-v2.onrender.com/) bằng Chrome trên Android. Trên iPhone từ iOS 16.4, mở bằng Safari, chọn Chia sẻ → Thêm vào Màn hình chính, sau đó mở biểu tượng IMT. Đăng nhập, bấm chuông → **Bật thông báo** → cho phép → **Gửi thử** trên từng thiết bị.

- Web Push hỗ trợ phiên bản mới, phân công, phiếu chờ duyệt, kết quả duyệt và nhắc trả đồ. Tin ngắn không chứa tiền, hình ảnh công việc, tên người hay GPS. Hình thức hiển thị do hệ điều hành quyết định.
- Đăng xuất hoặc hết phiên sẽ ngừng nhận tin đẩy của phiên đó. Hãy bật lại sau khi đăng nhập. Render miễn phí có thể ngủ khiến nhắc hạn đến muộn.
- Bản cài Android và iOS có hộp tin khi mở và nhắc trả tại máy. Dùng bản web đã thêm vào màn hình chính để nhận đủ loại tin khi đóng. IPA chưa ký cần chữ ký Apple trước khi cài.

## Cấu hình 3.8

- Dùng DDL trong `backend/app/ops_schema.py` trên cơ sở dữ liệu 3.7 trước khi đổi máy chủ. Cấp SELECT và INSERT trên sáu bảng mới, UPDATE trên project_info, notices và push_devices, DELETE trên push_devices. Giữ nguyên khóa mã hóa dữ liệu đang dùng.
- Đặt `IMT_WEB_PUSH_KEY` là khóa VAPID P-256 riêng, DER mã hóa base64url, trong biến môi trường bảo mật của máy chủ. Không đưa khóa vào Git hoặc giao diện web. Giữ nguyên khóa qua các lần triển khai. Cập nhật VERSION trong `notices.py` khi phát hành để tạo tin cập nhật một lần cho mỗi tài khoản đang hoạt động.
- Kiểm thử bằng cơ sở dữ liệu tạm, xem `test_journal_2000` trong `backend/tests/test_app.py`. Không chạy tập kiểm thử ghi dữ liệu trên dịch vụ thật.

## Phân quyền và vận hành


- **Thành viên** cho phép quản trị viên tạo tài khoản quản lý hoặc đổi quyền tài khoản đang có. Đổi quyền sẽ đăng xuất tài khoản đó.
- **Biên bản** dùng thư mục chung làm dự án. Quản trị viên hoặc quản lý tạo thư mục và phân công từng nhân viên. **Chỉ xem** dành cho biên bản. **Tạo và sửa** cho phép làm biên bản, chấm công nhóm và gửi phiếu tài chính. Trong **Chấm công**, chọn đúng dự án rồi xác nhận tên công trình. Phiếu cũ không gắn dự án vẫn xem được.
- **Kho → Nhập kho** để tạo mặt hàng. Dùng mã riêng cho từng máy cần theo dõi. Khi mượn, chọn số lượng, hạn trả, mục đích và chụp ảnh. Mở phiếu mượn để chụp ảnh trả đủ. Đồ chỉ nhập lại sau khi một quản lý khác hoặc quản trị viên xác nhận. Khi bị từ chối, phiếu quay lại trạng thái đang mượn.
- **Thu chi → Lập phiếu** để đề nghị tạm ứng hoặc nộp ảnh hóa đơn, chứng từ kèm từng dòng và đơn giá bằng đồng. Một phiếu cho mỗi hóa đơn. Tạm ứng chỉ duyệt sau khi giao tiền. Hệ thống ghi sổ, không chuyển khoản. Chỉ các phiếu chi đã duyệt được tính vào chi phí. Xem số ứng còn lại bằng tiền đã ứng trừ chi và hoàn ứng, với giả định các khoản chi đều sử dụng tiền ứng. Số âm thể hiện phần chi vượt ứng. Khoản thu được báo cáo riêng.
- Nhân viên chỉ thấy phiếu của mình trong dự án được giao. Quản lý thấy các dự án chung, báo cáo, sổ kho và ca đã gửi. Người lập không được duyệt phiếu tài chính hoặc xác nhận đồ mình trả. Quản trị viên giữ quyền quản lý tài khoản và nhật ký tải biên bản.

### Cài đặt và nhắc hạn

- [Web IMT Management](https://datimt-scan-v2.onrender.com/) hiển thị nhắc quá hạn trong ứng dụng. Mở phiếu đang mượn và nhập tệp lịch .ics để nhận lời nhắc từ ứng dụng lịch. Nếu trả sớm, cần xóa lịch đã nhập.
- [Android 3.9.1 đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.9.1/IMT_Management_3.9.1.apk) cập nhật được từ APK 3.5 cùng chữ ký. SHA-256 `e7a22ae55ab1b0d45c28ab94ff4f6d740e96717b9c6be2bce6220f6ea27fdf0b`.
- [Bản iOS chưa ký](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.9.1) cần ký bằng tài khoản Apple phù hợp trước khi cài. Có thể dùng web trên Safari ngay.
- Bản cài 3.9 đặt lịch cục bộ trên điện thoại. Cho phép thông báo khi mượn hoặc mở phiếu và bấm **Bật nhắc trên máy**. Khi trả trên thiết bị khác, mở lại ứng dụng để đồng bộ. Đăng xuất xóa lịch trên thiết bị. Android nhắc lại theo ngày và có thể bị hệ điều hành trì hoãn. iOS lên lịch tối đa 60 thông báo gần nhất cho tối đa ba lần mỗi phiếu sau mỗi lần đồng bộ.

### Triển khai an toàn

- Khi dùng tài khoản PostgreSQL giới hạn, chạy các lệnh tạo bảng trong [ops_schema.py](backend/app/ops_schema.py) trước khi cập nhật. Tài khoản ứng dụng cần SELECT và INSERT đối với năm bảng mới, thêm DELETE cho `supervisors` và UPDATE cho `tickets`. Phiếu mượn được khóa theo mã vật dụng trong giao dịch để tránh cấp vượt tồn.
- Tạo một khóa ngẫu nhiên 32 byte, lưu dạng 64 ký tự hex trong biến môi trường riêng `IMT_OPS_KEY_V1`. Ví dụ tạo cho môi trường thử bằng `openssl rand -hex 32`. Lưu bản dự phòng trong kho bí mật được phân quyền. Không đưa khóa vào Git, thiết bị người dùng hay nhật ký. Nếu mất khóa, dữ liệu đã mã hóa sẽ không đọc được. Đổi khóa cần quy trình chuyển đổi dữ liệu riêng.
- Máy chủ dùng AES-256-GCM cho nội dung danh mục, số lượng, dòng tiền, ghi chú và ảnh mới của kho và thu chi. Mã liên kết, người lập và duyệt, loại, thời gian, trạng thái và hạn trả vẫn dùng cho truy vấn. Không mã hóa lại dữ liệu biên bản và chấm công cũ. Không ghi ảnh và dữ liệu riêng vào bộ nhớ đệm dùng chung.
- Kiểm thử bằng `PYTHONPATH=backend python -m pytest -q backend/tests` với SQLite tạm hoặc PostgreSQL trống dành riêng cho thử nghiệm. Bộ thử bao gồm phân công, từ chối truy cập chéo, thu hồi quyền, chống cộng hai lần, ảnh riêng tư và tranh chấp mượn món cuối cùng. Không chạy thử tải trên cơ sở dữ liệu đang dùng.

## IMT Management 3.6

- Mở lại ứng dụng sau thời gian nghỉ trên gói miễn phí. Máy chủ có thể trả giao diện công khai trong khi chờ PostgreSQL. Chỉ nạp thư viện xử lý tài liệu khi dùng. Render vẫn cần thời gian bật máy chủ sau khi ngủ.
- Khi chấm công, nhập và xác nhận đúng tên công trình. Điện thoại tìm tín hiệu GPS mới trong tối đa 12 giây. Máy chủ tự tra xã, phường và tỉnh, thành bằng [bản đồ lưu trong hệ thống](backend/maps/README.md). Nếu sát ranh hoặc sai số quá lớn, ứng dụng cảnh báo và để trống địa giới chưa xác định.
- Chọn **Giờ và vị trí** để xem bản sao ghi thời điểm máy chủ nhận yêu cầu theo giờ Việt Nam, địa giới, công trình, tọa độ và sai số. Xem **Ảnh nhóm** để đối chiếu ảnh chưa đóng dấu. Ảnh cũ chưa có kết quả tra cứu vẫn xem được.
- Gemini nhận ảnh đã bỏ siêu dữ liệu, trước khi chèn địa điểm. Tọa độ do ứng dụng lấy được lưu riêng. Không dùng nhận diện khuôn mặt. Tránh chụp thông tin riêng hoặc tọa độ đã in trên ảnh.
- Mở **Kiểm đếm** để so từng điểm với người có mặt. Hai lượt phải cùng kết quả, rõ ràng và khớp số điểm. Khi chưa đủ căn cứ hoặc danh sách lệch số đếm, cần ghi lý do hoặc chụp lại. Người chụp chọn tên, quản trị duyệt. Hai lượt vẫn có thể cùng đếm nhầm.
- Bản web 3.6 dùng được với ứng dụng điện thoại 3.5. Khi tự triển khai với tài khoản PostgreSQL chỉ có quyền thao tác dữ liệu, tạo bảng `attendance_context` theo [lược đồ](backend/app/db.py) trước khi cập nhật. Cấp quyền SELECT và INSERT cho tài khoản chạy ứng dụng. Docker dựng bản đồ khi build.

## IMT Management 3.5

- Đổi tên hiển thị và biểu tượng trên web, Android và iOS. Tài khoản, dữ liệu, địa chỉ máy chủ và định danh ứng dụng được giữ nguyên.
- Khi mở lại, ứng dụng dùng lại giao diện công khai đã tải nếu trình duyệt hỗ trợ. Phiên đăng nhập, danh sách nhân viên, biên bản và ảnh luôn lấy từ máy chủ. Render Free có thể cần thời gian khởi động sau thời gian nghỉ.
- Khi mạng trở lại, ứng dụng kết nối lại và làm mới dữ liệu. Nếu bạn gặp lỗi khi lưu, hãy đối chiếu ô trước khi bấm lưu lại. Ứng dụng chỉ tự thử lại khi đọc dữ liệu.
- Trang chủ tải thư mục và danh sách trong cùng yêu cầu kiểm tra phiên. Nhật ký chỉ tải khi quản trị hoặc quản lý mở. Chấm công và biên bản tự cập nhật khi quay lại. Các yêu cầu đọc ảnh được xếp hàng riêng để người khác vẫn có thể làm việc.

## Chấm công nhóm và ghi nhận lỗi máy

- Trong biên bản, mở **Ảnh lỗi máy**, chọn dòng nếu bảng hỗ trợ, kiểm tra mã máy, thêm ảnh và mô tả rồi bấm **Lưu lỗi vào biên bản**. Ứng dụng giữ ảnh kèm tên người gửi và thời gian trong lịch sử biên bản. Khi dòng có một cột ghi chú phù hợp và còn đủ chỗ, nội dung sẽ nối vào ô đó. Bản xuất Excel, Word và PDF có phụ lục ảnh lỗi. Mọi người có quyền xem biên bản có thể xem ảnh này.
- Mở **Chấm công**, chọn **Vào ca** hoặc **Ra ca**, nhập công trình và chụp nhóm sau khi mọi người đồng ý. Cho phép camera và vị trí. Hệ thống lưu ảnh, người gửi, vị trí kèm nguồn, sai số nếu có và giờ máy chủ nhận ảnh. Giờ hiển thị theo Việt Nam. Vị trí do thiết bị cung cấp, quản trị cần đối chiếu với ảnh khi duyệt.
- Gemini chỉ nhận ảnh đã bỏ siêu dữ liệu để đếm người. Tọa độ và thời gian lưu riêng, ứng dụng không nhận dạng khuôn mặt. Tránh chèn chữ tọa độ trực tiếp lên ảnh. Người chụp chọn tên từng nhân viên có mặt và bấm **Gửi duyệt** trong 60 phút. Ghi lý do nếu số tên khác số AI đếm hoặc AI không đếm được. Nhân viên xem phiếu mình gửi. Quản trị kiểm tra ảnh, danh sách và duyệt hoặc từ chối.
- **Đọc kỹ** kiểm tra theo cột, phóng to chi tiết và hiển thị các giá trị đọc khác nhau để đối chiếu. Khi đọc một ảnh bảng, app mặc định dùng tối đa 3 lượt AI. Với nhiều ảnh, mặc định 2 lượt mỗi ảnh. Mỗi lần đếm người dùng tối đa 2 lượt. Hãy kiểm tra các ô thiếu, cảnh báo và số đo trước khi xác nhận.

Khi nâng cấp PostgreSQL với tài khoản chạy ứng dụng chỉ có quyền thao tác dữ liệu, quản trị cơ sở dữ liệu cần tạo hai bảng `attendance`, `fault_reports` và các chỉ mục theo `backend/app/db.py` trước khi phát hành. Cấp SELECT, INSERT, UPDATE, DELETE trên attendance và SELECT, INSERT trên fault_reports cho tài khoản này. Dự trù dung lượng cho ảnh và giới hạn quyền truy cập bản sao lưu.

## Đọc ảnh khác mẫu

- **Chụp / đọc AI** mặc định bật **Ghép theo nhãn và đơn vị**. Chế độ đối chiếu dùng hai lượt Gemini, có thể thêm lượt đọc kỹ. Máy chủ đối chiếu tên trường, nhóm trước và sau, đơn vị và mã thiết bị khi có. Mỗi đề xuất cho biết nhãn trên ảnh và trường đích.
- Nếu các lượt đọc khác nhau hoặc mã thiết bị chưa rõ, kiểm tra từng ô màu vàng. Nút chọn hàng loạt chỉ thêm các ô trống có độ tin cậy cao. Ứng dụng liệt kê giá trị không ghép được và yêu cầu xác nhận trước khi ghi. Không tự đổi đơn vị. Không điền phỏng đoán nếu phiếu nguồn không có thông tin.
- Với bảng lặp Excel, chọn **Nối tiếp** để thêm bản ghi mới. Khi chọn **Đối chiếu và sửa**, nếu cột thiết bị có một mã khớp duy nhất, app đối chiếu theo dòng chứa mã đó. Dùng tiêu đề rõ ràng, tách riêng trước và sau, ghi đơn vị trong nhãn và đặt tên trường Word hoặc PDF.
- Chế độ hai lượt vẫn có thể đọc sai cùng một ký tự. Đối chiếu số thập phân và mã trước khi chốt.

## Nối dòng và đọc nhiều ảnh

- Mở biên bản Excel và chọn **Chụp / đọc AI → Nối tiếp → Chọn nhiều ảnh**. Chọn tối đa 10 tệp mỗi đợt. Bạn có thể chụp lần lượt, bỏ hoặc đổi thứ tự ảnh trước khi đọc. Mỗi ảnh được kiểm tra chiều chữ riêng.
- Bấm **Đọc bằng Gemini** một lần cho cả đợt. Ứng dụng xử lý lần lượt và tính hạn mức theo từng lượt đọc. Mỗi ảnh ở chế độ đọc hai lần dùng hai lượt. So sánh với ảnh, sửa các ô cần thiết rồi xác nhận từng tệp theo thứ tự muốn ghi. Đợi thông báo đã lưu trước khi đóng. Dữ liệu chưa xác nhận sẽ mất nếu đóng đợt.
- Các dòng mới nối sau dòng cuối có dữ liệu trên cùng trang. Khi hết dòng, ứng dụng mở rộng các bảng hỗ trợ trước phần nhận xét và chữ ký. Dùng **Thêm dòng** khi nhập tay. Chọn **Đối chiếu và sửa** để kiểm tra ảnh của một dòng cũ và tránh thêm bản trùng.
- Hỗ trợ bảng lặp của mẫu VRV/VRF, nghiệm thu, nhật ký hiện trường, kiểm tra chất lượng và phiếu nhập kho. Mẫu Excel có bố cục hoặc công thức riêng có thể cần thêm dòng trống trong mẫu gốc. Word và PDF vẫn điền theo vị trí.
- Trên điện thoại, chọn **Từng dòng** để xem số đo, chạm một thẻ để xem đủ các cột. Chọn **Bảng Excel** để xem toàn trang. Quản trị viên xem lại từng ảnh và kết quả tại **Nhật ký tải lên**. AI có thể đọc sai chữ hoặc số đo, hãy đối chiếu trước khi chốt.

[**Cài bản 3.9.1 cho điện thoại**](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.9.1) · Cập nhật APK trên Android để chấm công bằng GPS.

## Cập nhật 3.1

- **Đối chiếu cả ô đã điền** cho phép quét lại biên bản cũ. App giữ nguyên ô cũ trừ khi bạn chọn thay thế. Nhóm kiểm tra các ô vàng trước khi xác nhận lưu. Với VRV, ứng dụng liệt kê thêm vị trí cần bổ sung ở dòng thiết bị nhận diện được.
- Mở **Nhật ký tải lên**, chọn một lượt để so sánh ảnh, số AI đọc, giá trị đã xác nhận và giá trị hiện tại. Vào **Mở biên bản → Lịch sử** để xem các lần sửa tiếp theo.
- Trước khi nâng cấp máy chủ PostgreSQL dùng tài khoản giới hạn quyền, tạo bảng `scan_reviews` theo [db.py](backend/app/db.py) và cấp quyền SELECT, INSERT, UPDATE. Docker đã cài Tesseract với ngôn ngữ eng. Khi chạy cục bộ, cài tesseract-ocr và tesseract-ocr-eng để bật tự xoay.

## IMT Management 3.9.1 · Nhắc trả đồ bằng giọng nói

- [Tải APK Android 3.9.1 đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.9.1/IMT_Management_3.9.1.apk) hoặc [dùng web](https://datimt-scan-v2.onrender.com/). Mã SHA-256 của APK là `e7a22ae55ab1b0d45c28ab94ff4f6d740e96717b9c6be2bce6220f6ea27fdf0b`. Bản IPA cần được ký với tài khoản Apple phù hợp.
- Khi phiếu mượn đến hạn và chưa gửi trả, bản cài dùng âm báo khoảng 4,6 giây với hai lần đọc “Trả đồ về kho”. Âm thanh dùng giọng tổng hợp tiếng Việt và tiếng bíp, lưu ngay trong ứng dụng. Không đọc tên nhân viên hay chi tiết phiếu. Âm lượng và việc hiện thông báo tùy cài đặt máy.
- **Android** có nhịp rung dài ngắt quãng, nút **Tắt lượt này** và kênh **Quá hạn trả đồ · Giọng nói**. Chạm chuông → **Gửi thử trên máy**. Nếu cần, vào **Cài đặt thông báo** để cho phép âm thanh, rung và hiển thị nổi. **iOS** dùng cùng âm thanh và để hệ điều hành điều khiển rung. Cả hai cần quyền thông báo. Không tự thay đổi âm lượng, chế độ im lặng hay Không làm phiền.
- Bản cài đặt lịch trên máy sau khi đồng bộ. Android tiếp tục nhắc theo ngày. iOS lên lịch tối đa ba lượt gần nhất cho mỗi phiếu trong giới hạn 60 thông báo. Khi trả đồ, hãy để app đồng bộ. Nếu trả trên máy khác, mở lại IMT trên máy đã hẹn để hủy lịch cũ. Nhấn tắt chỉ dừng lượt đang báo, không làm thay đổi phiếu.
- **Web** có **Nghe thử nhắc trả đồ** trong mục chuông. Khi tab đang mở, trình duyệt cần cho phép phát âm thanh. Có thể bấm **Nghe lời nhắc** nếu máy không tự đọc. Các phiếu cùng đến hạn được gộp trong một lượt khi xử lý cùng lúc. Web Push dùng âm báo hệ thống khi đóng web, có yêu cầu rung trên trình duyệt hỗ trợ. Máy chủ miễn phí ngủ có thể làm tin đẩy đến muộn.


### Kiểm tra 3.9.1

53 bài kiểm thử máy chủ đạt trên PostgreSQL cục bộ. Chromium phát đúng tệp âm thanh, chỉ yêu cầu một lượt cho hai phiếu cùng hạn, cho tắt và dừng khi không còn phiếu. Bài thử kiểm tra lệnh rung bằng mô phỏng, chưa đo độ rung và âm lượng trên máy thật. Với 50 tài khoản đồng thời, 50 lượt lưu khác ô thành công, một lượt lưu cùng ô thành công và 49 lần ghi đè bị chặn đúng dự kiến. 95% lượt mở trang chủ trong 1,33 giây và sửa khác ô trong 1,39 giây. Đăng nhập đồng loạt mất tối đa 32,55 giây trên máy thử. Chưa đo tải đồng thời trên Render hoặc Gemini.

## Các tính năng từ bản 3.9

- [Mở trên web](https://datimt-scan-v2.onrender.com/) hoặc [tải APK Android đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.9.1/IMT_Management_3.9.1.apk) bằng tài khoản có quyền xem kho. Mã SHA-256 của APK là `e7a22ae55ab1b0d45c28ab94ff4f6d740e96717b9c6be2bce6220f6ea27fdf0b`.
- Trên iPhone, mở web bằng Safari và chọn **Chia sẻ → Thêm vào Màn hình chính** để dùng ngay. Bản IPA đính kèm chưa ký. Cần ký bằng tài khoản Apple và hồ sơ cấp phép phù hợp để cài bản native.
- **Tải lại** giữ màn hình, bộ lọc và vị trí cuộn trong cùng tab khi tài khoản và vai trò vẫn khớp. App lấy lại dữ liệu từ máy chủ. Hãy lưu trước khi tải lại vì ảnh và thông tin đang nhập dở sẽ mất. Nếu lưu bị gián đoạn, kiểm tra kết quả trước khi thử lại.
- Thanh điều hướng trên điện thoại nằm dưới cùng. Thông báo mới có biểu ngữ khi đang dùng. Chạm chuông rồi chọn **Xem thử biểu ngữ**. Với APK hoặc IPA mới, thử thêm **Gửi thử trên máy** và kiểm tra **Cài đặt thông báo**. Trên Android hãy cho phép hiện nổi cho kênh nhắc trả đồ nếu máy chỉ hiện biểu tượng. Khi đóng app native, máy chỉ lên lịch nhắc trả đồ. Để nhận tin dự án khi đóng web, bật Web Push trong trình duyệt hỗ trợ hoặc trong ứng dụng web đã thêm vào Màn hình chính trên iPhone. Việc giao tin còn phụ thuộc vào máy chủ, mạng và cài đặt điện thoại.
- **Chấm công → chọn dự án → Tầng hầm hoặc nơi sóng yếu**. Kiểm tra địa chỉ và chọn tầng hoặc nhập khu vực. Có thể lấy điểm tham chiếu trước khi xuống hầm, lưu tạm tối đa 15 phút trên màn hình này. Phiếu hiển thị nguồn vị trí. Nếu thiếu GPS mới, cần có dự án, địa chỉ, khu vực và người gửi xác nhận. Nếu vị trí thiếu, là điểm tham chiếu hoặc sai số trên 100 m, một quản lý khác phải ghi cách xác minh trước khi duyệt. Cần mạng để gửi ảnh. Không tự xác định được tầng bằng GPS.

### Kiểm thử bản 3.9

- 52 bài kiểm thử máy chủ với PostgreSQL. Chromium kiểm tra giao diện từ 320 đến 1280 px, tách tài khoản, chuyển trang, thông báo, tầng hầm, gián đoạn khi lưu, phục hồi sau mất mạng, đăng xuất và bộ nhớ đệm.
- Dùng `PYTHONPATH=backend IMT_TEST_USERS=50 python backend/tests/load_local.py` ở thư mục dự án với môi trường Python đã cài thư viện. Mặc định dùng SQLite tạm. Với PostgreSQL chỉ dùng cơ sở dữ liệu trống, tạm thời trên 127.0.0.1 và đặt `TEST_EMPTY_DATABASE=yes`. Tuyệt đối không dùng dữ liệu vận hành.
- Kết quả trên máy thử PostgreSQL với 50 tài khoản đồng thời, 95% lượt mở trang chủ trong 1,23 giây, truy cập hỗn hợp trong 1,19 giây và ghi ô khác nhau trong 1,64 giây. Kiểm tra lại đủ 50 giá trị. Khi cùng sửa một ô từ cùng giá trị ban đầu, một lượt lưu thành công và 49 xung đột được báo để tránh ghi đè. Cả 50 lần đăng nhập thành công, chậm nhất 27,45 giây. Chưa đo tải thực trên Render, gọi AI đồng thời hoặc kiểm tra thiết bị vật lý.

### Nâng cấp dữ liệu chấm công

Với PostgreSQL đã có bảng chấm công trước 3.9, áp dụng một lần trước khi cập nhật máy chủ. Thay đổi chỉ cho phép ba trường để trống khi mất tín hiệu. Máy chủ kiểm tra đủ bộ tọa độ hoặc yêu cầu xác minh địa điểm. SQLite dùng cho thử nghiệm nên tạo cơ sở dữ liệu trống mới hoặc chuyển cấu trúc bảng trước khi thử.

```sql
ALTER TABLE public.attendance ALTER COLUMN lat DROP NOT NULL, ALTER COLUMN lng DROP NOT NULL, ALTER COLUMN accuracy DROP NOT NULL;
```

## Nhật ký tải lên

Trong **Biên bản → Nhật ký tải lên**, quản trị và quản lý có thể xem theo dự án, nhóm hoặc người gửi, rồi chọn một dòng để lọc tiếp. Số lượt tính trên toàn bộ kết quả. Danh sách chi tiết hiển thị 25 lượt mỗi trang theo giờ Việt Nam.

- Bấm **Giả lập 20 dự án** để thực hành trên 2.000 báo cáo, 5 tổ và 100 người gửi. Chọn **Dự án 1** để xem 100 lượt, chọn **Nhân viên 1** để xem 5 lượt của người này trong dự án. Bấm **Thoát giả lập** để trở về dữ liệu thật. Chế độ này chỉ tạo dòng minh họa để lọc, không lưu vào dự án hay gửi thông báo.
- Trong **Xếp nhóm**, chọn một hoặc nhiều tài khoản và nhập tên tổ. Mỗi người thuộc một nhóm thống kê tại một thời điểm. Thay đổi áp dụng cho lượt mới. Lượt chưa có nhóm giữ nhãn **Chưa xếp nhóm**. Quyền truy cập vẫn do **Phân công** quyết định.
- **Bộ lọc** cho phép chọn khoảng ngày và loại hoạt động. Chọn **Báo cáo** để chỉ đếm báo cáo đã lập, **Tạo dự án** để xem ai khởi tạo từ bản 3.8. Với dữ liệu cũ thiếu thông tin người tạo, hệ thống không suy đoán từ chủ thư mục.
- Tìm theo tài khoản, mã báo cáo, tên biên bản hoặc dự án. Chọn **Đối chiếu** để xem dữ liệu đọc ảnh hoặc **Excel** và **PDF** để tải từng báo cáo thật. Quản lý chỉ xem nhật ký của dự án chung, quản trị có thể xem cả thư mục riêng. Nhân viên không được xem nhật ký tổng.

## Quản lý dự án

- Vào **Dự án → Tạo dự án**, đặt tên, địa điểm, ngân sách và **Phân công**. Thư mục chung đang có dùng lại được. Quyền chỉ xem dành cho biên bản. Nhân viên có quyền tạo và sửa xem được các phiếu và báo cáo của mình trong dự án.
- Chọn **Thu chi** hoặc **Mượn đồ** trong dự án. Với phiếu mượn cũ, quản lý lọc **Chưa gắn dự án** trong Kho rồi gắn đúng dự án một lần.
- Vào **Báo cáo → Lập báo cáo** để chốt số liệu theo thời gian lập phiếu, ghi chú và tải Excel hoặc PDF. Chỉ phiếu đã duyệt được cộng tiền. Vật dụng còn mượn được liệt kê cả khi mượn trước kỳ. Báo cáo đã lưu giữ nguyên khi có thay đổi về sau.

## Thông báo trên điện thoại

Mở [IMT Management](https://datimt-scan-v2.onrender.com/) bằng Chrome trên Android. Trên iPhone từ iOS 16.4, mở bằng Safari, chọn Chia sẻ → Thêm vào Màn hình chính, sau đó mở biểu tượng IMT. Đăng nhập, bấm chuông → **Bật thông báo** → cho phép → **Gửi thử** trên từng thiết bị.

- Web Push hỗ trợ phiên bản mới, phân công, phiếu chờ duyệt, kết quả duyệt và nhắc trả đồ. Tin ngắn không chứa tiền, hình ảnh công việc, tên người hay GPS. Hình thức hiển thị do hệ điều hành quyết định.
- Đăng xuất hoặc hết phiên sẽ ngừng nhận tin đẩy của phiên đó. Hãy bật lại sau khi đăng nhập. Render miễn phí có thể ngủ khiến nhắc hạn đến muộn.
- Bản cài Android và iOS có hộp tin khi mở và nhắc trả tại máy. Dùng bản web đã thêm vào màn hình chính để nhận đủ loại tin khi đóng. IPA chưa ký cần chữ ký Apple trước khi cài.

## Cấu hình 3.8

- Dùng DDL trong `backend/app/ops_schema.py` trên cơ sở dữ liệu 3.7 trước khi đổi máy chủ. Cấp SELECT và INSERT trên sáu bảng mới, UPDATE trên project_info, notices và push_devices, DELETE trên push_devices. Giữ nguyên khóa mã hóa dữ liệu đang dùng.
- Đặt `IMT_WEB_PUSH_KEY` là khóa VAPID P-256 riêng, DER mã hóa base64url, trong biến môi trường bảo mật của máy chủ. Không đưa khóa vào Git hoặc giao diện web. Giữ nguyên khóa qua các lần triển khai. Cập nhật VERSION trong `notices.py` khi phát hành để tạo tin cập nhật một lần cho mỗi tài khoản đang hoạt động.
- Kiểm thử bằng cơ sở dữ liệu tạm, xem `test_journal_2000` trong `backend/tests/test_app.py`. Không chạy tập kiểm thử ghi dữ liệu trên dịch vụ thật.

## Phân quyền và vận hành


- **Thành viên** cho phép quản trị viên tạo tài khoản quản lý hoặc đổi quyền tài khoản đang có. Đổi quyền sẽ đăng xuất tài khoản đó.
- **Biên bản** dùng thư mục chung làm dự án. Quản trị viên hoặc quản lý tạo thư mục và phân công từng nhân viên. **Chỉ xem** dành cho biên bản. **Tạo và sửa** cho phép làm biên bản, chấm công nhóm và gửi phiếu tài chính. Trong **Chấm công**, chọn đúng dự án rồi xác nhận tên công trình. Phiếu cũ không gắn dự án vẫn xem được.
- **Kho → Nhập kho** để tạo mặt hàng. Dùng mã riêng cho từng máy cần theo dõi. Khi mượn, chọn số lượng, hạn trả, mục đích và chụp ảnh. Mở phiếu mượn để chụp ảnh trả đủ. Đồ chỉ nhập lại sau khi một quản lý khác hoặc quản trị viên xác nhận. Khi bị từ chối, phiếu quay lại trạng thái đang mượn.
- **Thu chi → Lập phiếu** để đề nghị tạm ứng hoặc nộp ảnh hóa đơn, chứng từ kèm từng dòng và đơn giá bằng đồng. Một phiếu cho mỗi hóa đơn. Tạm ứng chỉ duyệt sau khi giao tiền. Hệ thống ghi sổ, không chuyển khoản. Chỉ các phiếu chi đã duyệt được tính vào chi phí. Xem số ứng còn lại bằng tiền đã ứng trừ chi và hoàn ứng, với giả định các khoản chi đều sử dụng tiền ứng. Số âm thể hiện phần chi vượt ứng. Khoản thu được báo cáo riêng.
- Nhân viên chỉ thấy phiếu của mình trong dự án được giao. Quản lý thấy các dự án chung, báo cáo, sổ kho và ca đã gửi. Người lập không được duyệt phiếu tài chính hoặc xác nhận đồ mình trả. Quản trị viên giữ quyền quản lý tài khoản và nhật ký tải biên bản.

### Cài đặt và nhắc hạn

- [Web IMT Management](https://datimt-scan-v2.onrender.com/) hiển thị nhắc quá hạn trong ứng dụng. Mở phiếu đang mượn và nhập tệp lịch .ics để nhận lời nhắc từ ứng dụng lịch. Nếu trả sớm, cần xóa lịch đã nhập.
- [Android 3.9.1 đã ký](https://github.com/BuiVanDat2208/datimt/releases/download/v3.9.1/IMT_Management_3.9.1.apk) cập nhật được từ APK 3.5 cùng chữ ký. SHA-256 `e7a22ae55ab1b0d45c28ab94ff4f6d740e96717b9c6be2bce6220f6ea27fdf0b`.
- [Bản iOS chưa ký](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.9.1) cần ký bằng tài khoản Apple phù hợp trước khi cài. Có thể dùng web trên Safari ngay.
- Bản cài 3.9 đặt lịch cục bộ trên điện thoại. Cho phép thông báo khi mượn hoặc mở phiếu và bấm **Bật nhắc trên máy**. Khi trả trên thiết bị khác, mở lại ứng dụng để đồng bộ. Đăng xuất xóa lịch trên thiết bị. Android nhắc lại theo ngày và có thể bị hệ điều hành trì hoãn. iOS lên lịch tối đa 60 thông báo gần nhất cho tối đa ba lần mỗi phiếu sau mỗi lần đồng bộ.

### Triển khai an toàn

- Khi dùng tài khoản PostgreSQL giới hạn, chạy các lệnh tạo bảng trong [ops_schema.py](backend/app/ops_schema.py) trước khi cập nhật. Tài khoản ứng dụng cần SELECT và INSERT đối với năm bảng mới, thêm DELETE cho `supervisors` và UPDATE cho `tickets`. Phiếu mượn được khóa theo mã vật dụng trong giao dịch để tránh cấp vượt tồn.
- Tạo một khóa ngẫu nhiên 32 byte, lưu dạng 64 ký tự hex trong biến môi trường riêng `IMT_OPS_KEY_V1`. Ví dụ tạo cho môi trường thử bằng `openssl rand -hex 32`. Lưu bản dự phòng trong kho bí mật được phân quyền. Không đưa khóa vào Git, thiết bị người dùng hay nhật ký. Nếu mất khóa, dữ liệu đã mã hóa sẽ không đọc được. Đổi khóa cần quy trình chuyển đổi dữ liệu riêng.
- Máy chủ dùng AES-256-GCM cho nội dung danh mục, số lượng, dòng tiền, ghi chú và ảnh mới của kho và thu chi. Mã liên kết, người lập và duyệt, loại, thời gian, trạng thái và hạn trả vẫn dùng cho truy vấn. Không mã hóa lại dữ liệu biên bản và chấm công cũ. Không ghi ảnh và dữ liệu riêng vào bộ nhớ đệm dùng chung.
- Kiểm thử bằng `PYTHONPATH=backend python -m pytest -q backend/tests` với SQLite tạm hoặc PostgreSQL trống dành riêng cho thử nghiệm. Bộ thử bao gồm phân công, từ chối truy cập chéo, thu hồi quyền, chống cộng hai lần, ảnh riêng tư và tranh chấp mượn món cuối cùng. Không chạy thử tải trên cơ sở dữ liệu đang dùng.

## IMT Management 3.6

- Mở lại ứng dụng sau thời gian nghỉ trên gói miễn phí. Máy chủ có thể trả giao diện công khai trong khi chờ PostgreSQL. Chỉ nạp thư viện xử lý tài liệu khi dùng. Render vẫn cần thời gian bật máy chủ sau khi ngủ.
- Khi chấm công, nhập và xác nhận đúng tên công trình. Điện thoại tìm tín hiệu GPS mới trong tối đa 12 giây. Máy chủ tự tra xã, phường và tỉnh, thành bằng [bản đồ lưu trong hệ thống](backend/maps/README.md). Nếu sát ranh hoặc sai số quá lớn, ứng dụng cảnh báo và để trống địa giới chưa xác định.
- Chọn **Giờ và vị trí** để xem bản sao ghi thời điểm máy chủ nhận yêu cầu theo giờ Việt Nam, địa giới, công trình, tọa độ và sai số. Xem **Ảnh nhóm** để đối chiếu ảnh chưa đóng dấu. Ảnh cũ chưa có kết quả tra cứu vẫn xem được.
- Gemini nhận ảnh đã bỏ siêu dữ liệu, trước khi chèn địa điểm. Tọa độ do ứng dụng lấy được lưu riêng. Không dùng nhận diện khuôn mặt. Tránh chụp thông tin riêng hoặc tọa độ đã in trên ảnh.
- Mở **Kiểm đếm** để so từng điểm với người có mặt. Hai lượt phải cùng kết quả, rõ ràng và khớp số điểm. Khi chưa đủ căn cứ hoặc danh sách lệch số đếm, cần ghi lý do hoặc chụp lại. Người chụp chọn tên, quản trị duyệt. Hai lượt vẫn có thể cùng đếm nhầm.
- Bản web 3.6 dùng được với ứng dụng điện thoại 3.5. Khi tự triển khai với tài khoản PostgreSQL chỉ có quyền thao tác dữ liệu, tạo bảng `attendance_context` theo [lược đồ](backend/app/db.py) trước khi cập nhật. Cấp quyền SELECT và INSERT cho tài khoản chạy ứng dụng. Docker dựng bản đồ khi build.

## IMT Management 3.5

- Đổi tên hiển thị và biểu tượng trên web, Android và iOS. Tài khoản, dữ liệu, địa chỉ máy chủ và định danh ứng dụng được giữ nguyên.
- Khi mở lại, ứng dụng dùng lại giao diện công khai đã tải nếu trình duyệt hỗ trợ. Phiên đăng nhập, danh sách nhân viên, biên bản và ảnh luôn lấy từ máy chủ. Render Free có thể cần thời gian khởi động sau thời gian nghỉ.
- Khi mạng trở lại, ứng dụng kết nối lại và làm mới dữ liệu. Nếu bạn gặp lỗi khi lưu, hãy đối chiếu ô trước khi bấm lưu lại. Ứng dụng chỉ tự thử lại khi đọc dữ liệu.
- Trang chủ tải thư mục và danh sách trong cùng yêu cầu kiểm tra phiên. Nhật ký chỉ tải khi quản trị hoặc quản lý mở. Chấm công và biên bản tự cập nhật khi quay lại. Các yêu cầu đọc ảnh được xếp hàng riêng để người khác vẫn có thể làm việc.

## Chấm công nhóm và ghi nhận lỗi máy

- Trong biên bản, mở **Ảnh lỗi máy**, chọn dòng nếu bảng hỗ trợ, kiểm tra mã máy, thêm ảnh và mô tả rồi bấm **Lưu lỗi vào biên bản**. Ứng dụng giữ ảnh kèm tên người gửi và thời gian trong lịch sử biên bản. Khi dòng có một cột ghi chú phù hợp và còn đủ chỗ, nội dung sẽ nối vào ô đó. Bản xuất Excel, Word và PDF có phụ lục ảnh lỗi. Mọi người có quyền xem biên bản có thể xem ảnh này.
- Mở **Chấm công**, chọn **Vào ca** hoặc **Ra ca**, nhập công trình và chụp nhóm sau khi mọi người đồng ý. Cho phép camera và vị trí. Hệ thống lưu ảnh, người gửi, vị trí kèm nguồn, sai số nếu có và giờ máy chủ nhận ảnh. Giờ hiển thị theo Việt Nam. Vị trí do thiết bị cung cấp, quản trị cần đối chiếu với ảnh khi duyệt.
- Gemini chỉ nhận ảnh đã bỏ siêu dữ liệu để đếm người. Tọa độ và thời gian lưu riêng, ứng dụng không nhận dạng khuôn mặt. Tránh chèn chữ tọa độ trực tiếp lên ảnh. Người chụp chọn tên từng nhân viên có mặt và bấm **Gửi duyệt** trong 60 phút. Ghi lý do nếu số tên khác số AI đếm hoặc AI không đếm được. Nhân viên xem phiếu mình gửi. Quản trị kiểm tra ảnh, danh sách và duyệt hoặc từ chối.
- **Đọc kỹ** kiểm tra theo cột, phóng to chi tiết và hiển thị các giá trị đọc khác nhau để đối chiếu. Khi đọc một ảnh bảng, app mặc định dùng tối đa 3 lượt AI. Với nhiều ảnh, mặc định 2 lượt mỗi ảnh. Mỗi lần đếm người dùng tối đa 2 lượt. Hãy kiểm tra các ô thiếu, cảnh báo và số đo trước khi xác nhận.

Khi nâng cấp PostgreSQL với tài khoản chạy ứng dụng chỉ có quyền thao tác dữ liệu, quản trị cơ sở dữ liệu cần tạo hai bảng `attendance`, `fault_reports` và các chỉ mục theo `backend/app/db.py` trước khi phát hành. Cấp SELECT, INSERT, UPDATE, DELETE trên attendance và SELECT, INSERT trên fault_reports cho tài khoản này. Dự trù dung lượng cho ảnh và giới hạn quyền truy cập bản sao lưu.

## Đọc ảnh khác mẫu

- **Chụp / đọc AI** mặc định bật **Ghép theo nhãn và đơn vị**. Chế độ đối chiếu dùng hai lượt Gemini, có thể thêm lượt đọc kỹ. Máy chủ đối chiếu tên trường, nhóm trước và sau, đơn vị và mã thiết bị khi có. Mỗi đề xuất cho biết nhãn trên ảnh và trường đích.
- Nếu các lượt đọc khác nhau hoặc mã thiết bị chưa rõ, kiểm tra từng ô màu vàng. Nút chọn hàng loạt chỉ thêm các ô trống có độ tin cậy cao. Ứng dụng liệt kê giá trị không ghép được và yêu cầu xác nhận trước khi ghi. Không tự đổi đơn vị. Không điền phỏng đoán nếu phiếu nguồn không có thông tin.
- Với bảng lặp Excel, chọn **Nối tiếp** để thêm bản ghi mới. Khi chọn **Đối chiếu và sửa**, nếu cột thiết bị có một mã khớp duy nhất, app đối chiếu theo dòng chứa mã đó. Dùng tiêu đề rõ ràng, tách riêng trước và sau, ghi đơn vị trong nhãn và đặt tên trường Word hoặc PDF.
- Chế độ hai lượt vẫn có thể đọc sai cùng một ký tự. Đối chiếu số thập phân và mã trước khi chốt.

## Nối dòng và đọc nhiều ảnh

- Mở biên bản Excel và chọn **Chụp / đọc AI → Nối tiếp → Chọn nhiều ảnh**. Chọn tối đa 10 tệp mỗi đợt. Bạn có thể chụp lần lượt, bỏ hoặc đổi thứ tự ảnh trước khi đọc. Mỗi ảnh được kiểm tra chiều chữ riêng.
- Bấm **Đọc bằng Gemini** một lần cho cả đợt. Ứng dụng xử lý lần lượt và tính hạn mức theo từng lượt đọc. Mỗi ảnh ở chế độ đọc hai lần dùng hai lượt. So sánh với ảnh, sửa các ô cần thiết rồi xác nhận từng tệp theo thứ tự muốn ghi. Đợi thông báo đã lưu trước khi đóng. Dữ liệu chưa xác nhận sẽ mất nếu đóng đợt.
- Các dòng mới nối sau dòng cuối có dữ liệu trên cùng trang. Khi hết dòng, ứng dụng mở rộng các bảng hỗ trợ trước phần nhận xét và chữ ký. Dùng **Thêm dòng** khi nhập tay. Chọn **Đối chiếu và sửa** để kiểm tra ảnh của một dòng cũ và tránh thêm bản trùng.
- Hỗ trợ bảng lặp của mẫu VRV/VRF, nghiệm thu, nhật ký hiện trường, kiểm tra chất lượng và phiếu nhập kho. Mẫu Excel có bố cục hoặc công thức riêng có thể cần thêm dòng trống trong mẫu gốc. Word và PDF vẫn điền theo vị trí.
- Trên điện thoại, chọn **Từng dòng** để xem số đo, chạm một thẻ để xem đủ các cột. Chọn **Bảng Excel** để xem toàn trang. Quản trị viên xem lại từng ảnh và kết quả tại **Nhật ký tải lên**. AI có thể đọc sai chữ hoặc số đo, hãy đối chiếu trước khi chốt.

[**Cài bản 3.9.1 cho điện thoại**](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.9.1) · Cập nhật APK trên Android để chấm công bằng GPS.

## Cập nhật 3.1

- **Đối chiếu cả ô đã điền** cho phép quét lại biên bản cũ. App giữ nguyên ô cũ trừ khi bạn chọn thay thế. Nhóm kiểm tra các ô vàng trước khi xác nhận lưu. Với VRV, ứng dụng liệt kê thêm vị trí cần bổ sung ở dòng thiết bị nhận diện được.
- Mở **Nhật ký tải lên**, chọn một lượt để so sánh ảnh, số AI đọc, giá trị đã xác nhận và giá trị hiện tại. Vào **Mở biên bản → Lịch sử** để xem các lần sửa tiếp theo.
- Trước khi nâng cấp máy chủ PostgreSQL dùng tài khoản giới hạn quyền, tạo bảng `scan_reviews` theo [db.py](backend/app/db.py) và cấp quyền SELECT, INSERT, UPDATE. Docker đã cài Tesseract với ngôn ngữ eng. Khi chạy cục bộ, cài tesseract-ocr và tesseract-ocr-eng để bật tự xoay.

## Dùng trên máy tính và điện thoại

| Thiết bị | Cách mở |
| --- | --- |
| Máy tính | Mở [IMT Management](https://datimt-scan-v2.onrender.com/) và đăng nhập bằng tài khoản nhóm. |
| Android | Mở bằng Chrome rồi thêm vào màn hình chính, hoặc dùng bản APK do người quản lý cung cấp. |
| iPhone và iPad | Mở bằng Safari, chọn **Chia sẻ → Thêm vào MH chính → Thêm**. |

Người dùng bản trực tuyến không cần cài máy chủ hay nhập khóa Gemini. Nếu bạn tự triển khai cho nhóm khác, xem [phần cài đặt](#chay-thu).

## Quản lý nhóm và thư mục

1. Quản trị viên vào **Thành viên → Thêm người**. Cấp tài khoản riêng cho từng nhân viên để nhật ký ghi đúng người gửi. Nhân viên đổi mật khẩu tạm khi đăng nhập lần đầu.
2. Vào **Biên bản → Thư mục → Tạo mới**. Đặt tên theo công trình hoặc nhóm việc, chẳng hạn *Tòa A · Bảo trì tháng 1*.
3. Mở thư mục, chọn **Phân công** và cấp quyền theo bảng bên dưới. Quyền áp dụng cho cả biên bản hiện có và biên bản tạo sau này.
4. Xem **Nhật ký tải lên** để tra cứu các lượt tải lên theo người gửi, thời điểm, biên bản và kết quả. Mở **Lịch sử** trong từng biên bản để kiểm tra thay đổi đã lưu.

| Quyền trong thư mục | Xem và xuất | Tạo và sửa | Phân công |
| --- | :---: | :---: | :---: |
| Không truy cập | — | — | — |
| Chỉ xem | Có | — | — |
| Tạo và sửa | Có | Có | — |
| Quản trị viên trong thư mục mình tạo | Có | Có | Có |

- Nhân viên chỉ thấy thư mục của mình và thư mục được phân công. **Quản trị viên xem được tất cả**, kể cả thư mục riêng của nhân viên.
- Khi thu hồi quyền, nhân viên mất quyền truy cập các biên bản trong thư mục đó, kể cả bản do chính họ tạo. Tệp đã tải về vẫn là bản sao độc lập.
- Với biên bản ngoài thư mục, dùng **Cùng làm** để cấp quyền theo từng biên bản. Người nhận liên kết hoặc mã QR vẫn phải đăng nhập đúng tài khoản được cấp quyền.

## Từ ảnh chụp đến biên bản

1. Mở đúng thư mục, chọn **Tạo biên bản**. Chọn mẫu có sẵn hoặc tải một mẫu trống lên, đặt tên rồi bấm **Tạo và mở biên bản**.
2. Chọn trang cần điền. Với PDF phẳng, dùng **Đặt ô PDF** để đặt vùng nhập và kiểm tra tọa độ trước khi đọc.
3. Chọn **Chụp / đọc AI → Chụp ảnh** hoặc **Chọn nhiều ảnh**. Giữ đủ tiêu đề và cột, tránh bóng đổ. Ứng dụng gửi ảnh tới máy chủ để tự xoay theo chiều chữ. Kiểm tra lại và bấm **Xoay ảnh** nếu cần.
4. Bấm **Đọc bằng Gemini**. Đối chiếu từng đề xuất với ảnh, đặc biệt là dấu phẩy thập phân, mã thiết bị và ô đánh dấu. Sửa giá trị nếu cần rồi chọn **Xác nhận điền**. Các ô bỏ chọn sẽ không được ghi.
5. Kiểm tra lần cuối, **Chốt** để khóa nhập và **Xuất tệp**. Chọn chia sẻ qua ứng dụng nếu thiết bị hỗ trợ, hoặc tải về rồi mở bằng Excel, gửi qua Zalo hay Gmail.

**Thử với mẫu bảo dưỡng.** Trên bản trực tuyến, chọn **Bảo dưỡng dàn lạnh VRV/VRF**. Chế độ đọc hai lần dùng hai lượt Gemini. Mã và số đo cần được người dùng kiểm tra, kể cả khi hai lần cho cùng kết quả. Một số nét viết tay có thể khiến AI nhầm 4 với 9. Hãy để trống ô chưa xác nhận.

Mỗi biên bản đang mở kiểm tra cập nhật sau mỗi 5 giây. Nếu hai người sửa cùng một ô, hãy đọc giá trị hiện tại trước khi lưu lại. Để lập biên bản khác, chọn biểu tượng hai tờ giấy có dấu cộng. Thao tác này dùng lại tệp mẫu gốc, bỏ qua các giá trị đã nhập trong ứng dụng.

### Chuẩn bị tệp

| Loại | Cách chuẩn bị |
| --- | --- |
| Excel `.xlsx` | Dùng ô trống, ô gộp hoặc `{{Tên trường}}`. Định dạng mã có số 0 đầu là Text. Mỗi trang tối đa 600 hàng và 60 cột, toàn tệp tối đa 40.000 ô hiển thị. |
| Word `.docx` | Dùng ô bảng trống, dòng chấm hoặc `{{Tên trường}}` trong thân tài liệu. |
| PDF `.pdf` | Tối đa 20 trang. Với bản scan, kiểm tra vùng nhập trước khi xuất. |
| Ảnh nguồn | JPG, PNG hoặc WebP. Ảnh đến máy chủ tối đa 18 megapixel. |

Tệp mẫu tối đa **8 MB**, tệp nguồn tối đa **12 MB**. Kho mã có [bốn mẫu Excel trống](backend/templates/). Mẫu VRV/VRF được cài riêng trong cơ sở dữ liệu trực tuyến. Khi tự chạy, bạn có thể tải mẫu VRV/VRF của mình lên qua **Tạo biên bản**.

### Dữ liệu và quyền riêng tư

Máy chủ lưu tài khoản, mật khẩu đã băm, mẫu gốc, dữ liệu điền, quyền truy cập và lịch sử. Khi chọn đọc AI, ứng dụng gửi ảnh đã xử lý, PDF hoặc nội dung trích từ tệp Office cùng thông tin mẫu tới Gemini. Chỉ gửi tài liệu bạn có quyền xử lý. Có thể nhập tay mà không gọi AI.

Nhật ký ghi tài khoản đang đăng nhập và cách chọn tệp. Một lượt đọc có thể xuất hiện trong nhật ký dù người gửi chưa lưu đề xuất. Kể từ bản 3.1, khi bấm đọc ảnh, máy chủ lưu bản JPEG đã xử lý cùng đề xuất và kết quả xác nhận trong cơ sở dữ liệu nhóm, kể cả khi người dùng chưa lưu đề xuất. Quản trị viên và quản lý trong phạm vi được phép xem lại ảnh tại **Nhật ký tải lên**. Ảnh cũ trước bản 3.1 không thể khôi phục qua nhật ký. Chưa có tính năng tự xóa theo thời hạn. Tệp PDF và Office dùng làm nguồn đọc không có ảnh đối chiếu trong nhật ký.

---

<a id="chay-thu"></a>

## Chạy thử trên máy cá nhân

Dùng Python 3.12, Node.js 22 và Git. Các lệnh bên dưới chạy trong Bash trên Linux, macOS hoặc WSL. Bản thử dùng SQLite riêng trên máy.

```bash
git clone --branch main --single-branch https://github.com/BuiVanDat2208/datimt.git
cd datimt
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt -r backend/tests/requirements.txt
(cd web && npm ci --ignore-scripts && npm run build)
```

**Khởi tạo quản trị viên lần đầu.** Chạy trong terminal riêng. Lệnh sau tạo mã ngẫu nhiên và chỉ đưa giá trị băm vào cấu hình máy chủ. Giữ kín mã hiển thị và nhập vào ô **Mã kích hoạt quản trị** khi mở ứng dụng lần đầu.

```bash
unset DATABASE_URL REQUIRE_POSTGRES RENDER
export LOCAL_HTTP=1
export DATIMT_DATA="$PWD/data"
activation="$(python -c 'import secrets; print(secrets.token_urlsafe(32))')"
export SETUP_HASH="$(printf '%s' "$activation" | python -c 'import hashlib,sys; print(hashlib.sha256(sys.stdin.buffer.read()).hexdigest())')"
printf 'Mã kích hoạt dùng một lần  %s\n' "$activation"
unset activation
python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --no-access-log
```

Mở [http://127.0.0.1:8000](http://127.0.0.1:8000). Đặt tên đăng nhập dài 3–48 ký tự, dùng chữ Latin không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang. Mật khẩu dài ít nhất 10 ký tự. Sau khi đã tạo quản trị viên, giữ nguyên thư mục dữ liệu và chạy lại máy chủ mà không cần tạo mã mới.

### Cấu hình máy chủ

Ứng dụng đọc biến môi trường của tiến trình. Không đưa khóa, mật khẩu, mã kích hoạt hoặc tài liệu thực tế vào Git.

| Biến | Công dụng |
| --- | --- |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL của máy chủ. Dùng kết nối TLS khi triển khai trực tuyến. |
| `REQUIRE_POSTGRES` | Đặt `1` để dừng nếu thiếu PostgreSQL. Dockerfile đã bật sẵn. |
| `SETUP_HASH` | SHA-256 dạng hex của mã kích hoạt cho cơ sở dữ liệu mới. |
| `GEMINI_API_KEY` | Khóa Gemini riêng trên máy chủ. Có thể bỏ qua khi chỉ thử nhập tay. |
| `GEMINI_MODEL` | Tùy chọn. Giá trị mặc định nằm trong [vision.py](backend/app/vision.py). |
| `AI_DAILY_LIMIT` | Mặc định 150 lượt cho cả nhóm trong 24 giờ. Mỗi người tối đa 25 lượt trong một giờ. |
| `DATIMT_DATA` | Thư mục SQLite khi chạy cục bộ. Mặc định là `data/`. |
| `LOCAL_HTTP` | Chỉ đặt `1` khi thử ở địa chỉ loopback. Bỏ biến này khi triển khai qua HTTPS. |

### Kiểm thử

Từ thư mục gốc, kích hoạt môi trường Python rồi chạy lệnh dưới đây. Bộ kiểm thử dùng SQLite tạm, kiểm tra đăng nhập, phân quyền, sửa đồng thời, nhật ký và xuất tệp. Kiểm thử AI sử dụng dữ liệu mô phỏng.

```bash
unset DATABASE_URL REQUIRE_POSTGRES RENDER TEST_EMPTY_DATABASE
PYTHONPATH=backend python -m pytest -q backend/tests
(cd web && npm run build)
```

Chỉ chạy thử PostgreSQL trên cơ sở dữ liệu thử nghiệm trống và riêng biệt. Không trỏ bộ kiểm thử vào dữ liệu đang dùng.

### Kiểm thử kết nối và tải

Chạy trên Linux hoặc macOS với môi trường Python đã cài các gói của dự án. Dùng thư mục gốc của kho mã. Tập lệnh khởi động Uvicorn nội bộ, không gửi ảnh đến Gemini. Không chạy với cơ sở dữ liệu thật.

```bash
unset DATABASE_URL REQUIRE_POSTGRES RENDER GEMINI_API_KEY
(cd web && npm run build)
python -m pip install playwright
python -m playwright install chromium
PYTHONPATH=backend python backend/tests/browser_local.py
PYTHONPATH=backend python backend/tests/load_local.py
```

- `browser_local.py` kiểm tra các kích thước màn hình, ngắt mạng, khôi phục kết nối, lưu lỗi không gửi trùng, đăng xuất và nội dung bộ nhớ đệm công khai.
- `load_local.py` tạo 100 tài khoản thử, kiểm tra mở trang, đăng nhập, cùng nhập 100 ô, tranh chấp cùng ô và đối chiếu dữ liệu đã lưu. Khi 100 người cùng sửa một ô trống với 100 giá trị khác nhau, kết quả đúng là một lượt lưu và 99 phản hồi 409. Mặc định dùng SQLite tạm. Khi cần PostgreSQL, cung cấp một cơ sở dữ liệu thử trống trên 127.0.0.1 qua `DATABASE_URL` và đặt `TEST_EMPTY_DATABASE=yes`. Xóa cơ sở dữ liệu thử sau khi dùng.
- Giao diện và nhận diện thương hiệu nằm trong `web/src/identity.css` và `web/src/shared.tsx`. Xử lý kết nối nằm trong `web/src/connection.ts`, danh sách tệp công khai ở `web/build-shell.mjs`. Máy chủ tách truy vấn thư mục trong `backend/app/workspace.py` và giới hạn tác vụ nặng trong `backend/app/capacity.py`.
- Mã gói, tên dự án Xcode, tên cầu nối và cookie cũ vẫn giữ nguyên để cập nhật ứng dụng tương thích với phiên bản đã cài.

### Triển khai bằng Render và Neon

1. Dùng PostgreSQL riêng cho từng nhóm. Sao lưu trước khi cập nhật hệ thống có dữ liệu. Với tài khoản ứng dụng giới hạn quyền, quản trị cơ sở dữ liệu cần chạy đầy đủ phần `DDL` trong [db.py](backend/app/db.py) và cấp quyền sử dụng schema, đọc và ghi các bảng cần thiết.
2. Tạo Web Service dùng [Dockerfile](Dockerfile) ở gốc nhánh `datimt-scan-v2`. Đặt `DATABASE_URL`, `GEMINI_API_KEY` và giá trị `SETUP_HASH` của lần cài mới trong phần biến môi trường riêng của dịch vụ.
3. Dùng HTTPS, đặt đường dẫn kiểm tra là `/api/health`. Sau khi triển khai, kiểm tra phiên bản, đăng nhập và thử một biên bản mẫu trước khi cấp quyền cho nhóm.
4. Khi cập nhật, giữ nguyên cơ sở dữ liệu và cấu hình. Nếu dịch vụ đang triển khai thủ công, chọn đúng commit đã kiểm thử trên nhánh này.

## Biên dịch ứng dụng điện thoại

Hai dự án mở giao diện web qua HTTPS và tích hợp chức năng của điện thoại để chụp, lưu và chia sẻ tệp. Nếu chuyển máy chủ, cập nhật tên miền ở cả [Main.java](Mobile/Android/src/Main.java) và [DatIMT.swift](Mobile/iOS/DatIMT.swift).

### Android 8 trở lên

Cần JDK 21, Android SDK Platform 35, Build Tools 35.0.0, Python 3 và Bash. Đặt `ANDROID_HOME` trỏ tới SDK, `KEYSTORE` trỏ tới kho khóa ký và `PASSFILE` trỏ tới tệp mật khẩu của kho khóa. Dùng đường dẫn tuyệt đối và giữ hai tệp ký ngoài kho mã.

```bash
bash Mobile/Android/build.sh
```

Tập lệnh tạo `Mobile/Android/IMT_Management_3.9.1.apk` và kiểm tra chữ ký. Dùng cùng khóa ký khi phát hành bản cập nhật cho người đã cài APK.

### iPhone và iPad từ iOS 16

Mở [DatIMT.xcodeproj](Mobile/iOS/DatIMT.xcodeproj/) bằng Xcode trên macOS. Chọn **Signing & Capabilities → Team**, đặt Bundle Identifier phù hợp rồi chạy trên thiết bị. Cần ký với tài khoản Apple phù hợp để phân phối. [Trang phát hành](https://github.com/BuiVanDat2208/datimt/releases/tag/v3.9.1) có mã nguồn và IPA chưa ký.

Trước khi triển khai rộng, thử chụp ảnh, xoay ảnh, lưu tệp và chia sẻ trên thiết bị thật của nhóm.
