"""Small actually trained commitment classifier; not semantic action extraction."""
import hashlib,json,re
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parent
PRIVATE=ROOT/'private'

def features(text):
    words=re.findall(r"[a-z]+(?:'[a-z]+)?",text.lower())
    return set(words+[' '.join(pair) for pair in zip(words,words[1:])])

def matrix(texts,vocabulary):
    index={v:i for i,v in enumerate(vocabulary)}
    x=np.zeros((len(texts),len(vocabulary)+1));x[:,0]=1
    for row,text in enumerate(texts):
        for token in features(text):
            if token in index:x[row,index[token]+1]=1
    return x

def score_metrics(y,score,threshold):
    guess=score>=threshold;tp=int(np.sum(guess&(y==1)));fp=int(np.sum(guess&(y==0)));fn=int(np.sum(~guess&(y==1)))
    return dict(rows=len(y),accuracy=float(np.mean(guess==y)),precision=tp/max(tp+fp,1),recall=tp/max(tp+fn,1),
                f1=2*tp/max(2*tp+fp+fn,1),false_positives=fp,false_negatives=fn)

class IntentModel:
    def __init__(self,record):self.record=record
    def predict(self,text):
        x=matrix([text],self.record['vocabulary'])
        return float(1/(1+np.exp(-np.clip(x@np.array(self.record['weights']),-30,30)))[0])
    @property
    def threshold(self):return self.record['threshold']

def fixtures():
    tasks=['send the deployment checklist','update the onboarding guide','prepare the budget summary','review the access policy',
           'share the launch notes','check the incident timeline','write the test plan','schedule the design review']
    groups={
      'train':[(1,"I will {task} by Friday."),(1,"I'll {task} tomorrow."),(1,"I commit to {task} this week."),(1,"My next step is to {task}."),
               (0,"We discussed whether to {task}."),(0,"Could someone {task}?"),(0,"I might {task} if time allows."),(0,"There is no plan to {task}."),
               (0,"I will not {task}."),(0,"If approved, I could {task}.")],
      'validation':[(1,"I will {task} after this meeting."),(1,"I'll {task} by Tuesday."),
                    (0,"Could we {task} later?"),(0,"I might {task}, but nothing is agreed.")],
      'test':[(1,"I'll {task} before the next meeting."),(1,"I will {task} on Monday."),
              (0,"We discussed how to {task}."),(0,"I might {task} next month.")]
    }
    # Template families are separate, but phrases/entities overlap: weak synthetic assessment.
    return {name:[{'text':template.format(task=task),'label':label,'template':f'{name}-{i}'}
                  for i,(label,template) in enumerate(templates) for task in tasks] for name,templates in groups.items()}

def train():
    data=fixtures();train=data['train'];validation=data['validation']
    sets=[{r['text'] for r in rows} for rows in data.values()]
    if any(sets[i]&sets[j] for i in range(3) for j in range(i)):raise RuntimeError('Duplicate texts across splits')
    vocabulary=sorted(set().union(*(features(r['text']) for r in train)))
    x=matrix([r['text'] for r in train],vocabulary);y=np.array([r['label'] for r in train])
    w=np.zeros(x.shape[1])
    for _ in range(1000):
        p=1/(1+np.exp(-np.clip(x@w,-30,30)));reg=.01*w;reg[0]=0
        w-=.5*(x.T@(p-y)/len(y)+reg)
    record={'vocabulary':vocabulary,'weights':w.tolist(),'threshold':.5,'epochs':1000,'l2':.01,'learning_rate':.5}
    model=IntentModel(record);vy=np.array([r['label'] for r in validation]);vp=np.array([model.predict(r['text']) for r in validation])
    choices=[]
    for threshold in np.linspace(.1,.95,86):
        m=score_metrics(vy,vp,threshold)
        if m['precision']>=.9 and m['recall']>=.25:choices.append((m['f1'],-float(threshold),float(threshold)))
    record['threshold']=max(choices)[2] if choices else 1.01
    PRIVATE.mkdir(exist_ok=True)
    (PRIVATE/'intent-model.json').write_text(json.dumps(record,indent=2))
    report={'scope':'Authored synthetic template groups with shared vocabulary; not independent or general meeting-quality evidence',
            'algorithm':'Binary unigram/bigram logistic regression, actual batch gradient training',
            'threshold_rule':'Validation F1 maximum with precision >=.9 and recall >=.25; lowest threshold on ties; reject all if none',
            'threshold':record['threshold'],'split_counts':{k:len(v) for k,v in data.items()},'splits':{}}
    report['model_sha256']=hashlib.sha256((PRIVATE/'intent-model.json').read_bytes()).hexdigest()
    for split,rows in data.items():
        scores=np.array([model.predict(r['text']) for r in rows]);labels=np.array([r['label'] for r in rows])
        report['splits'][split]=score_metrics(labels,scores,record['threshold'])
    challenge=[(1,"I'll send the deployment checklist by Friday."),(1,"I will update the onboarding guide by Tuesday."),
               (0,"Let's review our launch plan."),(0,"We could revisit this next month."),(0,"Could someone check the budget?"),
               (0,"I will not send the report."),(0,"I will send it only if legal approves."),
               (0,"Yesterday I said I'll send the draft, but that is cancelled."),(1,"The incident notes are mine; I'll share them tomorrow."),
               (0,"The sentence 'I will send the report' is just an example.")]
    predictions=np.array([model.predict(t) for _,t in challenge]);labels=np.array([y for y,_ in challenge])
    report['challenge']=score_metrics(labels,predictions,record['threshold'])
    report['challenge_cases']=[dict(text=t,expected=bool(y),score=float(p),predicted=bool(p>=record['threshold'])) for (y,t),p in zip(challenge,predictions)]
    out=ROOT/'reports';out.mkdir(exist_ok=True)
    (out/'intent-evaluation.json').write_text(json.dumps(report,indent=2))
    print('Local intent model trained. Synthetic test:',report['splits']['test'],'Challenge:',report['challenge'],flush=True)
    return report

def load():return IntentModel(json.loads((PRIVATE/'intent-model.json').read_text()))
if __name__=='__main__':train()
