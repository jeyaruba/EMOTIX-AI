const $=s=>document.querySelector(s),last={};let chart,pie,line,stream,busy=false,rec;
// 3D head and galaxy share one scene
const R=new THREE.WebGLRenderer({canvas:$('#bg'),antialias:true}),S=new THREE.Scene(),C=new THREE.PerspectiveCamera(60,1,.1,100);C.position.z=6;R.setClearColor(0x080B12);
const geo=new THREE.IcosahedronGeometry(1.4,4),v=geo.attributes.position;
for(let i=0;i<v.count;i++){let x=v.getX(i),y=v.getY(i),z=v.getZ(i);const jaw=y<0?1+y*.25:1;x*=.85*jaw;y*=1.15;z*=.95*jaw;if(z>0&&Math.abs(x)<.18&&y<.15&&y>-.4)z+=.22;if(z>0&&Math.abs(Math.abs(x)-.45)<.22&&Math.abs(y-.25)<.14)z-=.18;v.setXYZ(i,x,y,z)}
const head=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x00E5FF,wireframe:true,transparent:true,opacity:.55}));head.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0x39FF88,size:.025})));head.position.y=.7;S.add(head);
const n=1500,pos=new Float32Array(n*3).map(()=>(Math.random()-.5)*16),pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pos,3));
const pm=new THREE.PointsMaterial({color:0xA855F7,size:.04});S.add(new THREE.Points(pg,pm));
const planet=new THREE.Mesh(new THREE.TorusKnotGeometry(1,.25,100,12),new THREE.MeshBasicMaterial({wireframe:true}));S.add(planet);
// colour, vertical drift, spin
const moods={happy:[0xFFC83D,.004,.003],sad:[0x3B82F6,-.06,0],angry:[0xFF3B3B,0,.02],fear:[0x5B21B6,.002,-.001],surprise:[0xA855F7,.05,.012],disgust:[0x39FF88,-.008,.005],neutral:[0x00E5FF,.002,.001]};let mood=null;const target=new THREE.Color(0xA855F7);
function size(){R.setSize(innerWidth,innerHeight,false);C.aspect=innerWidth/innerHeight;C.updateProjectionMatrix()}onresize=size;size();
(function loop(t){requestAnimationFrame(loop);const m=mood&&moods[mood];pm.color.lerp(target,.04);planet.material.color.copy(pm.color);head.rotation.y=Math.sin(t/2000||0)*.6;planet.rotation.x+=.005;planet.rotation.y+=m?m[2]:0;
for(let i=1;i<n*3;i+=3){pos[i]+=m?m[1]:.002;if(pos[i]>8)pos[i]=-8;if(pos[i]<-8)pos[i]=8}pg.attributes.position.needsUpdate=true;S.children[1].rotation.y+=m?m[2]:.0007;R.render(S,C)})(0);
onmousemove=e=>{$('#glow').style.left=e.clientX+'px';$('#glow').style.top=e.clientY+'px'};
function route(){const id=location.hash.slice(1)||'home',el=document.getElementById(id)?id:'home';document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===el));
head.visible=el==='home';planet.visible=el==='galaxy';if(el!=='galaxy'){mood=null;target.set(0xA855F7)}$('#out').hidden=true;$('#save').hidden=!['face','voice','text','fusion'].includes(el);if(el==='history')loadHistory()}onhashchange=route;route();
for(const k in moods){const b=document.createElement('button');b.textContent=k;b.onclick=()=>{mood=k;target.set(moods[k][0])};$('#moods').append(b,' ')}
function graph(old,type,el,labels,data){old&&old.destroy();return new Chart($(el),{type,data:{labels,datasets:[{label:'%',data,backgroundColor:['#39FF88','#A855F7','#00E5FF','#FFC83D','#3B82F6','#FF3B3B','#A1A1AA'],borderColor:'#00E5FF'}]}})}
async function send(mode,body){if(busy)return;busy=true;$('#out').hidden=false;$('#res').textContent='Analysing (the first run downloads the model)';
try{const json=mode==='fusion';if(!json)body.append('consent',$('#consent').checked);
const r=await fetch('/api/'+mode,{method:'POST',body:json?JSON.stringify(body):body,headers:json?{'Content-Type':'application/json'}:{}}),d=await r.json();if(!r.ok)throw Error(d.error);
if(!json)last[mode]=d.probabilities;let m=`${d.emotion} (${(d.confidence*100).toFixed(1)}%). `+(d.sentiment?`Sentiment: ${d.sentiment}. `:'');
if(d.individual)m+=Object.entries(d.individual).map(x=>x.join(': ')).join(', ')+'. '+(d.conflict?'Warning: the inputs disagree. ':'');
$('#res').textContent=m+(d.explanation||'');chart=graph(chart,'bar','#chart',Object.keys(d.probabilities),Object.values(d.probabilities).map(x=>x*100));
if(d.words){$('#words').replaceChildren(...d.words.flatMap((w,i)=>{const e=document.createElement(d.highlight.includes(i)?'mark':'span');e.textContent=w;return[e,' ']}))}
if(d.box){const c=$('#shot').getContext('2d'),b=d.box;c.strokeStyle='#39FF88';c.lineWidth=3;c.strokeRect(b.x,b.y,b.w,b.h)}
}catch(e){delete last[mode];$('#res').textContent=e.message}busy=false}
function frame(src,w,h){if(!w)return;const c=$('#shot');c.width=w;c.height=h;c.getContext('2d').drawImage(src,0,0);c.toBlob(b=>{const f=new FormData();f.append('file',b,'f.jpg');send('face',f)},'image/jpeg')}
const snap=()=>frame($('#video'),$('#video').videoWidth,$('#video').videoHeight);
$('#cam').onclick=async()=>{try{stream=await navigator.mediaDevices.getUserMedia({video:true});$('#video').srcObject=stream}catch{alert('Camera access was blocked.')}};
$('#snap').onclick=snap;setInterval(()=>{if($('#live').checked&&location.hash==='#face')snap()},2000);
$('#img').onchange=async e=>{const i=await createImageBitmap(e.target.files[0]);frame(i,i.width,i.height)};
// convert any recording to 16 kHz mono WAV in the browser, so ffmpeg is not needed
async function audio(blob){const ac=new AudioContext({sampleRate:16000}),a=(await ac.decodeAudioData(await blob.arrayBuffer())).getChannelData(0).slice(0,480000);ac.close();
const g=$('#wave').getContext('2d');g.clearRect(0,0,600,100);g.fillStyle='#00E5FF';const st=Math.ceil(a.length/600);for(let x=0;x<600;x++){let m=0;for(let i=x*st;i<(x+1)*st&&i<a.length;i++)m=Math.max(m,Math.abs(a[i]));g.fillRect(x,50-m*50,1,m*100+1)}
const d=new DataView(new ArrayBuffer(44+a.length*2)),s=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));s(0,'RIFF');d.setUint32(4,36+a.length*2,true);s(8,'WAVEfmt ');[[16,16,4],[20,1,2],[22,1,2],[24,16000,4],[28,32000,4],[32,2,2],[34,16,2]].forEach(([o,x,l])=>l===4?d.setUint32(o,x,true):d.setUint16(o,x,true));s(36,'data');d.setUint32(40,a.length*2,true);a.forEach((x,i)=>d.setInt16(44+i*2,Math.max(-1,Math.min(1,x))*32767,true));
const f=new FormData();f.append('file',new Blob([d]),'a.wav');send('voice',f)}
$('#aud').onchange=e=>audio(e.target.files[0]);
$('#rec').onclick=async()=>{if(rec?.state==='recording'){rec.stop();return}try{const m=await navigator.mediaDevices.getUserMedia({audio:true}),parts=[];rec=new MediaRecorder(m);rec.ondataavailable=e=>parts.push(e.data);rec.onstop=()=>{m.getTracks().forEach(t=>t.stop());$('#rec').textContent='Record';audio(new Blob(parts))};rec.start();$('#rec').textContent='Stop recording'}catch{alert('Microphone access was blocked.')}};
$('#go').onclick=()=>{const f=new FormData();f.append('text',$('#txt').value);send('text',f)};
$('#fuse').onclick=()=>send('fusion',{...last,consent:$('#consent').checked});
const say=t=>{const p=document.createElement('p');p.textContent=t;$('#chat').append(p)};
$('#send').onclick=()=>{const t=$('#msg').value.toLowerCase().trim();if(!t)return;say('You: '+t);$('#msg').value='';
say(/suicid|kill myself|self.?harm|want to die|end my life/.test(t)?'You deserve support from a person right now. In India, call Tele-MANAS on 14416, or 112 if you are in immediate danger. Please also tell someone you trust.':/breath/.test(t)?'Follow the circle: breathe in for 4 seconds as it grows, out for 4 as it shrinks. Stop if you feel dizzy.':/affirm/.test(t)?'You can take this one step at a time.':/activity|sad|angry|stress|bored/.test(t)?'You could take a short walk, stretch, put on music you like, or message a friend.':'I am a simple scripted helper. Type breathe, affirm or activity.')};
async function loadHistory(){const h=await(await fetch('/api/history')).json(),n={};h.forEach(x=>n[x.emotion]=(n[x.emotion]||0)+1);pie=graph(pie,'pie','#pie',Object.keys(n),Object.values(n));line=graph(line,'line','#line',h.map(x=>x.time),h.map(x=>x.confidence*100))}
$('#del').onclick=async()=>{if(confirm('Delete all saved results?')){await fetch('/api/history',{method:'DELETE'});loadHistory()}};
