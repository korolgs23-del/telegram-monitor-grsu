const charts = new Map();
let selectedTone=0;
function focusTone(index){
    selectedTone=index;
    const chart=charts.get("tones");
    Array.from(el("toneMode").children).forEach((button,i)=>{
        button.setAttribute("aria-pressed",String(index===i));
        if(i===3)return;
        chart.setDatasetVisibility(i,index===3||index===i);
        const line=chart.data.datasets[i];
        line.fill=index!==3;
        const gradient=chart.ctx.createLinearGradient(0,0,0,chart.height||260);
        gradient.addColorStop(0,line.borderColor+"55");
        gradient.addColorStop(1,line.borderColor+"02");
        line.backgroundColor=gradient;
    });
    chart.update("none");
    if(chart.width && !window.matchMedia("(prefers-reduced-motion: reduce)").matches){
        chart.canvas.getAnimations().forEach(a=>a.cancel());
        chart.canvas.animate([{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0 0% 0 0)"}],{duration:540,easing:"ease-out"});
    }
}
Array.from(el("toneMode").children).forEach((button,i)=>button.onclick=()=>focusTone(i));

function plot(id, type, labels, datasets, percent = false) {
    const canvas = el(id);
    charts.get(id)?.destroy();
    const options = {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: {
            mode: "index",
            intersect: false
        },
        plugins: {
            legend: {
                display: id!=="tones" && datasets.length > 1,
                position: "bottom",
                labels: {
                    usePointStyle: true,
                    boxWidth: 9,
                    padding: 16
                }
            }
        },
        scales: {
            x: {
                grid: {
                    display: false
                },
                ticks: {
                    maxRotation: 0,
                    callback:function(i){return this.getLabelForValue(i).slice(0,5)},
                    maxTicksLimit: 6
                }
            },
            y: {
                beginAtZero: true,
                max: percent ? 100 : undefined,
                grid: {
                    color: document.body.classList.contains("night")?"#dce9ff22":"#274d7419"
                },
                ticks: {
                    precision: 0,
                    callback: value => value + (percent ? "%" : "")
                }
            }
        }
    };
    if (percent) {
        options.plugins.tooltip = {
            callbacks: {
                label: ctx => ctx.dataset.label + " · " + ctx.raw + "%"
            }
        };
    }
    charts.set(id, new Chart(canvas, {
        type,
        data: {
            labels,
            datasets
        },
        options
    }));
}

function updatePlots(weeks, posts, base) {
    const series = [...weeks].sort(([a], [b]) => a.localeCompare(b));
    const labels = series.map(([date]) => date.split("-").reverse().join("."));
    const selected = el("topic").value;
    el("summaryTotal").textContent = posts.length;
    el("summaryChannels").textContent = new Set(posts.map(p => p.channel)).size;
    const negative = series.reduce((sum, [, w]) => sum + w.m[0], 0);
    el("summaryNegative").textContent = pct(negative, posts.length);
    el("plots").hidden = !posts.length;
    el("emptyCharts").hidden = !!posts.length;
    drawSummary(series,posts);
    if (!posts.length) return;
    const share = (n, d) => d ? Number((100 * n / d).toFixed(1)) : null;
    el("volumeTitle").textContent = selected ? "Доля темы по неделям" : "Публикации по неделям";
    plot("volume", "bar", labels, [{
        label: selected || "Публикации",
        backgroundColor: document.body.classList.contains("night")?"#5ad5c2":"#128173",
        borderRadius: 5,
        data: series.map(([, w]) => selected ? share(w.n, w.total) : w.n)
    }], !!selected);
    const tones = ["Негатив", "Нейтрально", "Позитив"].map((label, i) => {
        const color = (document.body.classList.contains("night")?["#ff958d","#82afff","#5ad5c2"]:["#bd5047","#3974d4","#128173"])[i];
        return {
            label,
            borderColor: color,
            backgroundColor: color,
            pointRadius: 3, pointHoverRadius: 6, cubicInterpolationMode:"monotone",
            borderWidth: 2.5,
            segment: {
                borderDash: ctx => previousMonday(series[ctx.p1DataIndex][0]) !== series[ctx.p0DataIndex][0] ? [4, 4] : undefined
            },
            data: series.map(([, w]) => share(w.m[i], w.n))
        };
    });
    plot("tones", "line", labels, tones.reverse(), true);
    focusTone(selectedTone);
    const counts = new Map();
    for (const post of base) counts.set(post.topic, (counts.get(post.topic) || 0) + 1);
    el("topicList").replaceChildren();
    for (const [name, n] of [...counts].sort((a, b) => b[1] - a[1])) {
        const button = document.createElement("button");
        button.className = "topicRow";
        button.setAttribute("aria-pressed", selected === name);
        const track = document.createElement("span"),
            fill = document.createElement("i");
        fill.style.width = 100 * n / base.length + "%";
        track.append(fill);
        button.append(name, track, n + " · " + pct(n, base.length));
        button.onclick = () => {
            el("topic").value = selected === name ? "" : name;
            limit = 30;
            render()
        };
        el("topicList").append(button);
    }
}

function drawSummary(series,posts){
    const values=[2,1,0].map(i=>series.reduce((n,[,w])=>n+w.m[i],0));
    const colors=document.body.classList.contains("night")?["#5ad5c2","#82afff","#ff958d"]:["#128173","#3974d4","#bd5047"];
    const names=["Позитив","Нейтрально","Негатив"];
    el("positiveTotal").textContent=pct(values[0],posts.length);
    el("ringTotal").textContent=posts.length;
    el("ringLegend").replaceChildren();
    names.forEach((name,i)=>{
        const row=document.createElement("div"),dot=document.createElement("i");
        dot.style.backgroundColor=colors[i];
        const count=document.createElement("b"),share=document.createElement("em");
        count.textContent=values[i];
        share.textContent=pct(values[i],posts.length);
        row.append(dot,name,count,share);
        el("ringLegend").append(row);
    });
    charts.get("balance")?.destroy();
    charts.set("balance",new Chart(el("balance"),{
        type:"doughnut",
        data:{labels:names,datasets:[{data:values,backgroundColor:colors,borderWidth:0,spacing:4,borderRadius:4,hoverOffset:10}]},
        options:{animation:false,layout:{padding:6},onHover:(event,hits,chart)=>{
            const i=hits[0]?.index;
            ringLabel(i===undefined?posts.length:values[i],i===undefined?"публикаций":names[i]+" · "+pct(values[i],posts.length));
        },cutout:"76%",plugins:{legend:{display:false}}}
    }));
    const channels=new Map();
    for(const post of posts){
        const week=monday(post.day);
        if(!channels.has(week))channels.set(week,new Set());
        channels.get(week).add(post.channel);
    }
    const metrics=[series.map(([,w])=>w.n),series.map(([week])=>channels.get(week)?.size||0),
        ...[2,0].map(i=>series.map(([,w])=>w.n?w.m[i]/w.n:null))];
    metrics.forEach((points,i)=>{
        const canvas=el("spark"+i),ctx=canvas.getContext("2d");
        const color=[colors[1],colors[1],colors[0],colors[2]][i];
        ctx.clearRect(0,0,200,70);
        const max=Math.max(...points,0.001);
        ctx.strokeStyle=color;ctx.lineWidth=4;ctx.lineJoin="round";
        const fill=ctx.createLinearGradient(0,0,0,70);
        fill.addColorStop(0,color+"42");fill.addColorStop(1,color+"00");
        ctx.beginPath();
        points.forEach((v,j)=>{
            if(v===null)return;
            const x=3+j*194/Math.max(1,points.length-1);
            ctx.lineTo(x,62-55*v/max);
        });
        ctx.stroke();
        ctx.lineTo(198,70);ctx.lineTo(3,70);ctx.fillStyle=fill;ctx.fill();
    });
}
el("resetAll").onclick=()=>{
    keyword15="";
    for(const id of ["start","end","topic","channel"])el(id).value="";
    el("searchFeed").value="";
    limit=30;
    render();
};
