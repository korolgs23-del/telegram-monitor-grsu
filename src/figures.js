(()=>{
// Render labels and marks directly, without a network dependency or a DOM screenshot service.
function saveFigure(node,title,caption){
 const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
 node.getAnimations({subtree:true}).forEach(a=>{if(a.playState==="running")a.finish()});
 const rect=node.getBoundingClientRect(),width=Math.max(700,node.scrollWidth,rect.width);
 if(!rect.width||!rect.height)return;
 const scale=Math.min(2,8192/(rect.height+145),8192/(width+60));
 canvas.width=(width+60)*scale;canvas.height=(rect.height+145)*scale;
 ctx.scale(scale,scale);
 ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--back");
 ctx.fillRect(0,0,width+60,rect.height+145);
 ctx.fillStyle=Chart.defaults.color;ctx.font="bold 22px Segoe UI";
 ctx.fillText(title,30,36,width);
 ctx.font="15px Segoe UI";
 ctx.fillText("Телеметрия · "+el("periodHint").textContent+" · "+report.posts.length+" постов",30,63,width);
 ctx.fillText(caption,30,rect.height+118,width);
 ctx.translate(30+(width-rect.width)/2,82);
 if(node.tagName==="CANVAS")ctx.drawImage(node,0,0,rect.width,rect.height);
 else{
    for(const obj of node.querySelectorAll("*")){
        const r=obj.getBoundingClientRect(),style=getComputedStyle(obj);
        if(!r.width||!r.height)continue;
        ctx.globalAlpha=Number(style.opacity);
        if(obj.tagName==="I"||obj.matches("button[aria-pressed=true]")){
            ctx.fillStyle=node.id==="topicList"&&obj.tagName==="I"?getComputedStyle(document.body).getPropertyValue("--accent"):style.backgroundColor;
            ctx.beginPath();ctx.roundRect(r.left-rect.left,r.top-rect.top,r.width,r.height,4);ctx.fill();
        }
        for(const text of obj.childNodes){
            if(text.nodeType!==3||!text.textContent.trim())continue;
            const range=document.createRange();range.selectNodeContents(text);
            const box=range.getBoundingClientRect();
            ctx.font=style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
            ctx.fillStyle=style.color;ctx.textBaseline="middle";
            ctx.fillText(text.textContent.trim(),box.left-rect.left,box.top-rect.top+box.height/2,box.width);
        }
    }
 }
 canvas.toBlob(blob=>{
    if(!blob){notifyUser("Не удалось создать PNG");return}
    const link=document.createElement("a");
    link.download=title+".png";link.href=URL.createObjectURL(blob);link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),4000);notifyUser("PNG подготовлен");
 });
}
const rank=el("rank15");
new IntersectionObserver(([entry],observer)=>{
 if(entry.isIntersecting){
    rank.classList.add("seen15");
    observer.disconnect();
 }
}).observe(rank);
const notes={
 heat15:()=>el("hours15").textContent,
 timeline15:()=>el("ends15").innerText.replace(/\s+/g," — ")+" · ярким цветом выделен выбранный период",
 rank15:()=>"Число публикаций и доля в текущей выборке",
 cloud15:()=>"Частота слов по публикациям до фильтрации по слову",
 balance:()=>el("ringLegend").innerText.replace(/\s+/g," "),
 radar15:()=>selectedFeeling+" · доля постов в каждом канале, %",emotionChart:()=>selectedFeeling+" · доля постов в каждой неделе, %",
 tones:()=>[...el("toneMode").children].find(b=>b.getAttribute("aria-pressed")==="true").textContent,
 topicList:()=>"Распределение до фильтрации по теме"
};
for(const id of ["heat15","timeline15","cloud15","rank15","radar15","tones","balance","volume","emotionChart","pca","semanticMap","topicList"]){
 const node=el(id),fig=node.closest(".fig15"),box=node.closest("section");
 const button=document.createElement("button");
 button.className="png15";button.textContent="↓ PNG";button.title="Сохранить график в PNG";
 button.onclick=()=>saveFigure(node,fig?.querySelector("h3").textContent||(id==="pca"?"Карта публикаций":id==="semanticMap"?"Карта тематических групп":box.querySelector("h2").textContent),notes[id]?.()||"");
 if(fig)fig.prepend(button);
 else if(id==="semanticMap"||id==="pca")node.parentElement.before(button);
 else if(id==="balance")el("ringLegend").after(button);
 else if(id==="topicList")node.after(button);
 else node.parentElement.after(button);
 if(!fig)new MutationObserver(()=>button.hidden=node.parentElement.hidden).observe(node.parentElement,{attributes:true,attributeFilter:["hidden"]});
 button.hidden=node.parentElement.hidden;
}
})();
