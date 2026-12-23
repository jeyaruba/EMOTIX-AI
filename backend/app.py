import os,io,csv,json,sqlite3,tempfile,base64
from functools import lru_cache
from flask import Flask,request,jsonify,send_from_directory,Response
ROOT=os.path.dirname(os.path.abspath(__file__));FRONT=os.path.join(ROOT,'..','frontend');DB=os.path.join(ROOT,'history.db')
EMO=['happy','sad','angry','fear','surprise','disgust','neutral']
MAP={'joy':'happy','hap':'happy','sadness':'sad','anger':'angry','ang':'angry','neu':'neutral'}
app=Flask(__name__,static_folder=None);app.config['MAX_CONTENT_LENGTH']=10*1024*1024
def db(q,a=()):
    c=sqlite3.connect(DB)
    try:
        with c:
            c.execute('create table if not exists h(id integer primary key,time text default current_timestamp,mode text,emotion text,confidence real)')
            return c.execute(q,a).fetchall()
    finally:c.close()
@lru_cache
def text_model():
    from transformers import pipeline
    return pipeline('text-classification',model='j-hartmann/emotion-english-distilroberta-base',top_k=None)
@lru_cache
def voice_model():
    from transformers import pipeline
    return pipeline('audio-classification',model='superb/wav2vec2-base-superb-er')
def norm(items):return {MAP.get(i['label'],i['label']):float(i['score']) for i in items}
def reply(mode,p,**extra):
    top=max(p,key=p.get)
    if request.values.get('consent')=='true':db('insert into h(mode,emotion,confidence) values(?,?,?)',(mode,top,p[top]))
    return jsonify(emotion=top,confidence=p[top],probabilities=p,**extra)
def bad(m,c=400):return jsonify(error=m),c
@app.post('/api/text')
def text():
    t=request.form.get('text','').strip()
    if not 3<=len(t)<=1000:return bad('Enter 3 to 1000 characters.')
    m=text_model();p=norm(m([t])[0]);top=max(p,key=p.get);w=t.split()[:40];hot=[]
    if len(w)>1:
        for i,r in enumerate(m([' '.join(w[:i]+w[i+1:]) for i in range(len(w))])):
            if p[top]-norm(r)[top]>.05:hot.append(i)
    pos=p.get('happy',0);neg=sum(p.get(k,0) for k in ['sad','angry','fear','disgust'])
    s='positive' if pos>max(neg,.5) else 'negative' if neg>.5 else 'mixed or neutral'
    return reply('text',p,words=t.split(),highlight=hot,sentiment=s,explanation=f'The model scored "{top}" highest. Highlighted words lower that score when removed.')
@app.post('/api/voice')
def voice():
    f=request.files.get('file')
    if not f:return bad('Add a recording or audio file.')
    import librosa
    with tempfile.TemporaryDirectory() as d:
        path=os.path.join(d,'a.wav');f.save(path)
        try:y,_=librosa.load(path,sr=16000,duration=30)
        except Exception:return bad('Could not read that audio.')
    if len(y)<8000 or abs(y).max()<.01:return bad('Audio is too short or silent.')
    return reply('voice',norm(voice_model()({'raw':y,'sampling_rate':16000},top_k=4)),explanation='This voice model only knows happy, sad, angry and neutral.')
@app.post('/api/face')
def face():
    f=request.files.get('file')
    if not f:return bad('Add an image.')
    import cv2,numpy as np
    img=cv2.imdecode(np.frombuffer(f.read(),np.uint8),1)
    if img is None:return bad('That is not a readable image.')
    from deepface import DeepFace
    try:r=DeepFace.analyze(img,actions=['emotion'],enforce_detection=True,silent=True)[0]
    except ValueError:return bad('No face found. Face the camera in good light.',422)
    return reply('face',{k:float(v)/100 for k,v in r['emotion'].items()},box={k:int(r['region'][k]) for k in 'xywh'},size=[img.shape[1],img.shape[0]])
@app.post('/api/fusion')
def fusion():
    d=request.get_json(silent=True) or {};got={}
    for m in ['face','voice','text']:
        v=d.get(m)
        if isinstance(v,dict) and v and all(k in EMO and isinstance(x,(int,float)) and 0<=x<=1 for k,x in v.items()):got[m]=v
    if len(got)<2:return bad('Analyse at least two of face, voice and text first.')
    p={}
    for e in EMO:
        # voice has no fear/surprise/disgust class, so it is skipped for those
        s=[v[e] for v in got.values() if e in v]
        if s:p[e]=sum(s)/len(s)
    total=sum(p.values())
    if not total:return bad('No usable scores.')
    p={k:v/total for k,v in p.items()};top=max(p,key=p.get)
    each={m:max(v,key=v.get) for m,v in got.items()}
    if d.get('consent') is True:db('insert into h(mode,emotion,confidence) values(?,?,?)',('fusion',top,p[top]))
    return jsonify(emotion=top,confidence=p[top],probabilities=p,individual=each,conflict=len(set(each.values()))>1,explanation='Equal-weight average of each emotion across the inputs that can score it, rescaled to 100%.')
@app.route('/api/history',methods=['GET','DELETE'])
def history():
    if request.method=='DELETE':db('delete from h');return jsonify(ok=True)
    return jsonify([dict(zip(['id','time','mode','emotion','confidence'],r)) for r in db('select * from h order by id')])
@app.get('/api/report')
def report():
    o=io.StringIO();w=csv.writer(o);w.writerow(['id','time_utc','mode','emotion','confidence']);w.writerows(db('select * from h'))
    return Response(o.getvalue(),mimetype='text/csv',headers={'Content-Disposition':'attachment; filename=emotix_report.csv'})
@app.errorhandler(Exception)
def err(e):
    code=getattr(e,'code',500);app.logger.error(e)
    return bad('File is over 10 MB.' if code==413 else f'Request failed: {e}',code)
@app.get('/')
def index():return send_from_directory(FRONT,'index.html')
@app.get('/<path:p>')
def static_files(p):return send_from_directory(FRONT,p)
if __name__=='__main__':app.run(port=5000)
