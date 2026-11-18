import json,tempfile,unittest
from pathlib import Path
from store import Store,Conflict,AccessDenied
from replay import event

class StubClassifier:
    threshold=.5
    def predict(self,text):return 1.0

class StateTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.path=Path(self.temp.name)/'state.sqlite3'
        self.store=Store(self.path,StubClassifier());self.auth=self.store.create();self.sid=self.auth['session_id'];self.token=self.auth['token']
    def tearDown(self):self.store.close();self.temp.cleanup()
    def append(self,e):return self.store.append(self.sid,self.token,e)
    def state(self):return self.store.snapshot(self.sid,self.token)['state']
    def final(self):self.append(event('final-1','final','s',1,"I'll send the report by Friday."))
    def test_partial_final_and_stale_partial(self):
        self.append(event('p1','partial','s',1,"I'll send"));self.append(event('f1','final','s',2,"I'll send the report."))
        result=self.append(event('p2','partial','s',3,'Wrong overwrite'))
        self.assertFalse(result['applied']);self.assertEqual(self.state()['segments']['s']['text'],"I'll send the report.")
    def test_duplicate_idempotency_and_payload_conflict(self):
        e=event('same','final','s',1,"I'll send the report.");self.append(e)
        self.assertTrue(self.append(e)['duplicate']);self.assertEqual(self.state()['last_seq'],1)
        self.assertEqual(len(self.state()['tasks']),1)
        with self.assertRaises(Conflict):self.append(dict(e,text='Changed'))
        self.assertEqual(self.state()['last_seq'],1)
    def test_reordering_and_same_revision_conflict(self):
        self.append(event('p2','partial','s',2,'Second'))
        self.assertFalse(self.append(event('p1','partial','s',1,'First'))['applied'])
        with self.assertRaises(Conflict):self.append(event('bad','final','s',2,'Changed'))
        self.assertEqual(self.state()['segments']['s']['text'],'Second')
    def test_same_revision_can_seal_identical_partial(self):
        self.append(event('p1','partial','s',1,'Promise'));self.append(event('f1','final','s',1,'Promise'))
        self.assertTrue(self.state()['segments']['s']['finalized'])
    def test_session_isolation_and_token_not_plaintext(self):
        other=self.store.create()
        with self.assertRaises(AccessDenied):self.store.snapshot(self.sid,other['token'])
        self.final();self.assertFalse(self.store.snapshot(other['session_id'],other['token'])['state']['segments'])
        stored=self.store.db.execute('SELECT token_hash FROM sessions WHERE id=?',(self.sid,)).fetchone()[0]
        self.assertNotEqual(stored,self.token)
    def test_correction_invalidates_approved_evidence(self):
        self.final();task=next(iter(self.state()['tasks'].values()))
        self.store.review(self.sid,self.token,task['task_id'],'Reviewer',True,'approved',task['text'],'Maya','by Friday')
        self.assertEqual(len(self.store.export(self.sid,self.token)['approved_tasks']),1)
        self.append(event('c1','correction','s',2,"I'll send the report by Monday."))
        self.assertEqual(self.state()['tasks'][task['task_id']]['status'],'stale')
        self.assertFalse(self.store.export(self.sid,self.token)['approved_tasks'])
        with self.assertRaises(Conflict):self.store.review(self.sid,self.token,task['task_id'],'Reviewer',True,'approved','Old','Maya','')
    def test_correction_requires_current_revision(self):
        with self.assertRaises(Conflict):self.append(event('c1','correction','s',1,'New'))
        self.final()
        with self.assertRaises(Conflict):self.append(event('c2','correction','s',3,'New'))
    def test_review_requires_confirmation_and_name(self):
        self.final();task=next(iter(self.state()['tasks'].values()))
        for name,confirm in [('Reviewer',False),(' ',True)]:
            with self.assertRaises(ValueError):self.store.review(self.sid,self.token,task['task_id'],name,confirm,'approved',task['text'],'','')
        self.assertFalse(self.store.export(self.sid,self.token)['approved_tasks'])
    def test_restart_and_cursor_recovery(self):
        self.append(event('p1','partial','s',1,'Partial'))
        self.append(event('f2','final','s',2,"I'll send the report."))
        self.store.close();self.store=Store(self.path,StubClassifier())
        restored=self.store.snapshot(self.sid,self.token,1)
        self.assertEqual(len(restored['events']),1);self.assertEqual(restored['events'][0]['seq'],2)
        self.assertTrue(restored['state']['segments']['s']['finalized'])
    def test_durable_journal_and_replay_bounds(self):
        self.final();self.store.close();self.store=Store(self.path,StubClassifier())
        restored=self.store.snapshot(self.sid,self.token,0)
        self.assertEqual(len(restored['events']),1);self.assertTrue(restored['state']['segments']['s']['finalized'])
        self.assertFalse(self.store.snapshot(self.sid,self.token,1)['events'])
        with self.assertRaises(ValueError):self.store.snapshot(self.sid,self.token,2)
    def test_provider_error_preserves_transcript(self):
        self.final();self.append(event('err','provider_error','provider',1,'Simulated outage','System'))
        self.assertIn('interrupted',self.state()['provider_status']);self.assertEqual(len(self.state()['segments']),1)
    def test_export_only_final_and_approved(self):
        self.append(event('p','partial','p',1,'Unfinished'));self.final()
        output=self.store.export(self.sid,self.token)
        self.assertEqual(len(output['transcript']),1);self.assertFalse(output['approved_tasks']);self.assertFalse(output['automatic_external_actions'])

if __name__=='__main__':unittest.main()
