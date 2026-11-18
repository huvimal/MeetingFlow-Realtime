"""Durable bounded session state and journal; no messaging/calendar side effects."""
import hashlib,hmac,json,re,secrets,sqlite3,threading,time,uuid
from contextlib import contextmanager
from pathlib import Path

def canonical(v):return json.dumps(v,sort_keys=True,separators=(',',':'),allow_nan=False)
def digest(v):return hashlib.sha256(v.encode()).hexdigest()

class Conflict(ValueError):pass
class AccessDenied(ValueError):pass

def normalize(event):
    required={'event_id','type','segment_id','revision','speaker','text'}
    if set(event)!=required:raise ValueError('Unexpected event fields')
    if event['type'] not in ('partial','final','correction','provider_error'):raise ValueError('Unsupported event type')
    for key in ('event_id','segment_id'):
        if not isinstance(event[key],str) or not re.fullmatch('[A-Za-z0-9_-]{1,80}',event[key]):raise ValueError('Invalid event/segment ID')
    if type(event['revision']) is not int or not 1<=event['revision']<=100000:raise ValueError('Invalid revision')
    for key,bound in [('speaker',80),('text',2000)]:
        if not isinstance(event[key],str) or not event[key].strip() or len(event[key])>bound:raise ValueError('Invalid '+key)
    return dict(event,speaker=event['speaker'].strip(),text=event['text'].strip())

