# MeetingFlow

Listen to a Vietnamese meeting, or paste its transcript, and get the tasks with an owner and a real date. Sorting runs in the browser with a small model trained for this project: no server, no account, no API key.

![A sample meeting with its tasks placed on the days they are due](docs/demo.png)

## What it does

- Turns live speech into text with the browser's own recogniser, or reads `.txt`, `.vtt` and `.srt` files
- Sorts every sentence: a task for someone, a task the speaker takes on, a decision, a question, or nothing to note
- Turns "trước 5 giờ chiều mai" or "thứ Ba tuần sau" into a date and places the task on that day
- Keeps the original words beside every task, so you can check them
- Lets you correct anything, then copies the minutes or saves CSV and calendar (.ics) files

## Results

The model and its settings were fixed before either test was scored. The whole meetings are the stricter test: the single sentences had already been read for quality when the wording patterns were written, while the meetings were only opened afterwards.

| | Keyword rules | MeetingFlow |
| --- | ---: | ---: |
| 451 single sentences, right kind | 78.0% | **92.5%** |
| Tasks found, of 156 | 110, plus 14 false | **143, none false** |
| 8 whole meetings (180 sentences), right kind | 85.0% | **87.2%** |
| Tasks found, of 51 | 38, plus 5 false | **38, none false** |

Of the 143 tasks found in single sentences, 97.9% had the right owner and 99.3% the right date.

**In whole meetings it misses about one task in four.** It finds as many as the keyword rules and raises no false ones, but people in a meeting often ask indirectly, for example by saying who would be good at something. Read the transcript before you send the minutes. A sentence takes one click to mark as a task.

[Full report, with every mistake](reports/benchmark.md)

## Where the data comes from

- **Training:** 1,635 sentences written by Qwen 2.5 7B, with the label, owner and deadline decided before the sentence was written. Sentences in which the model repeated its instructions were removed. Another 135 short replies are handwritten.
- **Test:** sentences and meetings written by a different model, Gemma 2 9B, about other people, tasks and topics. An AI assistant read them, dropped 27 unclear sentences and labelled the meetings before scoring.
- No real meeting was used. Results on real recordings will be lower, also because speech recognition makes mistakes.

## How it works

```mermaid
flowchart LR
    M[Microphone or transcript] --> S[Sentences with speaker]
    S --> H[Names and dates hidden]
    H --> C[Classifier: five kinds]
    C -->|task| O[Owner: who is asked, or the speaker]
    C -->|task| D[Deadline: phrase to date]
    O --> R[You review]
    D --> R
    R --> E[Minutes, CSV, calendar]
```

- **The classifier is logistic regression** on words, word pairs and a few wording patterns. It is a 300 KB file and needs no download of its own.
- **Names and dates are hidden from it**, so it learns how people ask for work, not who they are.
- **Dates come from rules, not from the model**, so the same phrase always gives the same day. "Cuối tuần" means Friday.

## Privacy

The transcript stays in the page and is gone when you close it. Live listening is the exception: Chrome and Edge send the audio to their makers to turn it into text, and the app says so beside the button.

## Run it

Needs Node 22:

```bash
npm install
npm run dev
```

Checks: `npm test` for the engine, `npm run bench` for the results above, `npm run train` to build the model again, and `npm run build && npm run e2e` for the app in a real browser. The microphone test uses a stand-in recogniser, so live listening itself is not covered by tests.

The site is static. To publish it on GitHub Pages, open Settings > Pages and set Source to GitHub Actions. `netlify.toml` is ready for Netlify.

## The earlier version

[`python/`](python) holds the WebSocket prototype with session recovery and human review.
