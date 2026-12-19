"""Write whole Vietnamese meetings with an open model. data/meetings-*.jsonl hold their sentences, labelled afterwards
by an AI assistant that read them before any model saw them."""
import json
import os
import random
import sys

from generate import PEOPLE, TASKS, TOPICS, DEADLINES, urllib

SPLIT = sys.argv[1]  # dev or test
rng = random.Random({"dev": "whole-meetings", "test": "whole-meetings-test"}[SPLIT])
for n in range(8):
    people, tasks, topics, due = rng.sample(PEOPLE["test"], 3), rng.sample(TASKS["test"], 3), rng.sample(TOPICS["test"], 2), rng.sample(DEADLINES, 3)
    ask = (f"Viết biên bản nguyên văn một cuộc họp ngắn của ba người {', '.join(people)} về {topics[0]} và {topics[1]}. Khoảng 18 lượt nói, mỗi lượt một hoặc hai câu, nói chuyện tự nhiên như người thật, có chào hỏi, đồng ý, hỏi lại, kể việc đã làm. "
           f"Trong cuộc họp có người được giao hoặc tự nhận: {tasks[0]} ({due[0]}), {tasks[1]} ({due[1]}), {tasks[2]}. Có một quyết định chung và một câu hỏi chưa ai trả lời được. Mỗi lượt một dòng theo dạng \"Tên: lời nói\". Không ghi gì khác.")
    body = {"model": os.environ["LLM_MODEL"], "temperature": 0.8, "seed": n + {"dev": 0, "test": 100}[SPLIT], "max_tokens": 1500, "messages": [{"role": "user", "content": ask}]}
    request = urllib.request.Request(os.environ["LLM_BASE_URL"].rstrip("/") + "/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=1200) as response:
        print("MEETING " + json.dumps({"id": n, "text": json.loads(response.read())["choices"][0]["message"]["content"]}, ensure_ascii=False), flush=True)
