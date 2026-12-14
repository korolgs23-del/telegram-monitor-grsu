function toneField(){return el("method").value==="dict"?"mood":el("method").value}
function ringLabel(n,name){
 const b=el("ringTotal");
 b.textContent=n;
 b.nextSibling.textContent=name;
}
function emptyView(host,text){
 host.innerHTML='<div class="blank"><svg viewBox="0 0 64 54" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="27" cy="23" r="18"/><path d="M40 36l14 14M17 26l7-7 6 6 7-7"/></svg><strong></strong><button>Сбросить фильтры</button></div>';
 host.querySelector("strong").textContent=text;
 host.querySelector("button").onclick=()=>el("resetAll").click();
}
function detailView(eligible,posts){
 const days=eligible.map(p=>p.day).sort();
 const from=el("start").value||days[0],to=el("end").value||days.at(-1);
 const first=Date.parse(from),last=Date.parse(to);
 const day=86400000,prev=first-(last-first+day);
 const topic=el("topic").value;
 const prior=eligible.filter(p=>(!topic||p.topic===topic)&&Date.parse(p.day)>=prev&&Date.parse(p.day)<first);
 const field=toneField();
 const stats=list=>[list.length,new Set(list.map(p=>p.channel)).size,...[1,-1].map(t=>100*list.filter(p=>p[field]===t).length/list.length)];
 const before=stats(prior),now=stats(posts);
 const fmt=n=>new Date(n).toLocaleDateString("ru",{timeZone:"UTC"});
 const valid=posts.length&&prior.length&&prev>=Date.parse(days[0])&&last<=Date.parse(days.at(-1));
 document.querySelectorAll("#kpis section").forEach((box,i)=>{
    let delta=box.querySelector(".delta");
    if(!delta){delta=document.createElement("small");delta.className="delta";box.append(delta)}
    const diff=Math.round((i<2?(now[i]/before[i]-1)*100:now[i]-before[i])*10)/10;
    delta.textContent=valid?(diff>0?"↑ ":diff<0?"↓ ":"")+Math.abs(diff).toLocaleString("ru")+(i<2?"%":" п. п."):"—";
    delta.hidden=!valid;
    delta.title=valid?"Сравнение с "+fmt(prev)+" – "+fmt(first-day)+" · "+prior.length+" публикаций в архиве за прошлый период":"Нет полного периода для сравнения";
    delta.dataset.direction=valid&&diff?(diff*(i===3?-1:1)>0?"up":"down"):"";
 });
 emptyView(el("emptyCharts"),from>to?"Проверьте порядок дат":"В этом периоде нет публикаций");
 const cards=el("channelCards");
 cards.replaceChildren();
 const groups=new Map(),weeks=[...new Set(posts.map(p=>monday(p.day)))].sort();
 for(const post of posts){
    if(!groups.has(post.channel))groups.set(post.channel,[]);
    groups.get(post.channel).push(post);
 }
 for(const [name,list] of groups){
    const card=document.createElement("button");
    card.className="channelCard";
    card.innerHTML='<b></b><strong></strong><small></small><svg viewBox="0 0 160 32" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
    card.querySelector("b").textContent=name.replace(/^@/,"").slice(0,2).toUpperCase();
    card.querySelector("strong").textContent=name;
    card.querySelector("small").textContent=list.length+" постов · позитив "+pct(list.filter(p=>p[field]===1).length,list.length);
    const counts=new Map();
    for(const p of list){const w=monday(p.day);counts.set(w,(counts.get(w)||0)+1)}
    const points=weeks.map(w=>counts.get(w)||0);
    if(points.length===1)points.push(points[0]);
    const max=Math.max(...points);
    card.querySelector("polyline").setAttribute("points",points.map((n,i)=>[2+156*i/(points.length-1),30-27*n/max].join(",")).join(" "));
    card.title="Публикации по неделям · нажмите для переключения фильтра";
    card.onclick=()=>{el("channel").value=el("channel").value===name?"":name;limit=30;render()};
    cards.append(card);
 }
 document.dispatchEvent(new Event("reportready"));
}
Chart.register({
 id:"weeklyFocus",
 afterDatasetsDraw(chart){
    const item=chart.getActiveElements()[0];
    if(!item||!["line","bar"].includes(chart.config.type))return;
    const {ctx,chartArea:{top,bottom}}=chart,x=item.element.x;
    ctx.save();ctx.strokeStyle=Chart.defaults.color;ctx.globalAlpha=.6;ctx.setLineDash([4,4]);
    ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();ctx.restore();
 },
 afterEvent(chart,{event}){
    if(chart.canvas.id==="balance"&&event.type==="mouseout")ringLabel(chart.data.datasets[0].data.reduce((a,b)=>a+b,0),"публикаций");
 }
});
function askGlass(message){
 const d=el("confirmGlass");
 d.querySelector("p").textContent=message;
 d.returnValue="";
 d.showModal();
 return new Promise(resolve=>d.onclose=()=>resolve(d.returnValue==="yes"));
}
