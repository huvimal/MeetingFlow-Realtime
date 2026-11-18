"""Real localhost HTTP/WebSocket exercise with an owned disposable server/database."""
import asyncio,hashlib,json,os,socket,subprocess,sys,tempfile,time
from pathlib import Path
import httpx
import websockets
from intent import ROOT
from replay import event,fixture

async def exercise(port):
    print('Entering loopback HTTP/WebSocket exercise...',flush=True)
    base=f'http://127.0.0.1:{port}';socket_base=f'ws://127.0.0.1:{port}'
    # Plain HTTP loopback only: do not load the Windows TLS certificate store.
    async with httpx.AsyncClient(base_url=base,timeout=2,trust_env=False,verify=False) as client:
        print('Checking owned localhost server...',flush=True)
        for _ in range(20):
            try:
                r=await client.get('/report')
                if r.status_code==200:break
            except httpx.HTTPError:pass
            await asyncio.sleep(.1)
        else:raise RuntimeError('Owned test server did not become ready')
        print('HTTP ready; checking capabilities and WebSockets...',flush=True)
        auth=(await client.post('/sessions')).json();sid=auth['session_id'];headers={'X-Session-Token':auth['token']}
        route='/sessions/'+sid
        other=(await client.post('/sessions')).json()
        assert (await client.get(route,headers={'X-Session-Token':other['token']})).status_code==403
        assert (await client.get(route)).status_code==403
        try:
            async with websockets.connect(socket_base+'/ws/'+sid,open_timeout=5,close_timeout=2,proxy=None) as denied:
                await denied.send(json.dumps({'token':other['token'],'after_seq':0}));await denied.recv()
                raise AssertionError('Wrong session token opened WebSocket')
        except websockets.exceptions.ConnectionClosed:pass
        async with websockets.connect(socket_base+'/ws/'+sid,open_timeout=5,close_timeout=2,proxy=None) as ws:
            await ws.send(json.dumps({'token':auth['token'],'after_seq':0}))
            initial=json.loads(await ws.recv());assert initial['type']=='sync' and initial['state']['last_seq']==0
            partial=event('network-p1','partial','s1',1,"I'll send")
            start=time.perf_counter();await ws.send(json.dumps(partial))
            ack=json.loads(await ws.recv());state=json.loads(await ws.recv())
            rtt=(time.perf_counter()-start)*1000
            assert ack['type']=='event_result' and ack['result']['seq']==1
            assert not state['state']['segments']['s1']['finalized']
        final=event('network-f1','final','s1',2,"I'll send the deployment checklist by Friday.")
        result=await client.post(route+'/events',headers=headers,json=final)
        assert result.status_code==200,result.text
        assert (await client.post(route+'/events',headers=headers,json=final)).json()['duplicate']
        assert (await client.post(route+'/events',headers=headers,json=dict(final,text='Changed'))).status_code==409
        async with websockets.connect(socket_base+'/ws/'+sid,open_timeout=5,close_timeout=2,proxy=None) as ws:
            await ws.send(json.dumps({'token':auth['token'],'after_seq':1}))
            restored=json.loads(await ws.recv())
            assert restored['state']['last_seq']==2 and len(restored['events'])==1
            assert restored['state']['segments']['s1']['finalized']
            assert len(restored['state']['tasks'])==1
        task=next(iter(restored['state']['tasks'].values()))
        review=dict(reviewer='Replay reviewer',confirmed=False,status='approved',text=task['text'],owner='Maya',due_text='by Friday')
        review_path=route+'/tasks/'+task['task_id']+'/review'
        assert (await client.post(review_path,headers=headers,json=review)).status_code==422
        review['confirmed']=True
        assert (await client.post(review_path,headers=headers,json=review)).status_code==200
        exported=(await client.get(route+'/export',headers=headers)).json()
        assert len(exported['approved_tasks'])==1 and not exported['automatic_external_actions']
        corrected=event('network-c1','correction','s1',3,"I'll send the deployment checklist by Monday.")
        assert (await client.post(route+'/events',headers=headers,json=corrected)).status_code==200
        assert not (await client.get(route+'/export',headers=headers)).json()['approved_tasks']
        assert (await client.post(review_path,headers=headers,json=review)).status_code==409
        failure=event('network-error','provider_error','provider',1,'Simulated interruption','System')
        assert (await client.post(route+'/events',headers=headers,json=failure)).status_code==200
        assert 'interrupted' in (await client.get(route,headers=headers)).json()['state']['provider_status']
        recovery=event('network-recover','final','s2',1,'I will update the onboarding guide by Tuesday.','Leo')
        results=await asyncio.gather(*(client.post(route+'/events',headers=headers,json=recovery) for _ in range(2)))
        assert all(r.status_code==200 for r in results)
        assert sorted(r.json()['duplicate'] for r in results)==[False,True]
        final_state=(await client.get(route,headers=headers)).json()['state']
        assert final_state['last_seq']==6 and final_state['provider_status']=='replay ready'
        assert not (await client.get('/sessions/'+other['session_id'],headers={'X-Session-Token':other['token']})).json()['state']['segments']
        scenario=(await client.post('/sessions')).json();scenario_headers={'X-Session-Token':scenario['token']}
        timings=[];duplicates=0;ignored=0
        for item in fixture():
            start=time.perf_counter()
            response=await client.post('/sessions/'+scenario['session_id']+'/events',headers=scenario_headers,json=item)
            timings.append((time.perf_counter()-start)*1000)
            assert response.status_code==200,response.text
            result=response.json();duplicates+=int(result['duplicate']);ignored+=int(not result['applied'])
        snapshot=(await client.get('/sessions/'+scenario['session_id'],headers=scenario_headers)).json()['state']
        assert len(snapshot['segments'])==5 and all(s['finalized'] for s in snapshot['segments'].values())
        assert duplicates==1 and ignored>=1
        import numpy as np
        return dict(real_localhost_websocket=True,real_localhost_http=True,asr_provider_calls=0,
            checks={'session_token_isolation':True,'websocket_wrong_token_denied':True,'reconnect_missing_final_recovered':True,
                    'duplicate_idempotency':True,'conflicting_event_rejected':True,'concurrent_duplicate_single_commit':True,
                    'explicit_review_required':True,'source_correction_invalidates_approval':True,
                    'provider_interruption_recovery':True,'approved_only_export':True},
            authored_replay={'input_frames':len(fixture()),'unique_journal_events':snapshot['last_seq'],
                            'final_segments':len(snapshot['segments']),'duplicate_frames':duplicates,'ignored_frames':ignored},
            websocket_partial_ack_ms=rtt,
            replay_http_receipt_ms={'p50':float(np.percentile(timings,50)),'p95':float(np.percentile(timings,95)),'samples':len(timings)},
            latency_scope='Loopback acknowledgement/receipt, not acoustic finalization or live ASR latency',
            browser_interaction_tested=False)

