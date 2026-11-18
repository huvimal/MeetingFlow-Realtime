# MeetingFlow Realtime

A durable streaming-transcript workflow with real local WebSockets, partial/final reconciliation, session reconnect, explicit corrections and evidence-bound human review of action drafts.

**This version uses authored transcript replay and manual corrections. It does not capture microphone audio, call a speech provider, measure ASR quality or perform speaker diarization.** The local ML component is a small actually trained commitment-intent classifier, not an abstractive meeting summarizer.

## Run (Windows, Python 3.11)

```powershell
cd "D:\AI-Projects\outputs\MeetingFlow-Realtime"
$env:OPENBLAS_NUM_THREADS="2"
$env:OMP_NUM_THREADS="2"
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
.\.venv\Scripts\python.exe -B pipeline.py
.\.venv\Scripts\python.exe -B -m uvicorn app:app --host 127.0.0.1 --port 8529 --ws websockets
```

Open http://127.0.0.1:8529. No GPU, Docker, paid API or external meeting data is required. Bind to localhost and use one server worker. The initial session capability is stored in this browser tab's sessionStorage; reload resumes it if the database still exists. New session creates a distinct capability. A fresh browser tab creates a separate session by default.

## Demo

1. Click **Replay sample meeting**. Watch partial text become final. The replay includes a duplicate frame, an obsolete partial and a simulated interruption.
2. During replay, click **Disconnect viewer**. The browser's HTTP producer continues. Click **Reconnect viewer** to restore the full durable snapshot and current server sequence.
3. Inspect an action draft's quoted source, revision and intent score. Edit text/owner/due phrase, enter a reviewer name, check the confirmation box and click **Approve**.
4. Click **Download approved JSON**. Only current approved tasks are exported; nothing is emailed or scheduled.
5. Select that task's source segment, change its text and click **Save correction**. The old task becomes stale and disappears from approved export. Review the new draft instead. Manual drafting is available for a finalized segment even if the classifier missed it.

Replay is browser-paced: closing the page stops that producer. Disconnecting the WebSocket viewer alone does not stop HTTP replay. Audio continuity, live speaker identity, speech finalization or real-provider failure recovery are not demonstrated. The provider_error event is a deliberately simulated status update.

## State and protocol contract

Each source frame has event_id, type, segment_id, revision, speaker and text. Types: partial, final, correction, provider_error. Revisions are positive bounded integers and content changes must increase revision. Finalization can seal identical content at the same revision; a finalized segment changes only through an explicit correction with the exact next revision. Speaker names are supplied labels. Unfinished partials do not produce actions or appear in export.

Event IDs are unique within a session. Retrying the identical payload returns its original receipt without another journal entry or task. Reusing an ID with different content returns a conflict. Older revisions cannot overwrite newer text. Transcript state, task changes and monotonically increasing server sequence are committed atomically with the SQLite journal. The database uses WAL and a single-process serialization lock; this is not distributed exactly-once execution.

The WebSocket first frame carries the session token and after_seq cursor, avoiding tokens in query-string URLs. A sync reply contains the complete current state and up to 200 journal events after the cursor. event_page_cursor/has_more support explicit history paging through the HTTP state endpoint. The current snapshot's last_seq is authoritative for state recovery even when a history page is truncated. The browser replaces its snapshot on reconnect and ignores older sequence updates. Transport reconnect does not automatically approve tasks.

HTTP mutations use X-Session-Token. Tokens are random local bearer capabilities; only hashes are stored in SQLite. Wrong-session access is denied. Reviewer names are self-entered and are **not verified user identities**. This local capability gate is not an enterprise login, encrypted storage, tenant security certification or protection from the owner of the machine/database. No CORS policy enables cross-origin access; browser WebSocket Origin is checked when supplied. There is no remote deployment, account recovery, permission hierarchy or comprehensive denial-of-service protection. Do not enter confidential real meetings in this demo.

Per database: at most 32 sessions. Per session: 128 transcript segments, 256 task records, 10,000 journal entries and four WebSocket viewers. Text, IDs and review fields are bounded. Slow viewers are dropped and can reconnect from durable state. Limits bound a local demonstration, not a measured production concurrency capacity. Restart uses the existing private/meetingflow.sqlite3; do not delete it while the server runs. MEETINGFLOW_DB can select a separate local database for testing.

## ML and action review

Binary unigram/bigram logistic regression is fitted with NumPy gradient updates on original synthetic commitment/discussion templates. Vocabulary comes from training only. Exact duplicate text is checked across train/validation/test; template strings are separated, but task phrases and author overlap. The threshold is selected using validation F1 under a precision/recall constraint. The held-out template and authored challenge results are not general meeting accuracy or an independent benchmark.

The initial run has substantial false positives, including conditions and quoted promises. All challenge outputs are retained. No prompt or model is retuned after observing challenge failures. The model only proposes a candidate; every task requires explicit human confirmation. The entire finalized utterance is retained as a draft and evidence, not paraphrased by a language model. First-person owner suggestions and literal relative due phrases use small transparent rules, not semantic understanding or calendar-date inference.

Drafts bind to the source segment revision and text SHA-256, and record the intent-model record fingerprint. A correction marks older tasks stale, including previously approved ones. Approval rechecks source evidence. Export rechecks current approved evidence and omits stale/rejected/pending tasks. Review decisions and edited fields are journaled locally. Local files/journals are unsigned and mutable by their owner; they are not tamper-proof audit evidence or verified identity records.

## Measured evidence

Run pipeline.py to train the real classifier, execute state tests and exercise a real owned localhost HTTP/WebSocket server. check_stream.py can run the network checks separately after model preparation. Socket preflight and network time budgets fail with an explicit error rather than silently substitute a mock. Loopback tests bypass proxy/TLS certificate loading because the server is plain HTTP on 127.0.0.1 only. No external provider is called.

Reports: intent-evaluation.json contains model metrics and every challenge output; stream-evaluation.json records real network scenarios; evaluation.json binds measurements to source fingerprints and environment; RESULTS.md summarizes results and limitations. Twelve unit tests use a stub classifier to isolate state/control behavior; they are not model-quality evidence. Actual network checks cover session-token isolation, denied WebSocket auth, reconnect after a missed final, duplicate/conflicting events, concurrent duplicate commit, confirmation, correction invalidation, simulated interruption/recovery and approved-only export.

Timing is local acknowledgement/HTTP receipt, including local application overhead. It is **not acoustic finalization latency, ASR latency, audio quality or a production load benchmark**. Browser interaction/layout is not automatically measured. No email/calendar/provider side effects occur, and no live ASR integration is claimed. A future real provider adapter would need authorized credentials, a privacy decision and separate audio/provider evaluation.

## Architecture

```mermaid
flowchart LR
  A[Authored replay / manual source] --> B[Typed transcript events]
  B --> C[Session capability and revision checks]
  C --> D[SQLite journal + durable state]
  D --> E[WebSocket snapshot and reconnect]
  D --> F[Trained local intent classifier]
  F --> G[Evidence-bound draft]
  G --> H[Explicit human review]
  H --> I[Approved JSON export]
  J[Source correction] --> D
  J --> K[Invalidate stale approvals]
```

Code, authored fixtures and original synthetic training templates: MIT (LICENSE). No third-party meeting transcript is redistributed. FastAPI WebSocket reference: https://fastapi.tiangolo.com/advanced/websockets/ . Keep private/, .venv/, database files and capabilities out of Git. Aggregate reports use fictional content only. Publication instructions stay outside the repository.
