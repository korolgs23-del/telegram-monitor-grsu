const featureLookup=JSON.parse(el("languageData").textContent);
const emotionNames=["Нейтрально","Радость","Грусть","Гнев","Энтузиазм","Удивление","Отвращение","Страх","Вина","Стыд"];
const emotionColors=["#829cba","#70ad9d","#a8a0bd","#ce897f","#c1a06f","#799ca5","#a1ad82","#b98eab","#8691a3","#b48768"];
let selectedFeeling="";
function drawEmotions(posts){
 const available=posts.filter(p=>emotionNames.includes(p.emotion));
 const choices=el("feelChoice"),examples=el("emotionTags");
 choices.replaceChildren();examples.replaceChildren();
 const size=available.length,fmt=n=>n.toLocaleString("ru-RU"),rate=(n,total)=>Number((100*n/total).toFixed(2));
 const ranked=emotionNames.map(name=>({name,n:available.filter(p=>p.emotion===name).length})).filter(x=>x.n).sort((a,b)=>b.n-a.n);
 el("emotionPlot").hidden=el("radar15").parentElement.hidden=!size;
 el("emotionTiles").hidden=true;
 for(const id of ["emotionIntro","feelSummary","radarNote","emotionInfo"])el(id).textContent="";
 if(!size){
    el("emotionIntro").textContent=posts.length?"Нет оценок эмоций. Для обработки JSON запустите start.cmd.":"По этим фильтрам публикаций нет.";
    for(const id of ["radar15","emotionChart"]){charts.get(id)?.destroy();charts.delete(id)}
    return;
 }
 if(!ranked.some(x=>x.name===selectedFeeling))selectedFeeling=(ranked.find(x=>x.name!=="Нейтрально")||ranked[0]).name;
 const percent=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2})+" %";
 el("emotionIntro").textContent="RuBERT-tiny2 определяет ведущую эмоцию текста. Выберите категорию для обоих графиков. Оценено "+fmt(size)+" из "+fmt(posts.length)+" публикаций.";
 for(const {name,n} of ranked){
   const b=document.createElement("button");
   b.textContent=name+" · "+percent(rate(n,size));b.setAttribute("aria-pressed",name===selectedFeeling);
   b.onclick=()=>{selectedFeeling=name;drawEmotions(posts);[...choices.children].find(x=>x.getAttribute("aria-pressed")==="true").focus({preventScroll:true})};
   choices.append(b);
 }
 const selected=available.filter(p=>p.emotion===selectedFeeling);
 const group=key=>{
   const counts=new Map();
   for(const p of available){
     const label=key(p);
     if(!counts.has(label))counts.set(label,{label,n:0,total:0});
     const row=counts.get(label);row.total++;if(p.emotion===selectedFeeling)row.n++;
   }
   return [...counts.values()].map(o=>({...o,value:rate(o.n,o.total)}));
 };
 const channels=group(p=>p.channel).sort((a,b)=>b.value-a.value);
 const weeks=group(p=>monday(p.day)).sort((a,b)=>a.label.localeCompare(b.label));
 const first=channels[0];
 el("feelSummary").textContent=selectedFeeling+" · "+fmt(selected.length)+" из "+fmt(size)+" постов";
 el("radarNote").textContent=(channels.length>1?"Самая высокая доля у @":"@")+first.label+" — "+fmt(first.n)+" из "+fmt(first.total)+" ("+percent(first.value)+").";
 el("emotionInfo").textContent=selectedFeeling+" · доля среди публикаций каждой недели. Подписана дата начала недели.";
 const color=emotionColors[emotionNames.indexOf(selectedFeeling)];
 for(const [id,rows,horizontal] of [["radar15",channels,true],["emotionChart",weeks,false]]){
   const canvas=el(id);charts.get(id)?.destroy();
   if(horizontal)canvas.parentElement.style.height=Math.max(110,rows.length*46+38)+"px";
   const valueAxis={beginAtZero:true,suggestedMax:Math.min(100,Math.max(1,...rows.map(r=>r.value*1.12))),ticks:{callback:v=>v+"%"}};
   const category={grid:{display:false},ticks:{autoSkip:!horizontal}};
   charts.set(id,new Chart(canvas,{type:"bar",data:{labels:rows.map(r=>horizontal?r.label:r.label.slice(5).split("-").reverse().join(".")),datasets:[{label:selectedFeeling,data:rows.map(r=>r.value),backgroundColor:color,borderRadius:7,maxBarThickness:horizontal?20:38}]},
   options:{responsive:true,maintainAspectRatio:false,animation:false,indexAxis:horizontal?"y":"x",layout:{padding:{right:horizontal?62:6,top:18}},interaction:{mode:"index",intersect:false},
    scales:horizontal?{x:valueAxis,y:category}:{x:category,y:valueAxis},
    plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>{const r=rows[c.dataIndex];return selectedFeeling+" · "+r.n+" из "+r.total+" ("+percent(r.value)+")"}}}}},
   plugins:[{id:"visibleValues",afterDatasetsDraw(chart){
    const c=chart.ctx;if(!horizontal&&chart.width/rows.length<48)return;
    c.save();c.fillStyle=getComputedStyle(document.body).getPropertyValue("--ink")||Chart.defaults.color;c.font="600 12px Arial";c.textAlign=horizontal?"left":"center";
    chart.getDatasetMeta(0).data.forEach((v,i)=>c.fillText(percent(rows[i].value),v.x+(horizontal?8:0),v.y+(horizontal?4:-7)));c.restore();
   }}]}));
 }
 const tag=document.createElement("details"),title=document.createElement("summary");
 title.textContent="Примеры публикаций · "+selectedFeeling;tag.append(title);
 for(const p of selected.slice(0,8)){const a=document.createElement("article");a.textContent=p.day+" · "+p.channel+" — "+p.text;tag.append(a)}
 examples.append(tag);
}
el("lemmaMode").onchange=()=>render();