def main():
    try:
        subprocess.run([sys.executable,'-B','-c','import socket; a,b=socket.socketpair(); a.close(); b.close()'],
            timeout=6,check=True,capture_output=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    except subprocess.TimeoutExpired as error:
        raise RuntimeError('Local sockets are blocked in this session. Run the checks in your normal Windows PowerShell; no network success is recorded.') from error
    print('Allocating a local test port...',flush=True)
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    print('Preparing disposable database...',flush=True)
    with tempfile.TemporaryDirectory(prefix='meetingflow-network-') as td:
        environment=os.environ.copy();environment['MEETINGFLOW_DB']=str(Path(td)/'network.sqlite3')
        log=Path(td)/'server.log'
        with log.open('w',encoding='utf-8') as output:
            print('Launching owned test server...',flush=True)
            process=subprocess.Popen([sys.executable,'-B','-m','uvicorn','app:app','--host','127.0.0.1','--port',str(port),
                '--ws','websockets','--log-level','warning'],cwd=ROOT,env=environment,stdout=output,stderr=subprocess.STDOUT,
                creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            print('Owned server launched; checking stream...',flush=True)
            if os.environ.get('MEETINGFLOW_DIAGNOSTIC'):
                import faulthandler
                faulthandler.dump_traceback_later(8)
            try:report=asyncio.run(asyncio.wait_for(exercise(port),timeout=45))
            except BaseException:
                print(log.read_text(encoding='utf-8',errors='replace'));raise
            finally:
                process.terminate()
                try:process.wait(timeout=10)
                except subprocess.TimeoutExpired:process.kill();process.wait(timeout=5)
    out=ROOT/'reports';out.mkdir(exist_ok=True)
    (out/'stream-evaluation.json').write_text(json.dumps(report,indent=2))
    print('REAL WEBSOCKET CHECK PASSED:',json.dumps(report['checks']),flush=True)
    return report
if __name__=='__main__':main()
