"""Write labelled Vietnamese meeting sentences with an open model.

python tools/generate.py train 0 6     part 0 of 6 of the training set (LLM_MODEL, LLM_BASE_URL)

The label, owner and deadline are decided first and the model only writes the sentence, so every label
is known. Training and test sentences use different tasks, people and topics, and different models.
"""
from __future__ import annotations

import itertools
import json
import os
import random
import sys
import urllib.request

PEOPLE = {"train": ["Lan", "Minh", "Hùng", "Trang", "Tuấn", "Phương", "Đức", "Mai", "Khoa", "Ngọc", "Bảo", "Thảo"], "test": ["Hà", "Quân", "Vy", "Long", "Yến", "Sơn", "Nhung", "Kiên"]}
TASKS = {
    "train": ["gửi báo giá cho khách hàng", "cập nhật bảng chấm công", "sửa lỗi đăng nhập trên ứng dụng", "đặt phòng họp tầng 3", "liên hệ nhà cung cấp giấy in", "viết bài giới thiệu sản phẩm mới",
              "kiểm tra tồn kho chi nhánh Đà Nẵng", "chuẩn bị slide cho buổi demo", "gọi lại cho anh Thành bên công ty Hoa Sen", "tổng hợp phản hồi của khách hàng", "duyệt mẫu thiết kế banner", "lên lịch phỏng vấn ứng viên",
              "nộp hồ sơ thuế quý 4", "cài đặt máy chủ thử nghiệm", "in hợp đồng thuê kho", "đối soát công nợ tháng 11", "quay video hướng dẫn sử dụng", "mua quà cho đối tác", "viết test cho phần thanh toán",
              "soạn email xin lỗi khách", "bảo dưỡng xe tải 51C", "cập nhật giá trên website", "đào tạo nhân viên mới ca tối", "xin báo giá vận chuyển", "làm báo cáo doanh thu theo vùng", "gia hạn tên miền công ty",
              "kiểm kê thiết bị văn phòng", "gửi mẫu thử cho phòng kỹ thuật", "chốt danh sách khách mời", "dịch tài liệu sang tiếng Anh"],
    "test": ["soạn biên bản nghiệm thu", "đổi nhà in danh thiếp", "chạy lại báo cáo chi phí quảng cáo", "gửi lịch giao hàng cho kho Bình Dương", "thiết kế lại trang chủ", "khảo sát mặt bằng ở Thủ Đức", "kiểm tra hóa đơn điện tháng này",
             "lập kế hoạch tuyển dụng quý tới", "sao lưu dữ liệu khách hàng", "đàm phán lại giá thuê xe", "viết hướng dẫn cho tổng đài", "chụp ảnh sản phẩm mùa hè", "nhắc khách thanh toán đợt hai", "cấu hình lại máy in mã vạch",
             "đặt vé máy bay đi Hà Nội", "rà soát điều khoản bảo hành"]}
DEADLINES = ["hôm nay", "chiều nay", "trước 5 giờ chiều nay", "ngày mai", "sáng mai", "trước trưa mai", "ngày kia", "thứ Sáu", "trước thứ Tư", "sáng thứ Hai", "cuối tuần này", "thứ Ba tuần sau", "đầu tuần sau", "trong tuần này", "cuối tháng",
             "ngày 25 tháng 12", "trước ngày 5/1", "trong 3 ngày nữa", "tuần sau", "15/1"]
TOPICS = {"train": ["ngân sách marketing", "lịch ra mắt ứng dụng", "chính sách làm việc từ xa", "giá bán đại lý", "quy trình đổi trả", "phần mềm kế toán", "kho hàng ở quận 12", "chương trình khách hàng thân thiết", "sự cố máy chủ", "đồng phục nhân viên"],
          "test": ["tuyến giao hàng miền Tây", "hệ thống tổng đài", "thưởng cuối năm", "mở cửa hàng ở Cần Thơ", "nhà cung cấp bao bì", "thời gian bảo hành"]}
