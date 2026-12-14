const embeddings=JSON.parse(el("embeddings").textContent);
let report=null;
let activeComparison=null;
function topCategory(posts,field){
    const counts=new Map();
    for(const post of posts)counts.set(post[field],(counts.get(post[field])||0)+1);
    return [...counts].sort((a,b)=>b[1]-a[1])[0]||["—",0];
}
function tableRows(id,rows){
    const table=el(id);
    table.replaceChildren();
    for(const row of rows){
        const tr=table.insertRow();
        for(const value of row)tr.insertCell().textContent=value;
    }
}
function summarize(posts,weeks){
    const field=el("method").value==="dict"?"mood":el("method").value;
    const method=methods.find(pair=>pair[1]===field)[0];
    const byChannel=new Map();
    for(const p of posts){
        if(!byChannel.has(p.channel))byChannel.set(p.channel,[]);
        byChannel.get(p.channel).push(p);
    }
    const channels=Array.from(byChannel,([name,items])=>{
        const [topic,count]=topCategory(items,"topic");
        return [name,items.length,topic,count/items.length,...[-1,0,1].map(c=>items.filter(p=>p[field]===c).length/items.length)];
    }).sort((a,b)=>b[1]-a[1]);
    const days=posts.map(p=>p.day).sort();
    const [topic,count]=topCategory(posts,"topic");
    const [tone,n]=topCategory(posts,field);
    const lines=[];
    if(posts.length){
        lines.push("С "+days[0]+" по "+days.at(-1)+" в выборке "+posts.length+" публикаций. Каналов: "+channels.length+".");
        if(!el("topic").value)lines.push("Самая частая тема — «"+topic+"» ("+count+" из "+posts.length+").");
        else lines.push("Выбрана тема «"+topic+"».");
        lines.push("Метод «"+method+"» чаще всего даёт оценку «"+label(tone)+"» ("+pct(n,posts.length)+").");
        const peak=[...weeks].sort((a,b)=>b[1].n-a[1].n)[0];
        lines.push("Максимум постов за неделю — "+peak[1].n+" (с "+peak[0]+").");
        if(channels.length>1){
            const ranked=[...channels].sort((a,b)=>b[4]-a[4]);
            if(ranked[0][4]>ranked.at(-1)[4])lines.push("Доля негатива варьируется от "+pct(ranked.at(-1)[4],1)+" («"+ranked.at(-1)[0]+"») до "+pct(ranked[0][4],1)+" («"+ranked[0][0]+"»).");
        }
    }
    el("brief").textContent=lines.join(" ")||"В выбранном периоде нет постов.";
    el("exportExcel").disabled=!posts.length;
    tableRows("channelsBody",channels.map(row=>row.map((v,i)=>i<3?v:pct(v,1))));
    report={period:days.length?days[0]+" — "+days.at(-1):"",posts:posts.slice(),weeks:[...weeks].sort(([a],[b])=>a.localeCompare(b)),channels,lines,method};
    activeComparison=null;
    el("morphRows").replaceChildren();
    el("morphNote").textContent="Для сравнения выберите одинаковое K для двух вариантов TF-IDF.";
    el("morphRun").disabled=posts.length<3;
    el("compareResult").replaceChildren();
    el("experimentNote").textContent="Для обеих моделей используется число групп с текущей карты. Выберите K вручную или оставьте автоподбор по TF-IDF.";
    el("compareModels").disabled=posts.length<3;
    el("semanticView").hidden=true;
}
function fitRepresentation(posts,vectors,k){
    const start=performance.now();
    const gram=gramMatrix(vectors);
    const groups=clusters(posts,vectors,k);
    const score=silhouette(gram,vectors.map(row=>row.group));
    return {groups,score,gram,elapsed:performance.now()-start};
}
function experimentMap(result){
    const {groups,gram}=result;
    const indices=new Map(activeComparison.lexical.map(row=>[activeComparison.posts[row.index],activeComparison.lexical.indexOf(row)]));
    charts.get("semanticMap")?.destroy();
    drawMap(groups,projectPCA(gram),indices,"semanticMap","semanticPost");
    el("semanticPost").textContent="";
    const box=el("semanticGroups");
    box.replaceChildren();
    groups.forEach((g,i)=>{
        const weights=new Map();
        for(const p of g.items){
            for(const [word,value] of activeComparison.lexical[indices.get(p)].v)
                weights.set(word,(weights.get(word)||0)+value);
        }
        const terms=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,5).map(t=>t[0]);
        const details=document.createElement("details"),summary=document.createElement("summary");
        summary.textContent="Группа "+(i+1)+" · "+terms.join(", ")+" ("+g.items.length+")";
        details.append(summary);
        for(const p of g.items){
            const article=document.createElement("article");
            article.textContent=p.day+" · "+p.channel+" — "+p.text;
            details.append(article);
        }
        box.append(details);
    });
}
async function runComparison(){
    const snapshot=report;
    const note=el("experimentNote");
    el("compareModels").disabled=true;
    note.textContent="Вычисление векторов и расстояний…";
    try{
        const all=snapshot.posts;
        const posts=all.length<=400?all:Array.from({length:400},(_,i)=>all[Math.floor(i*all.length/400)]);
        const start=performance.now();
        const lexical=topicVectors(posts);
        const tfTime=performance.now()-start;
        const k=Number(el("clusterCount").value)||el("clusterList").children.length;
        if(k<2||lexical.length<=k)throw Error("Для сравнения нужно больше текстов с общими словами. Расширьте период или уменьшите K.");
        let vectors,ms=null;
        if(localMode){
            const response=await fetch("/embed",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(posts.map(p=>excerpt(p.text)))});
            if(!response.ok)throw Error("Ошибка модели MiniLM · "+response.status);
            ({vectors,ms}=await response.json());
        }else{
            vectors=posts.map(p=>realRows.includes(p)?embeddings[p.source]:null);
            if(vectors.some(v=>!v))throw Error("Для новых текстов откройте приложение через start.cmd.");
        }
        if(snapshot!==report)return;
        const semantic=lexical.map(({index})=>{
            const vector=vectors[index],scale=Math.hypot(...vector);
            return {index,v:new Map(vector.map((x,i)=>[i,x/scale]))};
        });
        const tf=fitRepresentation(posts,lexical,k);
        const sb=fitRepresentation(posts,semantic,k);
        if([tf,sb].some(r=>r.groups.length!==k||r.score===null))throw Error("Недостаточно различных векторов для выбранного K.");
        const results=[["TF-IDF",lexical.length,k,tf.score,tfTime,tf.elapsed],["Sentence-BERT",lexical.length,k,sb.score,ms,sb.elapsed]];
        const assignments=new Map();
        for(const result of [tf,sb])result.groups.forEach((group,i)=>group.items.forEach(p=>{
            if(!assignments.has(p))assignments.set(p,[]);
            assignments.get(p).push(i+1);
        }));
        activeComparison={posts,lexical,tf,sb,results,assignments};
        tableRows("compareResult",results.map(row=>row.map((v,i)=>v===null?"Готовые векторы":i<3?v:v.toFixed(i===3?5:3))));
        note.textContent="Общая выборка: "+lexical.length+" из "+posts.length+". Исключены тексты с пустым TF-IDF. Силуэт измеряет разделимость внутри каждого пространства. Проверьте смысл групп по текстам. Время — один запуск без загрузки модели и передачи данных.";
        el("semanticView").hidden=false;
        el("representation").value="sb";
        experimentMap(sb);
    }catch(error){if(snapshot===report)note.textContent=error.message}
    finally{if(snapshot===report)el("compareModels").disabled=false}
}
el("compareModels").onclick=runComparison;
el("representation").onchange=()=>experimentMap(activeComparison[el("representation").value]);
function compareMorphology(){
    const sample=report.posts.length<=400?report.posts:Array.from({length:400},(_,i)=>
        report.posts[Math.floor(i*report.posts.length/400)]);
    const k=Number(el("fixedK").value);
    const results=el("morphRows");
    results.replaceChildren();
    const pairs=sample.filter(p=>typeof p.lemmas==="string");
    const original=topicVectors(pairs,false);
    const normalized=topicVectors(pairs,true);
    const shared=new Set(normalized.map(row=>row.index));
    const raw=original.filter(row=>shared.has(row.index));
    const rawIds=new Set(raw.map(row=>row.index));
    const reduced=normalized.filter(row=>rawIds.has(row.index));
    const note=el("morphNote");
    if(raw.length<=k){
        note.textContent="Для этого K недостаточно общих текстов. Расширьте период или загрузите данные через start.cmd.";
        return;
    }
    const rows=[raw,reduced].map((vectors,i)=>{
        const fit=fitRepresentation(pairs,vectors,k);
        const vocabulary=new Set();
        for(const row of vectors)for(const term of row.v.keys())vocabulary.add(term);
        return [i?"Леммы":"Исходные слова",vectors.length,fit.groups.length,vocabulary.size,
                fit.groups.length===k&&fit.score!==null?fit.score.toFixed(5):"—"];
    });
    tableRows("morphRows",rows);
    note.textContent="Одинаковые "+raw.length+" из "+sample.length+" постов. Учитываются первые 320 символов. Исключены тексты без лемм или с пустым вектором хотя бы в одном режиме. При недостижимом K силуэт пропущен.";
}
el("morphRun").onclick=compareMorphology;
el("fixedK").onchange=compareMorphology;
