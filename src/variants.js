(()=>{
 const {results,settings,cases,changed,events}=JSON.parse(el("experimentData").textContent);
 const title=el("runRows"), example=el("runCases");
 const pctMax=Math.max(...results.map(r=>r[1])),fMax=Math.max(...results.map(r=>r[2]));
 const dec=(v,n=3)=>v.toFixed(n).replace(".",",");
 const lookup=new Map(controlRows.map(p=>[p.source,p]));
 function explain(i){
   const [name,,,wins,losses]=results[i];
   el("runCaption").textContent=name+" · исправлено "+wins+" · новых ошибок "+losses;
   example.replaceChildren();
   for(const [id,human,...scores] of cases){
     const before=scores[0]===human,after=scores[i]===human;
     if(before===after)continue;
     const row=document.createElement("details");
     const head=document.createElement("summary");
     head.textContent=(after?"Исправлено":"Новая ошибка")+" · "+id+" · "+label(scores[0])+" → "+label(scores[i]);
     head.className=after?"won18":"lost18";
     const text=document.createElement("p");
     text.textContent=lookup.get(id).lead;
     const verdict=document.createElement("strong");
     verdict.textContent="Ручная оценка — "+label(human);
     row.append(head,text,verdict);example.append(row);
   }
   for(const [j,row] of Array.from(title.rows).entries())row.toggleAttribute("data-selected",j===i);
 }
 for(const [i,[name,accuracy,f,w,l]] of results.entries()){
   const row=title.insertRow();
   const cell=row.insertCell();
   if(i){
      const b=document.createElement("button");
      b.textContent=name;b.onclick=()=>{explain(i);el("inspect18").open=true;el("inspect18").scrollIntoView({block:"start"})};
      cell.append(b);
   }else cell.textContent=name;
   const a=row.insertCell();
   a.textContent=accuracy+"%";a.classList.toggle("won18",accuracy===pctMax);
   const v=row.insertCell();v.textContent=dec(f);v.classList.toggle("won18",f===fMax);
   const diff=row.insertCell();diff.textContent=i?((w>l?"+":"")+(w-l)+" п. п."):"—";
   if(w!==l)diff.className=w>l?"won18":"lost18";
   row.insertCell().textContent=i?w:"—";row.insertCell().textContent=i?l:"—";
 }
 tableRows("folds18",settings.map(([name,n,a,...weights])=>["@"+name,n,dec(a,2),weights.map(v=>Math.round(v*100)).join(" / ")]));
 el("sample18").textContent="100 оценок · 5 каналов · форма текста изменилась в "+changed+" случаях, событийный словарь сработал в "+events+".";
 explain(6);
})();
