"""Original fictional transcript events. No ASR or provider call is performed."""
def event(eid,kind,segment,revision,text,speaker='Maya'):
    return dict(event_id=eid,type=kind,segment_id=segment,revision=revision,text=text,speaker=speaker)

def fixture():
    final=event('demo-05','final','s2',3,"I'll send the deployment checklist by Friday.")
    return [event('demo-01','partial','s1',1,"Let's review"),
            event('demo-02','final','s1',2,"Let's review our launch plan."),
            event('demo-03','partial','s2',1,"I'll send"),
            event('demo-04','partial','s2',2,"I'll send the deployment checklist by Friday."),
            final,dict(final),
            event('demo-07','partial','s2',1,"I'll send"),
            event('demo-08','provider_error','provider',1,'Simulated replay interruption; no real speech provider is connected.','System'),
            event('demo-09','partial','s3',1,'We could revisit this next month.','Leo'),
            event('demo-10','final','s3',2,'We could revisit this next month.','Leo'),
            event('demo-11','final','s4',1,'I will update the onboarding guide by Tuesday.','Leo'),
            event('demo-12','final','s5',1,'Could someone check the budget?','Maya')]
