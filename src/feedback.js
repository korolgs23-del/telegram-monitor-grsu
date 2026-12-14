function notifyUser(message){
    const toast=document.getElementById("toast");
    if(!toast)return;
    toast.textContent=message;
    toast.classList.add("shown");
    clearTimeout(notifyUser.timer);
    notifyUser.timer=setTimeout(()=>toast.classList.remove("shown"),2600);
}

Chart.defaults.plugins.tooltip.enabled=false;
Chart.defaults.plugins.tooltip.external=({chart,tooltip:t})=>{
    const tip=document.getElementById("glassTip");
    if(!tip)return;
    if(!t.opacity){tip.hidden=true;return}
    const host=document.querySelector("#largeChart[open]")||document.body;
    if(tip.parentNode!==host)host.append(tip);
    const rect=chart.canvas.getBoundingClientRect();
    tip.textContent=[...t.title||[],...t.body.flatMap(row=>[...row.before,...row.lines,...row.after]),...t.footer||[]].join("\n");
    tip.hidden=false;
    const x=rect.left+t.caretX,y=rect.top+t.caretY;
    tip.style.left=Math.max(8,Math.min(x+15,innerWidth-tip.offsetWidth-10))+"px";
    tip.style.top=Math.max(8,Math.min(y+15,innerHeight-tip.offsetHeight-10))+"px";
};
