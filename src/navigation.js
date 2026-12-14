// Навигация разделяет аналитические экраны и слепую оценку.
const sections=Array.from(el("dashboard").children);
const pages={
    overview:["Активность и лексика","Сводка за период","Сравнение каналов","Всплески негатива","Динамика по неделям","Что изменилось за неделю"],
    emotions:["Эмоции каналов","Эмоции по неделям"],
    research:["Автоматические темы"],
    feed:["Публикации"],
    sources:["Импорт JSON и база данных","Telegram API"]
};
function selectPage(name){
    const annotation=name==="labels";
    document.body.classList.toggle("emotionView",name==="emotions");
    updatePeriodHint();
    const subtitles={
        overview:rows===realRows?"Гродно · 14 сентября — 14 декабря 2026":"Аналитика Telegram-каналов",emotions:"Распределение эмоций и динамика по неделям",
        research:"Группы похожих публикаций и ключевые слова",feed:"Тексты и прогнозы моделей",
        labels:"Сравнение трёх методов на 100 публикациях",sources:"Загрузка публикаций и подключение Telegram"
    };
    document.querySelector("header p").textContent=subtitles[name];
    el("dashboard").hidden=annotation;
    el("annotation").hidden=!annotation;
    document.querySelectorAll("nav button[data-page]").forEach(b=>{
        b.setAttribute("aria-current",String(b.dataset.page===name));
        if(b.dataset.page===name)el("pageName").textContent=b.textContent;
    });
    for(const section of sections){
        let visible=pages[name]?.includes(section.querySelector("h2")?.textContent);
        if(["plots","kpis","emptyCharts"].includes(section.id))visible=name==="overview";
        if(section.classList.contains("controls"))visible=!annotation&&name!=="sources";
        if(section.id==="researchLinks")visible=false;
        if(section.id==="methodInfo")visible=false;
        section.classList.toggle("offpage",!visible);
    }
    if(name==="research" && pendingClusters){
        displayClusters(pendingClusters);
        pendingClusters=null;
    }
    requestAnimationFrame(()=>{
        charts.forEach(c=>{
            c.resize();
            if(c.config.type==="line"&&c.canvas.offsetWidth&&!reducedMotion.matches)
                c.canvas.animate([{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)"}],{duration:540,easing:"ease-out"});
        });
    });
    window.scrollTo(0,0);
}
const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)");
function navigate(page){
    if(document.querySelector('nav [aria-current="true"]')?.dataset.page===page)return;
    selectPage(page);
    if(reducedMotion.matches)return;
    const target=page==="labels"?el("annotation"):el("dashboard");
    target.getAnimations().forEach(animation=>animation.cancel());
    target.animate([{opacity:0,transform:"translateY(9px)"},{opacity:1,transform:"translateY(0)"}],
        {duration:320,easing:"cubic-bezier(.2,.8,.2,1)"});
}
document.querySelectorAll("nav button[data-page]").forEach(b=>b.onclick=()=>navigate(b.dataset.page));
el("switchMode").onclick=()=>selectPage(el("dashboard").hidden?"overview":"labels");
function theme(dark){
    document.body.classList.toggle("night",dark);
    el("toggleTheme").textContent=dark?"Светлая тема":"Тёмная тема";
    el("toggleTheme").title=el("toggleTheme").textContent;
    Chart.defaults.color=dark?"#becfe6":"#435570";
    if(report)updatePlots(new Map(report.weeks),report.posts,chartBase);
    for(const chart of charts.values()){
        for(const axis of Object.values(chart.options.scales)){
            axis.ticks.color=Chart.defaults.color;
            axis.grid.color=dark?"#dce9ff22":"#274d7419";
        }
        chart.options.plugins.legend.labels.color=Chart.defaults.color;
        chart.update("none");
    }
}
el("toggleTheme").onclick=()=>{
    const dark=!document.body.classList.contains("night");
    if(document.startViewTransition && !reducedMotion.matches)document.startViewTransition(()=>theme(dark));
    else theme(dark);
    try{localStorage.setItem("monitor-theme",dark?"dark":"light")}catch{}
};
let dark=true;
try{dark=localStorage.getItem("monitor-theme")!=="light"}catch{}
theme(dark);
function currentTab(){
 const key=location.hash.slice(1);
 return key==="variants"?"research":Array.from(document.querySelectorAll("nav button[data-page]")).some(b=>b.dataset.page===key)?key:"overview";
}
selectPage(currentTab());
window.addEventListener("hashchange",()=>navigate(currentTab()));

if(localMode){
    let version=null;
    let syncing=false;
    const hint=el("syncHint");
    async function checkArchive(){
        if(syncing||el("files").disabled)return;
        syncing=true;
        try{
            const response=await fetch("/version",{cache:"no-store"});
            if(!response.ok)throw Error();
            const next=await response.text();
            if(version!==null&&next!==version){
                if(isDemo){
                    hint.textContent="Архив изменился. Нажмите «Мой архив», чтобы открыть новые данные.";
                    el("archive").textContent="Мой архив · обновлён";
                }else{
                    const previous=rows;
                    const stored=await requestArchive();
                    if(previous!==rows||el("files").disabled)return;
                    rows=stored;
                    el("storage").textContent="SQLite · публикаций в архиве: "+stored.length;
                    refresh();notifyUser("Архив обновлён · "+stored.length);
                }
            }
            if(version===null)hint.textContent="Проверка изменений SQLite каждые 30 секунд. Для просмотра выберите «Мой архив».";
            version=next;
        }catch{hint.textContent="Сервер недоступен. Повтор через 30 секунд."}
        finally{syncing=false}
    }
    setTimeout(checkArchive,2000);
    setInterval(checkArchive,30000);
}

for(const link of document.querySelectorAll("[data-jump]")){
    link.onclick=()=>el(link.dataset.jump).scrollIntoView({behavior:"smooth",block:"start"});
}

