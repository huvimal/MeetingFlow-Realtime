# Results

## Single sentences

451 sentences written by Gemma 2 9B. The training sentences came from a different model (Qwen 2.5 7B) and use other people, tasks and topics.

| | Right kind | Tasks found | False tasks | Decisions found | Questions found |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keyword rules | 78.0% | 110 of 156 | 14 | 50 of 59, 4 false | 42 of 47, 28 false |
| MeetingFlow | 92.5% | 143 of 156 | 0 | 53 of 59, 3 false | 41 of 47, 7 false |

Of the 143 tasks found, the owner is right for 140 (97.9%), the date for 142 (99.3%) and both for 139 (97.2%).

Rows are the true kind, columns the kind given:

| | assign | commit | decision | question | other |
| --- | ---: | ---: | ---: | ---: | ---: |
| assign | 83 | 0 | 0 | 3 | 1 |
| commit | 3 | 57 | 1 | 0 | 8 |
| decision | 0 | 0 | 53 | 0 | 6 |
| question | 0 | 0 | 0 | 41 | 6 |
| other | 0 | 0 | 2 | 4 | 183 |

## Whole meetings

8 meetings with 180 sentences, also written by Gemma 2 9B, with greetings, replies and side remarks. Eight other meetings were used during development and are not counted here.

| | Right kind | Tasks found | False tasks | Decisions found | Questions found |
| --- | ---: | ---: | ---: | ---: | ---: |
| Keyword rules | 85.0% | 38 of 51 | 5 | 4 of 6, 3 false | 18 of 18, 9 false |
| MeetingFlow | 87.2% | 38 of 51 | 0 | 4 of 6, 3 false | 16 of 18, 7 false |

Sentences given the wrong kind:

- Nhung: Mình đã khảo sát một số địa điểm rồi, tuần sau mình gửi cho mọi người xem. (commit, given other)
- Sơn: Ok, mình đồng ý, Nhung lập kế hoạch tuyển dụng cho quý tới nhé. (assign, given other)
- Kiên: Mình muốn chụp lại một số ảnh sản phẩm mùa hè, Nhung có thể chụp trong tuần này không? (assign, given question)
- Sơn: Ừm, nhớ chụp thật đẹp nhé, để thu hút khách hàng. (assign, given other)
- Kiên: Còn máy in mã vạch đang có vấn đề, Sơn có thể cấu hình lại được không? (assign, given question)
- Kiên: Riêng mình, sẽ rà soát thêm về điều khoản bảo hành trước khi ký hợp đồng. (commit, given other)
- Kiên: Phải nhớ nhắc khách thanh toán kịp thời, tránh ảnh hưởng đến dòng tiền. (assign, given other)
- Kiên: Mình nghĩ nên để Yến phụ trách phần này, Yến có mắt thẩm mỹ rất tốt. (assign, given other)
- Yến: Trước tiên, về thời gian bảo hành, chúng ta đã thống nhất 12 tháng như đề xuất trước đây phải không? (question, given decision)
- Yến: Được rồi, họp vào thứ Hai, 9h sáng. (decision, given other)
- Vy: Mọi người đồng ý với kế hoạch này? (question, given other)
- Sơn: Chào Yến, chào Quân, mọi người đã sẵn sàng cho cuộc họp chưa? (other, given question)
- Sơn: Về nhà cung cấp bao bì, mình đã liên hệ được với ba đơn vị, sẽ gửi báo giá cho mọi người vào chiều nay. (commit, given other)
- Sơn: Chúng ta nên thống nhất mở cửa hàng vào tháng 8 này. (other, given decision)
- Sơn: Vậy là xong phần trình bày, còn có thắc mắc gì không? (other, given question)
- Vy: Thì mình cứ duy trì như vậy cho đến cuối năm, sau đó xem xét lại. (decision, given other)
- Kiên: Thôi, cứ tập trung hoàn thành trước hết tuần này được không? (assign, given question)
- Vy: Ừ, nhớ gửi cho mình bản thống kê để mình cùng xem xét. (assign, given commit)
- Kiên: Còn Hà, quý tới mình sẽ cần tuyển thêm nhân sự, bạn có thể lập kế hoạch được không? (assign, given question)
- Vy: Tớ có thể chụp ngay trong tuần này. (commit, given other)
- Kiên: Vậy tuyệt vời, Vy làm ơn chụp ảnh thật đẹp. (assign, given other)
- Hà: Thế là về thời gian bảo hành và thưởng cuối năm, mình sẽ thống nhất sau khi Hà hoàn thành thống kê. (other, given decision)
- Yến: Chào Long, Kiên, mọi người có mặt rồi nhỉ? (other, given question)

## Wrong owner or date on single sentences

