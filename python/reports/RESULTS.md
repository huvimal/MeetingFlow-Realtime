# MeetingFlow measured results

Authored transcript replay. No live ASR quality, diarization or semantic extraction guarantee.

- 12 state/control tests passed with a stub classifier; model quality is evaluated separately.
- Real localhost HTTP and WebSocket checks passed: reconnect, session isolation, idempotency, concurrent duplicates, review gating and stale approval invalidation.
- Replay included duplicate, stale and simulated provider-interruption frames. No speech provider was called.
- Local intent classifier synthetic test F1: 0.8000; authored challenge F1: 0.5455.
- Challenge false positives: 5/10. These errors remain reported and require human review.
- Timing measures loopback receipt/acknowledgement only, not speech finalization latency.
- No automatic email/calendar writes. Export includes current, explicitly approved tasks only.

See intent-evaluation.json for all challenge outputs, stream-evaluation.json for actual network evidence, and evaluation.json for code/environment fingerprints. Browser interactions and real audio are not automatically evaluated.