STYLE = ["tự nhiên, ngắn", "thân mật, có từ đệm như nhé, nha, ạ", "trang trọng", "dài hơn một chút, có lý do", "nói vội, không cần chủ ngữ đầy đủ nếu vẫn rõ", "giọng miền Nam"]
KINDS = {"assign": 5, "commit": 4, "decision": 3, "question": 3, "past": 3, "idea": 3, "info": 4}


def plan(split: str, rng: random.Random) -> dict:
    kind = rng.choice([k for k, n in KINDS.items() for _ in range(n)])
    speaker, other = rng.sample(PEOPLE[split], 2)
    task, topic, style = rng.choice(TASKS[split]), rng.choice(TOPICS[split]), rng.choice(STYLE)
    deadline = rng.choice(DEADLINES) if rng.random() < 0.75 else ""
    due = f' Phải có nguyên văn thời hạn "{deadline}".' if deadline else " Không nhắc đến thời hạn nào."
    ask = {
        "assign": f'{speaker} giao việc cho {other}: {task}. Phải gọi tên {other}.{due}',
        "commit": f'{speaker} tự nhận sẽ làm việc: {task}. Xưng em, mình, anh hoặc chị, không nói tên mình.{due}',
        "decision": f'{speaker} chốt một quyết định chung của cả nhóm về {topic}. Nói rõ đã thống nhất điều gì. Không giao việc cho ai.',
        "question": f'{speaker} hỏi một câu về {topic} mà cuộc họp chưa có câu trả lời. Không giao việc cho ai.',
        "past": f'{speaker} báo cáo rằng việc "{task}" đã làm xong từ trước. Không hứa làm thêm gì.',
        "idea": f'{speaker} gợi ý cân nhắc một ý tưởng về {topic}, chưa chắc chắn, chưa ai nhận làm và chưa chốt.',
        "info": f'{speaker} chia sẻ một thông tin hoặc nhận xét về {topic}. Không giao việc, không hỏi, không chốt gì.'}[kind]
    out = {"kind": kind, "speaker": speaker, "ask": ask, "style": style}
    if kind in ("assign", "commit"):
        out |= {"owner": other if kind == "assign" else speaker, "task": task, "deadline": deadline}
    return out


def write(item: dict) -> str:
    body = {"model": os.environ["LLM_MODEL"], "temperature": 0.8, "seed": item["seed"], "max_tokens": 120, "messages": [
        {"role": "system", "content": "Bạn viết lời thoại cho cuộc họp công ty ở Việt Nam. Chỉ viết đúng MỘT câu nói bằng tiếng Việt, đúng như người thật nói trong họp. Không ghi tên người nói ở đầu, không dùng dấu ngoặc kép, không giải thích."},
        {"role": "user", "content": f"{item['ask']}\nPhong cách: {item['style']}."}]}
    request = urllib.request.Request(os.environ["LLM_BASE_URL"].rstrip("/") + "/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=600) as response:
        text = json.loads(response.read())["choices"][0]["message"]["content"]
    return " ".join(text.split()).strip(' "“”')


def acceptable(item: dict, text: str) -> bool:
    """Drop sentences that plainly ignored the instructions."""
    low = text.casefold()
    if not 8 <= len(text) <= 320 or any("\u4e00" <= c <= "\u9fff" for c in text) or low.startswith((item["speaker"].casefold() + ":", "dạ, đây là")):
        return False
    if item["kind"] == "assign" and item["owner"].casefold() not in low:
        return False
    return not item.get("deadline") or item["deadline"].casefold() in low


def main():
    split, part, parts = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    total = {"train": 2400, "test": 480}[split]
    rng = random.Random(f"meeting-{split}")
    items = [plan(split, rng) | {"seed": 1000 + n} for n in range(total)]
    for item in itertools.islice(items, part, None, parts):
        text = write(item)
        ok = acceptable(item, text)
        print("ROW " + json.dumps({k: v for k, v in item.items() if k not in ("ask", "style", "seed")} | {"text": text, "ok": ok}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