- Hà: Vy ơi, tuần này nhớ backup dữ liệu khách hàng cho tớ, trước thứ Tư là được. Wanted Vy, trước thứ Tư; got Vy, 2026-12-18.
- Sơn: Em ráng dọn dẹp hết xong hướng dẫn tổng đài cuối tuần này nhé. Wanted Sơn, cuối tuần này; got nobody, 2026-12-18.
- Kiên: Em chụp ảnh sản phẩm mùa hè xong trước trưa mai nhé. Wanted Kiên, trước trưa mai; got nobody, 2026-12-17.
- Quân: Em gửi lịch giao hàng cho kho Bình Dương ngày kia nhé. Wanted Quân, ngày kia; got nobody, 2026-12-18.

## Single sentences given the wrong kind

- Mình rà soát lại cái điều khoản bảo hành này cho đến cuối tháng, mọi người cứ yên tâm. (commit, given other)
- Mình nghĩ có thể tham khảo thêm ý tưởng nhà cung cấp bao bì này, chứ nhỉ? (other, given question)
- Bên cạnh những thành tích đã đạt được, em muốn hỏi về định hướng thưởng cuối năm năm nay. (question, given other)
- Thế anh/chị có biết nhà cung cấp bao bì đó còn hoạt động không, hiện tại nguồn cung cấp bao bì có ổn định không. (question, given other)
- Đồng ý với phương án mở rộng mạng lưới giao hàng ở miền Tây theo trục từ Sài Gòn - Cần Thơ - Long Xuyên. (decision, given other)
- Em check hóa đơn điện tháng này trước thứ Tư, mọi người. (commit, given other)
- Hà, em có thể nhắc khách hàng về việc thanh toán đợt hai cho hợp đồng không, vì mình đang muốn chuyển sang giai đoạn tiếp theo. (assign, given other)
- Chị, em konfig máy in mã vạch là được. (commit, given other)
- Rồi tuyến miền Tây là sao, chưa có cập nhật. (question, given other)
- Chả biết có ai mặn mà mướn công ty mình làm hệ thống tổng đài nữa không. (other, given question)
- Vậy là chọn nhà cung cấp X thì ok, bao bì đảm bảo chất lượng và giá cả hợp lý. (decision, given other)
- Mở cửa hàng Cần Thơ là xong chưa. (question, given other)
- Em ráng dọn dẹp hết xong hướng dẫn tổng đài cuối tuần này nhé. (commit, given assign)
- Chuyện quảng cáo em chạy lại báo cáo chi phí tuần sau. (commit, given other)
- Sơn, anh có thể kiểm tra hóa đơn điện tháng này giúp mọi người được không? (assign, given question)
- Bây giờ thì hướng dẫn cho tổng đài đã hoàn thành rồi, mọi thứ đã được thống nhất và gửi đi. (other, given decision)
- Về việc rà soát điều khoản bảo hành, thì em đã hoàn thành công việc này cách đây một thời gian rồi, mọi thứ đều đã được cập nhật và thống nhất. (other, given decision)
- Em chụp ảnh sản phẩm mùa hè xong trước trưa mai nhé. (commit, given assign)
- Mình khảo sát mặt bằng Thủ Đức xong trong tuần này, rồi báo cáo mọi người. (commit, given other)
- Như vậy là tụi mình đã đồng ý sử dụng nhà cung cấp bao bì A, giá cả hợp lý mà chất lượng cũng tốt. (decision, given other)
- Em gửi lịch giao hàng cho kho Bình Dương ngày kia nhé. (commit, given assign)
- Mình chạy lại báo cáo chi phí quảng cáo cho anh nhé, ngày mai mình hoàn thành rồi ạ. (commit, given other)
- Sao hệ thống tổng đài hôm nay cập nhật chưa được ổn định nhỉ. (question, given other)
- Em tính chốt lại giá thuê xe cho luôn, cuối tháng là em xong. (commit, given decision)
- Rồi, vậy là chúng ta nhất trí mở cửa hàng mới ở Cần Thơ, ba tháng sau chúng mình bắt đầu hoạt động. (decision, given other)
- Long, anh có thể đàm phán lại giá thuê xe được không? (assign, given question)
- Mình khảo sát mặt bằng Thủ Đức sáng mai rồi báo cáo lại mọi người. (commit, given other)
- Nói đi, anh/chị có biết nhà cung cấp bao bì nào tốt không, chứ mấy cái này mình đang lo lắng lắm. (question, given other)
- À, tuyến miền Tây thì... tạm thời có thể thử, coi sao. (other, given question)
- Hệ thống tổng đài giờ nó hoạt động cũng khá ổn áp rồi, nhỉ? (other, given question)
- Vậy là bọn mình nhất trí mở cửa hàng ở Cần Thơ, bắt đầu từ tháng sau nhá. (decision, given other)
- Yến, chị có thể rà soát lại toàn bộ điều khoản bảo hành được không? (assign, given question)
- Mình chạy lại báo cáo chi phí quảng cáo. (commit, given other)
- Thưởng cuối năm năm nay là 3 tháng lương, được tính theo mức lương hiện tại. (decision, given other)