class Store:
    def __init__(self,path,model):
        self.path=Path(path);self.path.parent.mkdir(parents=True,exist_ok=True)
        self.model=model;self.lock=threading.RLock()
        self.model_fingerprint=digest(canonical(model.record)) if hasattr(model,'record') else 'stub classifier used only in state-control tests'
        self.db=sqlite3.connect(self.path,check_same_thread=False,isolation_level=None,timeout=5)
        self.db.execute('PRAGMA journal_mode=WAL');self.db.execute('PRAGMA foreign_keys=ON')
        self.db.executescript('''CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL,state TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS journal(session_id TEXT NOT NULL,seq INTEGER NOT NULL,event_id TEXT NOT NULL,
          payload_hash TEXT NOT NULL,payload TEXT NOT NULL,result TEXT NOT NULL,received_at REAL NOT NULL,
          PRIMARY KEY(session_id,seq),UNIQUE(session_id,event_id),FOREIGN KEY(session_id) REFERENCES sessions(id));''')
    def close(self):self.db.close()
    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute('BEGIN IMMEDIATE')
            try:yield
            except BaseException:
                self.db.execute('ROLLBACK');raise
            else:self.db.execute('COMMIT')
    def _state(self,sid,token):
        row=self.db.execute('SELECT token_hash,state FROM sessions WHERE id=?',(sid,)).fetchone()
        if not row or not isinstance(token,str) or not hmac.compare_digest(row[0],digest(token)):raise AccessDenied('Invalid session capability')
        return json.loads(row[1])
    def create(self):
        with self.transaction():
            if self.db.execute('SELECT count(*) FROM sessions').fetchone()[0]>=32:raise ValueError('Local demo session limit reached (32)')
            sid=uuid.uuid4().hex;token=secrets.token_urlsafe(32)
            state=dict(session_id=sid,last_seq=0,segments={},tasks={},provider_status='replay ready')
            self.db.execute('INSERT INTO sessions VALUES (?,?,?)',(sid,digest(token),canonical(state)))
        return {'session_id':sid,'token':token}
    def snapshot(self,sid,token,after_seq=0):
        if type(after_seq) is not int or after_seq<0:raise ValueError('Invalid replay cursor')
        with self.lock:
            state=self._state(sid,token)
            if after_seq>state['last_seq']:raise ValueError('Replay cursor is ahead of server')
            rows=self.db.execute('SELECT seq,event_id,payload,result FROM journal WHERE session_id=? AND seq>? ORDER BY seq LIMIT 201',(sid,after_seq)).fetchall()
            return dict(state=state,events=[dict(seq=r[0],event_id=r[1],payload=json.loads(r[2]),result=json.loads(r[3])) for r in rows[:200]],
                        has_more=len(rows)>200,event_page_cursor=rows[min(len(rows),200)-1][0] if rows else after_seq)
    def _commit(self,sid,state,event,result,received):
        if state['last_seq']>=10000:raise ValueError('Session journal limit reached')
        state['last_seq']+=1;result=dict(result,seq=state['last_seq'])
        text=canonical(event)
        self.db.execute('INSERT INTO journal VALUES (?,?,?,?,?,?,?)',(sid,state['last_seq'],event['event_id'],digest(text),text,canonical(result),received))
        self.db.execute('UPDATE sessions SET state=? WHERE id=?',(canonical(state),sid))
        return result
    def _draft(self,state,segment_id,manual=False):
        segment=state['segments'].get(segment_id)
        if not segment or not segment['finalized']:raise Conflict('Only finalized segments can produce drafts')
        taskid=digest(state['session_id']+':'+segment_id+':'+str(segment['revision']))[:24]
        if taskid in state['tasks']:return taskid
        score=self.model.predict(segment['text'])
        if not manual and score<self.model.threshold:return None
        if len(state['tasks'])>=256:raise ValueError('Task limit reached')
        text=segment['text']
        owner=segment['speaker'] if re.search(r"\b(i will|i'll|i commit|my next step)\b",text,re.I) else ''
        due=re.search(r'\b(?:by|on) (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b|\b(tomorrow|this week)\b',text,re.I)
        state['tasks'][taskid]=dict(task_id=taskid,segment_id=segment_id,evidence_revision=segment['revision'],
            evidence_text=text,evidence_sha256=digest(text),text=text,owner=owner,due_text=due.group(0) if due else '',
            intent_score=score,model_record_sha256=self.model_fingerprint,
            origin='manual' if manual else 'local classifier',status='pending',review=None)
        return taskid
    def append(self,sid,token,event):
        event=normalize(event);received=time.time()
        with self.transaction():
            state=self._state(sid,token)
            prior=self.db.execute('SELECT payload_hash,result FROM journal WHERE session_id=? AND event_id=?',(sid,event['event_id'])).fetchone()
            if prior:
                if prior[0]!=digest(canonical(event)):raise Conflict('Event ID reused with different content')
                return dict(json.loads(prior[1]),duplicate=True)
            result={'applied':False,'reason':'ignored','type':event['type'],'duplicate':False}
            if event['type']=='provider_error':
                state['provider_status']='interrupted: '+event['text'];result.update(applied=True,reason='provider interruption recorded')
            else:
                segment_id=event['segment_id'];old=state['segments'].get(segment_id)
                correction=event['type']=='correction'
                if correction and (not old or not old['finalized'] or event['revision']!=old['revision']+1):
                    raise Conflict('Correction requires a finalized segment and the next exact revision')
                if old and old['finalized'] and not correction:
                    result['reason']='finalized segment requires explicit correction'
                elif old and event['revision']<old['revision']:
                    result['reason']='stale revision'
                elif old and event['revision']==old['revision'] and (event['text']!=old['text'] or event['speaker']!=old['speaker']):
                    raise Conflict('Content changed without increasing revision')
                elif old and event['type']=='partial' and event['revision']==old['revision']:
                    result['reason']='redundant partial'
                else:
                    if old is None and len(state['segments'])>=128:raise ValueError('Segment limit reached')
                    finalized=event['type']!='partial'
                    state['segments'][segment_id]=dict(segment_id=segment_id,revision=event['revision'],text=event['text'],
                        speaker=event['speaker'],finalized=finalized,first_seen_at=old['first_seen_at'] if old else received,
                        final_received_at=received if finalized else None)
                    if correction:
                        for task in state['tasks'].values():
                            if task['segment_id']==segment_id:task['status']='stale'
                    taskid=self._draft(state,segment_id) if finalized else None
                    result.update(applied=True,reason='corrected' if correction else 'finalized' if finalized else 'partial updated',task_id=taskid)
                    if finalized:
                        result['partial_to_final_ms']=(received-state['segments'][segment_id]['first_seen_at'])*1000
                        state['provider_status']='replay ready'
            return self._commit(sid,state,event,result,received)
    def draft(self,sid,token,segment_id):
        with self.transaction():
            state=self._state(sid,token);taskid=self._draft(state,segment_id,manual=True)
            event=dict(event_id=uuid.uuid4().hex,type='manual_draft',segment_id=segment_id)
            self._commit(sid,state,event,dict(applied=True,task_id=taskid),time.time())
            return state['tasks'][taskid]
    def review(self,sid,token,task_id,reviewer,confirmed,status,text,owner,due_text):
        if not isinstance(reviewer,str) or not 1<=len(reviewer.strip())<=80:raise ValueError('Reviewer name required')
        if confirmed is not True:raise ValueError('Explicit confirmation required')
        if status not in ('approved','rejected'):raise ValueError('Invalid review decision')
        for value,bound in [(text,2000),(owner,80),(due_text,120)]:
            if not isinstance(value,str) or len(value)>bound:raise ValueError('Invalid task field')
        if not text.strip():raise ValueError('Task text required')
        with self.transaction():
            state=self._state(sid,token);task=state['tasks'].get(task_id)
            if not task:raise ValueError('Unknown task')
            segment=state['segments'][task['segment_id']]
            if task['status']=='stale' or task['evidence_revision']!=segment['revision'] or digest(segment['text'])!=task['evidence_sha256']:raise Conflict('Evidence changed; review the new draft')
            task.update(status=status,text=text.strip(),owner=owner.strip(),due_text=due_text.strip(),
                review=dict(reviewer=reviewer.strip(),reviewed_at=time.time(),confirmed=True))
            event=dict(event_id=uuid.uuid4().hex,type='review',task_id=task_id,status=status,reviewer=reviewer.strip(),
                       text=task['text'],owner=task['owner'],due_text=task['due_text'],evidence_revision=task['evidence_revision'])
            self._commit(sid,state,event,dict(applied=True),time.time())
            return task
    def export(self,sid,token):
        with self.lock:
            state=self._state(sid,token);approved=[]
            for task in state['tasks'].values():
                segment=state['segments'][task['segment_id']]
                if task['status']=='approved' and task['review'] and task['evidence_revision']==segment['revision'] and task['evidence_sha256']==digest(segment['text']):approved.append(task)
            return dict(session_id=sid,export_seq=state['last_seq'],transcript=[s for s in state['segments'].values() if s['finalized']],
                        approved_tasks=approved,automatic_external_actions=False,mode='synthetic transcript replay / local manual input')
