(()=>{
const nav=document.querySelector("nav"),tabs=[...nav.querySelectorAll("[data-page]")];
const paths={
 overview:"M3 19V5M3 19H21M6 14l4-5 4 3 6-7",
 emotions:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9v1m6-1v1",
 research:"M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
 feed:"M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4",
 sources:"M3 6a9 3 0 1 0 18 0 9 3 0 1 0-18 0v12a9 3 0 0 0 18 0V6M3 12a9 3 0 0 0 18 0",
 labels:"M4 13l5 5L20 6",
 present:"M3 4h18v13H3zM12 17v4m-5 0h10",
 close:"M6 6l12 12M6 18L18 6",
 expand:"M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
 export:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
 reset:"M4 10a8 8 0 1 1 1 7M4 4v6h6",
 moon:"M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12",
 sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"
};
function icon(key){
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox","0 0 24 24");
 svg.setAttribute("aria-hidden","true");
 svg.innerHTML='<path d="'+paths[key]+'"/>';
 svg.classList.add("outline");
 return svg;
}
function tool(key,title){
 const b=document.createElement("button");
 b.type="button";b.className="roundTool";b.title=title;b.setAttribute("aria-label",title);
 b.append(icon(key));return b;
}
document.body.insertAdjacentHTML("beforeend",'<div id="toast" role="status"></div><div id="glassTip" hidden></div><dialog id="largeChart" aria-labelledby="largeTitle"><h2 id="largeTitle"></h2></dialog>');
tabs.forEach(b=>b.prepend(icon(b.dataset.page)));
el("exportExcel").prepend(icon("export"));
el("resetAll").prepend(icon("reset"));
const themeButton=el("toggleTheme");
function themeIcon(){themeButton.prepend(icon(document.body.classList.contains("night")?"sun":"moon"))}
new MutationObserver(themeIcon).observe(themeButton,{attributes:true,attributeFilter:["title"]});
themeIcon();
const pill=document.createElement("i");
pill.id="tabPill";nav.prepend(pill);
function align(){
 const b=tabs.find(b=>b.getAttribute("aria-current")==="true");
 if(!b)return;
 Object.assign(pill.style,{width:b.offsetWidth+"px",height:b.offsetHeight+"px",transform:"translate("+b.offsetLeft+"px,"+b.offsetTop+"px)"});
}
const resize=new ResizeObserver(align);
[nav,...tabs].forEach(b=>resize.observe(b));
new MutationObserver(align).observe(nav,{attributes:true,subtree:true,attributeFilter:["aria-current"]});
function compact(){nav.classList.toggle("compact",scrollY>35)}
window.addEventListener("scroll",compact,{passive:true});compact();
const present=tool("present","Режим презентации");
present.id="present";
themeButton.after(present);
function presentation(on){
 document.body.classList.toggle("presenting",on);
 present.replaceChildren(icon(on?"close":"present"));
 present.title=on?"Выйти из презентации (Esc)":"Режим презентации";
 present.setAttribute("aria-label",present.title);
 present.setAttribute("aria-pressed",String(on));
 if(on)notifyUser("Режим презентации · Esc для выхода");
 window.scrollTo(0,0);
 align();
}
present.onclick=()=>presentation(!document.body.classList.contains("presenting"));
const dialog=el("largeChart"),close=tool("close","Закрыть график (Esc)");
dialog.append(close);close.onclick=()=>dialog.close();
document.addEventListener("keydown",e=>{
 if(e.key==="Escape"&&!dialog.open&&document.body.classList.contains("presenting"))presentation(false);
});
const marker=document.createComment("chart");
function zoom(node,title){
 el("largeTitle").textContent=title;
 node.before(marker);
 dialog.append(node);
 dialog.showModal();
 dialog.onclose=()=>{
    marker.replaceWith(node);
    el("glassTip").hidden=true;
    document.body.append(el("glassTip"));
 };
}
for(const id of ["radar15","tones","volume","balance","emotionChart","pca","semanticMap","topicList"]){
 const node=id==="topicList"?el(id):el(id).parentElement;
 const heading=node.closest("section").querySelector("h2");
 const title=()=>id==="semanticMap"?"Карта тематических групп":id==="pca"?"Карта публикаций · PCA":heading.textContent;
 const button=tool("expand","Развернуть график");
 button.onclick=()=>zoom(node,title());
 if(id==="semanticMap"||id==="pca")node.before(button);
 else if(id==="tones")el("toneMode").after(button);
 else heading.before(button);
 if(id==="topicList")node.addEventListener("click",()=>{if(dialog.open)dialog.close()},true);
}
document.addEventListener("scroll",()=>el("glassTip").hidden=true,true);
document.addEventListener("pointerover",e=>{
 if(e.target.tagName!=="CANVAS")el("glassTip").hidden=true;
});
if(matchMedia("(hover:hover) and (pointer:fine)").matches){
 let active;
 document.addEventListener("pointermove",e=>{
    if(reducedMotion.matches)return;
    const card=e.target.closest("#plots section,#dashboard>section,#kpis,#annotation");
    if(active!==card)active?.classList.remove("lit");
    active=card;
    if(!card)return;
    const r=card.getBoundingClientRect();
    card.style.setProperty("--shine",(e.clientX-r.left)+"px "+(e.clientY-r.top)+"px");
    card.classList.add("lit");
 });
 document.documentElement.addEventListener("pointerleave",()=>active?.classList.remove("lit"));
}
for(const id of ["summaryTotal","summaryChannels","positiveTotal","summaryNegative"]){
 const value=el(id);
 let frame,last=0;
 function count(){
    cancelAnimationFrame(frame);
    const end=value.textContent,m=end.match(/^(\d+)(%?)$/);
    if(!m||reducedMotion.matches||!value.offsetWidth){last=parseInt(end)||0;return}
    const start=last,stop=+m[1],time=performance.now();
    function step(now){
       const t=Math.min(1,Math.max(0,(now-time)/540));
       last=Math.round(start+(stop-start)*(1-(1-t)**3));
       value.firstChild.data=last+m[2];
       if(t<1)frame=requestAnimationFrame(step);
    }
    step(time);
 }
 new MutationObserver(count).observe(value,{childList:true});
 count();
}
})();
