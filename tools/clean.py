"""Drop training sentences in which the model repeated its instructions instead of speaking. Reads data/raw.jsonl, writes data/train.jsonl."""
import json
import re
import unicodedata

LEAK = re.compile(r"không hứa|giao việc|nói(?: với \w+)?: ?[\"“]|^\w+ (?:nói|hỏi|xin phép|chia sẻ|chốt|gợi ý|báo cáo|đề xuất)\b|sug|chưa ai nhận|chưa có ai nhận|chưa chốt|[\"“”*]|nguyên văn|everyone|không nhắc|thời hạn nào", re.I)
ASKS = re.compile(r"\?|\b(?:gì|nào|sao|bao nhiêu|bao giờ|bao lâu|chưa|không|ai)\b", re.I)
seen, out = set(), []
for line in open("data/raw.jsonl"):
    row = json.loads(line)
    row["text"] = text = unicodedata.normalize("NFC", row["text"])
    if not row.pop("ok") or text in seen or LEAK.search(text) or (row["kind"] == "question" and not ASKS.search(text)):
        continue
    if row["kind"] in ("info", "past", "idea") and text.endswith("?"):
        continue
    if row["kind"] == "commit" and not re.search(r"\b(?:em|mình|tôi|tớ|anh|chị|để)\b", text, re.I):
        continue
    seen.add(text)
    out.append(row)
out.sort(key=lambda r: (r["kind"], r["text"]))
with open("data/train.jsonl", "w") as f:
    f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in out)
print(len(out), "sentences kept")
