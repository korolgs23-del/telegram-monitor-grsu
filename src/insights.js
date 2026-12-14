let keyword15="";
const stop15=new Set(words("этого свою чтобы будет будут сейчас после через также только если которые который которая можно когда этом более уже сегодня года здесь всех всем делать есть стало того день свой этой кроме этих очень каждый поэтому быть этот свой такой тот один другой весь больше стать самый"));
const terms15=p=>new Set(words((p.lemmas||p.text).replace(/https?:\/\/\S+/g," ")).filter(w=>w.length>=4&&!stop15.has(w)));
function matchesKeyword(p){return !keyword15||terms15(p).has(keyword15)}
function element15(tag,text,host){
 const node=document.createElement(tag);node.textContent=text;host.append(node);return node;
}
function clock15(p){
 if(!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d/.test(p.published))return;
 const date=new Date(p.published);
 if(!Number.isFinite(date.getTime()))return;
 return new Date(+date+10800000);
}
function openPost(p){
 const host=el("post15"),date=clock15(p);
 host.replaceChildren();
 element15("small",date?date.toISOString().slice(0,16).replace("T"," ")+" МСК":p.day,host);
 element15("h2",p.channel,host);
 element15("p",p.text,host);
 element15("h3","Анализ текста",host);
 const line=(name,value)=>{
    const row=element15("div","",host);
    element15("span",name,row);element15("b",value,row);
 };
 line("Тема",p.topic);line("Эмоция",p.emotion||"Нет оценки");
 for(const [name,field] of methods)line(name,Number.isInteger(p[field])?label(p[field]):"Нет оценки");
 if(Number.isFinite(p.confidence))line("Уверенность RuBERT",pct(p.confidence,1));
 const preds=methods.map(([,field])=>p[field]).filter(Number.isInteger);
 if(preds.length>1)element15("small",new Set(preds).size===1?"Прогнозы совпадают":"Методы расходятся в оценке",host);
 if(p.lead)element15("small","Встроенная выборка содержит фрагменты до 320 символов.",host);
 if(p.source){
    const link=element15("a","Открыть в Telegram ↗",host);
    link.href="https://t.me/"+p.source;link.target="_blank";link.rel="noopener";
 }
 el("drawer15").showModal();
}
el("dismiss15").onclick=()=>el("drawer15").close();
function timeline15(data){
 const track=el("timeline15"),days=data.map(p=>p.day).sort();
 track.replaceChildren();el("ends15").textContent="";
 const hint=el("span15"),start=el("start"),end=el("end");
 const reset=()=>{start.value=end.value="";render()};
 el("allDays").onclick=reset;
 if(!days.length){hint.textContent="Нет данных";return}
 const first=Date.parse(days[0]),length=1+(Date.parse(days.at(-1))-first)/86400000;
 const bins=Array(Math.min(180,length)).fill(0);
 for(const d of days)bins[Math.floor((Date.parse(d)-first)/86400000*bins.length/length)]++;
 const max=Math.max(...bins);
 const date=i=>new Date(first+i*86400000).toISOString().slice(0,10);
 const describe=(a,b)=>{hint.textContent=(a||days[0])+" — "+(b||days.at(-1))+" · выделите период на шкале"};
 const restore=()=>describe(start.value,end.value);
 restore();
 const ends=el("ends15");
 element15("span",days[0],ends);element15("span",days.at(-1),ends);
 bins.forEach((v,i)=>{
   const bar=element15("i","",track);
   const from=date(Math.ceil(i*length/bins.length)),to=date(Math.ceil((i+1)*length/bins.length)-1);
   bar.title=from+(from!==to?" — "+to:"")+" · "+v;
   bar.style.height=(v?Math.max(4,100*v/max):1)+"%";
   if((start.value&&to<start.value)||(end.value&&from>end.value))bar.style.opacity=.24;
 });
 const band=element15("div","",track);
 let origin;
 function index(e){const r=track.getBoundingClientRect();return Math.max(0,Math.min(length-1,Math.floor((e.clientX-r.left)*length/r.width)))}
 function selection(e){
    const a=Math.min(origin,index(e)),b=Math.max(origin,index(e));
    band.style.left=100*a/length+"%";band.style.width=100*(b-a+1)/length+"%";
    describe(date(a),date(b));return [date(a),date(b)];
 }
 track.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    track.setPointerCapture(e.pointerId);origin=index(e);selection(e);
 };
 track.onpointermove=e=>{if(track.hasPointerCapture(e.pointerId))selection(e)};
 track.onpointercancel=()=>{band.style.width="0";restore()};
 track.onpointerup=e=>{
    if(!track.hasPointerCapture(e.pointerId))return;
    [start.value,end.value]=selection(e);limit=30;render();
 };
}
function insights(eligible,posts){
 const word=el("word15");
 word.hidden=!keyword15;word.textContent=keyword15+" ×";
 word.onclick=()=>{keyword15="";render()};
 const topic=el("topic").value;
 const all=eligible.filter(p=>!topic||p.topic===topic);
 timeline15(all.filter(matchesKeyword));
 const heat=el("heat15"),counts=Array(168).fill(0);
 heat.replaceChildren();
 for(const post of posts){
    const d=clock15(post);
    if(d)counts[(d.getUTCDay()+6)%7*24+d.getUTCHours()]++;
 }
 const names=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"],max=Math.max(1,...counts);
 element15("span","",heat);
 for(let h=0;h<24;h++)element15("span",String(h).padStart(2,"0"),heat);
 counts.forEach((v,i)=>{
    const day=names[Math.floor(i/24)];
    if(i%24===0)element15("span",day,heat);
    const cell=element15("i","",heat);
    cell.style.setProperty("--level",v?20+80*Math.sqrt(v/max)+"%":"0%");
    cell.title=day+" · "+i%24+":00 · "+v;
 });
 el("hours15").textContent="МСК · с известным временем "+counts.reduce((a,b)=>a+b,0)+" из "+posts.length+" · максимум за часовой интервал "+Math.max(...counts);
 const cloud=el("cloud15"),freq=new Map();
 cloud.replaceChildren();
 for(const p of all){
    if((el("start").value&&p.day<el("start").value)||(el("end").value&&p.day>el("end").value))continue;
    for(const w of terms15(p))freq.set(w,(freq.get(w)||0)+1);
 }
 const top=[...freq].sort((a,b)=>b[1]-a[1]).slice(0,32);
 for(const [w,n] of top){
    const b=element15("button",w,cloud);
    b.title="Публикаций · "+n;b.style.fontSize=13+19*Math.sqrt(n/top[0][1])+"px";
    b.setAttribute("aria-pressed",String(w===keyword15));
    b.onclick=()=>{keyword15=keyword15===w?"":w;limit=30;render()};
 }
 if(!top.length)cloud.textContent="Нет слов для отображения";
 const groups=new Map();
 for(const p of posts){
    if(!groups.has(p.channel))groups.set(p.channel,[]);
    groups.get(p.channel).push(p);
 }
 const rank=el("rank15");rank.replaceChildren();
 const sorted=[...groups].sort((a,b)=>b[1].length-a[1].length);
 for(const [name,list] of sorted){
    const row=element15("div","",rank);
    element15("span",name,row);
    const bar=element15("i","",row);bar.style.width=100*list.length/sorted[0][1].length+"%";
    element15("b",list.length+" · "+pct(list.length,posts.length),row);
 }
 if(!sorted.length)rank.textContent="Нет публикаций";
}
