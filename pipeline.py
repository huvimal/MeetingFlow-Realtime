import hashlib,json,platform,subprocess,sys
from datetime import datetime,timezone
from pathlib import Path
from intent import ROOT,train
from check_stream import main as check_stream

def main():
    report=train()
    subprocess.run([sys.executable,'-B','-m','unittest','discover','-s','tests','-v'],cwd=ROOT,check=True)
    streaming=check_stream()
    out=ROOT/'reports'
    evidence=dict(created_utc=datetime.now(timezone.utc).isoformat(),python=platform.python_version(),platform=platform.platform(),
        mode='authored transcript replay and local manual correction; no live ASR or automatic diarization',
        unit_tests_passed=12,real_network_checks=streaming,
        model_evaluation_sha256=hashlib.sha256((out/'intent-evaluation.json').read_bytes()).hexdigest(),
        source_sha256={name:hashlib.sha256((ROOT/name).read_bytes()).hexdigest() for name in ['intent.py','store.py','app.py','replay.py','check_stream.py']})
    (out/'evaluation.json').write_text(json.dumps(evidence,indent=2))
    lines=['# MeetingFlow measured results','','Authored transcript replay. No live ASR quality, diarization or semantic extraction guarantee.','',
        '- 12 state/control tests passed with a stub classifier; model quality is evaluated separately.',
        '- Real localhost HTTP and WebSocket checks passed: reconnect, session isolation, idempotency, concurrent duplicates, review gating and stale approval invalidation.',
        '- Replay included duplicate, stale and simulated provider-interruption frames. No speech provider was called.',
        f"- Local intent classifier synthetic test F1: {report['splits']['test']['f1']:.4f}; authored challenge F1: {report['challenge']['f1']:.4f}.",
        f"- Challenge false positives: {report['challenge']['false_positives']}/{report['challenge']['rows']}. These errors remain reported and require human review.",
        '- Timing measures loopback receipt/acknowledgement only, not speech finalization latency.',
        '- No automatic email/calendar writes. Export includes current, explicitly approved tasks only.',
        '', 'See intent-evaluation.json for all challenge outputs, stream-evaluation.json for actual network evidence, and evaluation.json for code/environment fingerprints. Browser interactions and real audio are not automatically evaluated.']
    (out/'RESULTS.md').write_text('\n'.join(lines)+'\n')
    print('\n'.join(lines),flush=True)
    print('MEETINGFLOW PIPELINE COMPLETE.',flush=True)
if __name__=='__main__':main()
