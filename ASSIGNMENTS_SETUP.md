# Kho bài tập dùng chung và cấu hình thi

## Các tệp
- `assignments.html`: giao diện người học. Học viên chỉ cần dùng trang GitHub Pages, không vào Supabase dashboard.
- `supabase/assignments.sql`: schema, RPC và RLS. Đáp án lưu trong bucket riêng tư.
- `exam-config.json`: phạm vi GK/CK và loại chế độ quiz đã thống nhất.

## Cần cấu hình Supabase trước khi chạy thật
1. Tạo Supabase project.
2. Chạy toàn bộ `supabase/assignments.sql` trong SQL Editor.
3. Tạo bucket riêng tư `assignment-answers`. Đưa file đáp án vào đây, giữ đúng object path trong `assignments.answer_path`.
4. Tạo bucket công khai `assignment-problems` cho đề bài PDF. Đổi `problem_path` trong DB thành URL đầy đủ hoặc cập nhật hàm `publicProblemUrl` trong trang để trỏ bucket này.
5. Trong `assignments.html`, thay `YOUR_SUPABASE_PROJECT_URL` và `YOUR_SUPABASE_ANON_KEY`. Chỉ dùng anon key công khai, tuyệt đối không đưa service_role key vào HTML.
6. Thêm bản ghi assignment với `published=false`, kiểm tra path đề/đáp án, sau đó đặt `published=true`.

## Quy tắc 40 phút
- Máy chủ tạo `started_at` và `deadline_at`, không tin đồng hồ trình duyệt.
- Reload trang có thể tiếp tục lượt đang chạy.
- RPC chỉ đánh dấu hoàn thành khi nộp trước deadline.
- Không yêu cầu điểm tối thiểu. Đáp án mở sau khi nộp hợp lệ.
- Với PDF tự luận, timer chỉ chứng minh lượt bắt đầu/nộp trong hạn, không xác minh chất lượng bài giải. Muốn xác minh cần quiz chấm tự động hoặc upload bài làm.

## Phạm vi đề thi
Dữ liệu `exam-config.json` giữ phạm vi đã xác nhận. Week 8 là tuần thi học kỳ, không tự tạo nội dung bài giảng. Phần ATT, ATP, ATE là các mã chủ đề cần được gắn metadata đúng trong ngân hàng câu hỏi để lọc chính xác.
