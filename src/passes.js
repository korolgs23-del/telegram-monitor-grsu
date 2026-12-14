function comparePasses(items,sets){
 const names=["Словарь", "TF-IDF + регрессия", "RuBERT · исходный", "Очистка текста", "RuBERT tiny2 · seara", "RuBERT base · blanchefort", "Tiny2 + регрессия", "Порог нейтральности", "Событийный словарь + RuBERT", "Ансамбль 60/25/15", "Ансамбль с подбором", "Гибрид без скидок и распродаж"];
 const [a,b]=sets.map(s=>s.labels);
 const cases=new Map(JSON.parse(el("experimentData").textContent).cases.map(row=>[row[0],row.slice(2)]));
 const rows=items.map(p=>({source:p.source,lead:p.lead,x:a[p.source],y:b[p.source],pred:[p.mood,p.linear,...cases.get(p.source),0]}));
 const fmt=n=>n.toFixed(4).replace(".",",");
 function add(id,values){
   const tr=el(id).insertRow();
   for(const v of values)tr.insertCell().textContent=v;
 }
 const scores=[...names,"Всегда нейтрально"].map((name,i)=>{
   const sample=rows.map(r=>({source:r.source,value:r.pred[i]}));
   const [u,v]=[a,b].map(ans=>classificationStats(sample,ans,"value"));
   const diff=v.correct-u.correct;
   add("passScores",[name,u.correct+" %",v.correct+" %",(diff>0?"+":"")+diff,fmt(u.macro),fmt(v.macro)]);
   return [u,v];
 });
 const download=document.createElement("button");
 download.textContent="Скачать сравнение (Excel)";
 el("passes").append(download);
 download.onclick=async()=>{
   download.disabled=true;
   try{
     const bytes=await makeWorkbook(null,null,{names,scores,rows});
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
     link.download="comparison.xlsx";link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),3000);
   }catch(e){notifyUser("Ошибка экспорта Excel. "+e.message)}
   finally{download.disabled=false}
 };
 const changes=rows.filter(r=>r.x!==r.y);
 for(const [title,value] of [["RuBERT · Accuracy",scores[2].map(s=>s.correct+" %").join(" → ")],["RuBERT · Macro-F1",scores[2].map(s=>fmt(s.macro)).join(" → ")],["Изменено оценок",changes.length+" из "+rows.length]]){
   const card=document.createElement("div"),big=document.createElement("strong");
   big.textContent=value;
   card.append(title,big);el("passCards").append(card);
 }
 const classes=[-1,0,1];
 for(const x of classes)add("transitions",[label(x),...classes.map(y=>rows.filter(r=>r.x===x&&r.y===y).length)]);
 function filter(){
   const list=el("passList"),idx=el("passFilter").selectedIndex;
   list.replaceChildren();
   for(const {source,lead,x,y,pred} of rows){
     const z=pred[2];
     if(![x!==y,x!==z&&y===z,x===z&&y!==z,x!==z&&y!==z,true][idx])continue;
     const p=document.createElement("p"),link=document.createElement("a");
     link.href="https://t.me/"+source;link.target="_blank";link.rel="noopener";link.textContent=source;
     p.append(link," · "+label(x)+" → "+label(y)+" · RuBERT — "+label(z),document.createElement("br"),lead);
     list.append(p);
   }
   el("passCount").textContent="Показано "+list.children.length+" из 100";
 }
 el("passFilter").onchange=filter;filter();
}
