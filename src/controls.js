(()=>{
const logo='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><defs><linearGradient id="tint14" x2="1" y2="1"><stop stop-color="#75dfef"/><stop offset="1" stop-color="#3864e8"/></linearGradient></defs><rect width="40" height="40" rx="13" fill="url(#tint14)"/><path d="M8 13Q20 5 32 13M20 11v19M12 19v6m16-6v6" stroke="white" fill="none" stroke-width="3.3" stroke-linecap="round"/></svg>';
document.querySelector("nav strong").insertAdjacentHTML("afterbegin",logo);
const favicon=document.createElement("link");
favicon.rel="icon";favicon.href="data:image/svg+xml,"+encodeURIComponent(logo);document.head.append(favicon);
document.title="Телеметрия · Мониторинг Telegram";
document.body.insertAdjacentHTML("beforeend",'<dialog class="frost" id="confirmGlass" aria-label="Подтверждение"><form method="dialog"><p></p><footer><button autofocus value="no">Отмена</button><button class="primary14" value="yes">Подтвердить</button></footer></form></dialog><dialog class="frost" id="calendar14" aria-label="Период"><div class="monthNav"><button aria-label="Предыдущий месяц">‹</button><strong></strong><button aria-label="Следующий месяц">›</button></div><div id="dates14"></div><p id="range14" aria-live="polite"></p><footer><button id="clear14">Сбросить</button><button id="cancel14">Отмена</button><button id="apply14" class="primary14">Применить</button></footer></dialog>');
const dialog=el("calendar14"),dateGrid=el("dates14");
let current,a,b,side;
const display=s=>s?s.split("-").reverse().join("."):"Любая дата";
const iso=d=>d.toISOString().slice(0,10);
function month(shift=0){
 current.setUTCMonth(current.getUTCMonth()+shift);
 dialog.querySelector("strong").textContent=current.toLocaleDateString("ru",{month:"long",year:"numeric",timeZone:"UTC"});
 dateGrid.replaceChildren();
 for(const title of ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"]){
    const s=document.createElement("small");s.textContent=title;dateGrid.append(s);
 }
 const d=new Date(current);
 for(let i=0;i<(current.getUTCDay()+6)%7;i++)dateGrid.append(document.createElement("span"));
 while(d.getUTCMonth()===current.getUTCMonth()){
    const v=iso(d),btn=document.createElement("button");
    btn.textContent=d.getUTCDate();
    btn.setAttribute("aria-label",display(v));
    btn.setAttribute("aria-pressed",String(v===a||v===b));
    if(a&&b&&v>a&&v<b)btn.className="between";
    btn.onclick=()=>{
        if(side==="start"){a=v;if(b<a)b="";side="end"}
        else {b=v;if(a>b)a="";side="start"}
        month();
        dateGrid.querySelector('[aria-label="'+display(v)+'"]').focus();
    };
    dateGrid.append(btn);d.setUTCDate(d.getUTCDate()+1);
 }
 el("range14").textContent="С "+(a?display(a):"начала")+" по "+(b?display(b):"конец")+(a&&b?"":" · "+(side==="start"?"Выберите начало":"Выберите конец"));
}
dialog.querySelector(".monthNav button").onclick=()=>month(-1);
dialog.querySelector(".monthNav button:last-child").onclick=()=>month(1);
el("clear14").onclick=()=>{a=b="";side="start";month()};
el("cancel14").onclick=()=>dialog.close();
el("apply14").onclick=()=>{
 el("start").value=a;el("end").value=b;dialog.close();limit=30;render();
};
for(const id of ["start","end"]){
 const input=el(id),btn=document.createElement("button");
 input.hidden=true;btn.className="date14";input.after(btn);
 btn.onclick=e=>{
    e.preventDefault();
    a=el("start").value;b=el("end").value;side=id;
    const anchor=input.value||a||b||report.posts.map(p=>p.day).sort().at(-1)||iso(new Date());
    current=new Date(anchor.slice(0,7)+"-01T00:00:00Z");
    month();dialog.showModal();
 };
}
function syncDates(){
 for(const id of ["start","end"])el(id).nextElementSibling.textContent=display(el(id).value);
}
syncDates();document.addEventListener("reportready",syncDates);
let server=null;
function status(){
 const host=el("health");host.replaceChildren();
 const modelReady=rows.length&&rows.every(p=>Number.isInteger(p.bert));
 const items=[
    ["Telegram",!server?"Сессия не проверена":server.session?"Файл сессии найден":"Нет файла сессии",false],
    ["SQLite",!server?localMode?"Нет ответа":"Нужен start.cmd":typeof server.sqlite==="number"?server.sqlite+" записей":server.sqlite==="empty"?"Архив не создан":"Ошибка чтения",typeof server?.sqlite==="number"],
    ["RuBERT",server?.model?"Модель загружена":modelReady?"Готовые прогнозы":"Модель недоступна",server?.model||modelReady],
    ["TF-IDF",typeof linearModel!=="undefined"?"Веса загружены":"Нет весов",typeof linearModel!=="undefined"]
 ];
 for(const [name,text,ok] of items){
    const tile=document.createElement("div");
    tile.innerHTML="<strong></strong><small></small>";
    tile.dataset.ready=!!ok;tile.firstChild.textContent=name;tile.lastChild.textContent=text;
    host.append(tile);
 }
 host.firstChild.title="Сборщик запускается отдельно. Наличие файла не подтверждает авторизацию.";
}
async function check(){
 if(localMode){
    try{
       const r=await fetch("/health",{cache:"no-store",signal:AbortSignal.timeout(6000)});
       server=r.ok?await r.json():null;
    }catch{server=null}
 }
 status();
}
check();document.addEventListener("reportready",status);
document.querySelector('[data-page="sources"]').addEventListener("click",check);
if(localMode)setInterval(check,30000);
})();
