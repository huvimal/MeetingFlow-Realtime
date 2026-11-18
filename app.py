import asyncio,hashlib,json,os
from contextlib import asynccontextmanager
from typing import Literal
from fastapi import FastAPI,Header,HTTPException,WebSocket,WebSocketDisconnect
from fastapi.responses import HTMLResponse
from pydantic import BaseModel,ConfigDict,Field,ValidationError
from intent import PRIVATE,ROOT,load
from store import Store,Conflict,AccessDenied
from replay import fixture

class Event(BaseModel):
    model_config=ConfigDict(extra='forbid')
    event_id:str=Field(pattern='^[A-Za-z0-9_-]{1,80}$')
    type:Literal['partial','final','correction','provider_error']
    segment_id:str=Field(pattern='^[A-Za-z0-9_-]{1,80}$')
    revision:int=Field(strict=True,ge=1,le=100000)
    speaker:str=Field(min_length=1,max_length=80)
    text:str=Field(min_length=1,max_length=2000)
class Draft(BaseModel):
    model_config=ConfigDict(extra='forbid')
    segment_id:str=Field(min_length=1,max_length=80)
class Review(BaseModel):
    model_config=ConfigDict(extra='forbid')
    reviewer:str=Field(min_length=1,max_length=80)
    confirmed:bool=Field(strict=True)
    status:Literal['approved','rejected']
    text:str=Field(min_length=1,max_length=2000)
    owner:str=Field(max_length=80)
    due_text:str=Field(max_length=120)

def create_app(db_path=None,model=None):
    @asynccontextmanager
    async def lifespan(app):
        intent=model
        if intent is None:
            report=json.loads((ROOT/'reports/intent-evaluation.json').read_text())
            if hashlib.sha256((PRIVATE/'intent-model.json').read_bytes()).hexdigest()!=report['model_sha256']:raise RuntimeError('Intent model does not match its evaluation report')
            intent=load()
        app.state.store=Store(db_path or os.environ.get('MEETINGFLOW_DB') or PRIVATE/'meetingflow.sqlite3',intent)
        app.state.locks={};app.state.peers={}
        yield
        for peers in list(app.state.peers.values()):
            for peer in list(peers):
                try:await peer.close(code=1001)
                except Exception:pass
        app.state.store.close()
    app=FastAPI(title='MeetingFlow Realtime',version='1.0.0',lifespan=lifespan)
    def guard(call):
        try:return call()
        except AccessDenied as error:raise HTTPException(403,str(error))
        except Conflict as error:raise HTTPException(409,str(error))
        except ValueError as error:raise HTTPException(422,str(error))
    def authorize(sid,token):return guard(lambda:app.state.store.snapshot(sid,token))
    def lock(sid):return app.state.locks.setdefault(sid,asyncio.Lock())
    async def broadcast(sid,token):
        state=app.state.store.snapshot(sid,token)['state']
        for peer in list(app.state.peers.get(sid,set())):
            try:await asyncio.wait_for(peer.send_json({'type':'state','state':state}),timeout=1)
            except Exception:
                app.state.peers[sid].discard(peer)
                try:await peer.close(code=1013)
                except Exception:pass
    @app.get('/',response_class=HTMLResponse)
    def index():
        from ui import PAGE
        return PAGE
    @app.get('/report')
    def report():return json.loads((ROOT/'reports/intent-evaluation.json').read_text())
    @app.get('/replay')
    def replay():return {'events':fixture(),'mode':'authored transcript replay; no live ASR'}
    @app.post('/sessions')
    async def create():return guard(app.state.store.create)
    @app.get('/sessions/{sid}')
    async def state(sid:str,after_seq:int=0,x_session_token:str=Header('')):
        return guard(lambda:app.state.store.snapshot(sid,x_session_token,after_seq))
    @app.post('/sessions/{sid}/events')
    async def append(sid:str,event:Event,x_session_token:str=Header('')):
        authorize(sid,x_session_token)
        async with lock(sid):
            result=guard(lambda:app.state.store.append(sid,x_session_token,event.model_dump()))
            await broadcast(sid,x_session_token)
            return result
    @app.post('/sessions/{sid}/draft')
    async def draft(sid:str,body:Draft,x_session_token:str=Header('')):
        authorize(sid,x_session_token)
        async with lock(sid):
            result=guard(lambda:app.state.store.draft(sid,x_session_token,body.segment_id))
            await broadcast(sid,x_session_token)
            return result
    @app.post('/sessions/{sid}/tasks/{task_id}/review')
    async def review(sid:str,task_id:str,body:Review,x_session_token:str=Header('')):
        authorize(sid,x_session_token)
        async with lock(sid):
            result=guard(lambda:app.state.store.review(sid,x_session_token,task_id,**body.model_dump()))
            await broadcast(sid,x_session_token)
            return result
    @app.get('/sessions/{sid}/export')
    async def export(sid:str,x_session_token:str=Header('')):
        return guard(lambda:app.state.store.export(sid,x_session_token))
    @app.websocket('/ws/{sid}')
    async def websocket(ws:WebSocket,sid:str):
        # Same-origin browser clients; non-browser replay clients may omit Origin.
        origin=ws.headers.get('origin');host=ws.headers.get('host')
        if origin and origin not in ('http://'+host,'https://'+host):
            await ws.close(code=1008);return
        await ws.accept();joined=False
        try:
            text=await asyncio.wait_for(ws.receive_text(),timeout=5)
            if len(text)>4096:raise ValueError('Authentication frame too large')
            auth=json.loads(text)
            if not isinstance(auth,dict):raise ValueError('Authentication object required')
            token=auth.get('token','');cursor=auth.get('after_seq',0)
            app.state.store.snapshot(sid,token,cursor)
            async with lock(sid):
                peers=app.state.peers.setdefault(sid,set())
                if len(peers)>=4:raise ValueError('Four local viewers maximum per session')
                peers.add(ws);joined=True
                await ws.send_json(dict(type='sync',**app.state.store.snapshot(sid,token,cursor)))
            while True:
                text=await ws.receive_text()
                if len(text)>12000:raise ValueError('WebSocket frame too large')
                message=json.loads(text)
                if not isinstance(message,dict):raise ValueError('Event object required')
                try:
                    async with lock(sid):
                        if message.get('type')=='sync':
                            await ws.send_json(dict(type='sync',**app.state.store.snapshot(sid,token,message.get('after_seq',0))))
                        else:
                            event=Event.model_validate(message)
                            result=app.state.store.append(sid,token,event.model_dump())
                            await ws.send_json({'type':'event_result','result':result})
                            await broadcast(sid,token)
                except (ValueError,ValidationError) as error:
                    await ws.send_json({'type':'error','error':str(error)[:500]})
        except WebSocketDisconnect:pass
        except (ValueError,asyncio.TimeoutError):
            try:await ws.close(code=1008)
            except Exception:pass
        finally:
            if joined:app.state.peers.get(sid,set()).discard(ws)
    return app

app=create_app()
