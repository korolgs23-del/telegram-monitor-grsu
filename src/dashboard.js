let chartBase=[];
let pendingClusters=null;
el("clusterCount").onchange = render;

function updatePeriodHint(){
    const emotions=document.body.classList.contains("emotionView");
    el("periodHint").textContent=report?.posts?.length?(emotions?report.period:[report.period,report.method].join(" · ")):"Нет данных";
}
function render() {
    if(document.querySelector('nav [data-page="overview"][aria-current="true"]'))
        document.querySelector("header p").textContent=rows===realRows?"Гродно · 14 сентября — 14 декабря 2026":"Аналитика Telegram-каналов";
    const channel = el("channel").value,
        start = el("start").value,
        end = el("end").value;
    const withheld = new Set(unlocked ? [] : realRows.filter(p => p.holdout).map(p => p.lead));
    const hiddenIds=new Set(unlocked?[]:realRows.filter(p=>p.holdout).map(p=>p.source.toLowerCase()));
    const eligible = rows.filter(p => !hiddenIds.has(p.source?.toLowerCase()) && !withheld.has(excerpt(p.text)) && (!channel || channel === p.channel));
    const pool=eligible.filter(matchesKeyword);
    const base=pool.filter(p=>(!start || start <= p.day) && (!end || end >= p.day));
    el("compareWeek").onchange=()=>compareWeeks(base);
    compareWeeks(base);
    const {
        weeks,
        posts
    } = aggregate(base, el("topic").value);
    chartBase=base;
    updatePlots(weeks, posts, base);
    displaySpikes(weeks);
    drawEmotions(posts);
    el("lemmaStatus").textContent=el("lemmaMode").checked?"Фрагментов с леммами: "+posts.filter(p=>p.lemmas).length+" из "+posts.length+". Для остальных используются исходные слова.":"Используются исходные слова.";
    if (document.querySelector('[data-page="research"][aria-current="true"]')) displayClusters(posts);
    else pendingClusters=posts;
    summarize(posts,weeks);
    el("count").textContent = start && end && start > end ? "Начальная дата позже конечной." : "Публикаций в выборке: " + posts.length + " из " + base.length;
    el("weeks").replaceChildren();
    for (const [week, a] of [...weeks].sort(([x], [y]) => x.localeCompare(y))) {
        const tr = el("weeks").insertRow();
        for (const val of [week, pct(a.n, a.total), a.n + " / " + a.total, ...[2, 1, 0].map(i => pct(a.m[i], a.n))]) tr.insertCell().textContent = val;
        const bar = document.createElement("div");
        bar.className = "bar";
        const fill = document.createElement("i");
        fill.style.width = pct(a.n, a.total);
        bar.append(fill);
        tr.cells[1].append(bar)
    }
    updatePeriodHint();
    drawFeed();
    detailView(pool,posts);
    insights(eligible,posts);
}
function drawFeed(){
    const query=el("searchFeed").value.trim().toLowerCase();
    const posts=report.posts.filter(p=>!query||p.text.toLowerCase().includes(query));
    el("feedSize").textContent="Найдено "+posts.length+" из "+report.posts.length;
    el("posts").replaceChildren();
    posts.sort((a, b) => b.day.localeCompare(a.day));
    for (const p of posts.slice(0, limit)) {
        const card = document.createElement("article"),
            meta = document.createElement("div"),
            body = document.createElement("p");
        meta.className="postHeading";
        const channel=document.createElement("strong"),date=document.createElement("time");
        channel.textContent=p.channel;
        date.textContent=p.day;
        meta.append(channel);
        const tone=p[toneField()];
        if(Number.isInteger(tone)){
            const badge=document.createElement("span");
            badge.dataset.sentiment=tone;
            badge.textContent=label(tone);
            meta.append(badge);
        }
        for(const text of [p.topic,p.emotion].filter(Boolean)){
            const chip=document.createElement("span");
            chip.textContent=text;
            meta.append(chip);
        }
        meta.append(date);
        body.textContent=p.text;
        const predictions=document.createElement("div");
        predictions.className="predictions";
        for(const [name,field] of methods){
            if(!Number.isInteger(p[field]))continue;
            const chip=document.createElement("span");
            chip.dataset.tone=p[field];
            chip.textContent=name+" · "+label(p[field]);
            if(field==="bert"&&Number.isFinite(p.confidence))chip.textContent+=" · "+(100*p.confidence).toFixed(1)+"%";
            predictions.append(chip);
        }
        card.append(meta,body,predictions);
        const expand=document.createElement("button");
        expand.textContent="Разбор публикации →";
        expand.className="readPost";
        card.append(expand);
        card.onclick=e=>{if(!e.target.closest("a")&&!window.getSelection().toString())openPost(p)};
        if (p.source) {
            const a = document.createElement("a");
            a.href = "https://t.me/" + p.source;
            a.textContent = "Оригинал";
            a.target = "_blank";
            a.rel = "noopener";
            card.append(a)
        }
        el("posts").append(card)
    }
    if (!posts.length) emptyView(el("posts"),"Публикации не найдены");
    el("more").hidden = posts.length <= limit
}
for (const id of ["channel", "topic", "start", "end", "method"]) el(id).onchange = () => {
    limit = 30;
    render()
};
el("more").onclick = () => {
    limit += 30;
    drawFeed()
};
el("searchFeed").oninput=()=>{limit=30;drawFeed()};
el("demo").onclick = () => {
    el("method").value = "dict";
    el("method").options[0].disabled = true;
    rows = demoRows();
    isDemo = true;
    for (const id of ["start", "end", "channel", "topic"]) el(id).value = "";
    limit = 30;
    el("status").textContent = "Демонстрация · 12 вымышленных публикаций";
    refresh()
};
el("files").onchange = async e => {
    const input = e.target,
        files = [...input.files],
        errors = [];
    input.disabled = true;
    el("demo").disabled = true;
    el("real").disabled = true;
    el("archive").disabled = true;
    try {
        const merged = new Map((isDemo || localMode ? [] : rows).map(p => [p.key, p]));
        let added = false;
        for (const file of files) {
            try {
                const batch = parseExport(JSON.parse((await file.text()).replace(/^\uFEFF/, "")));
                if (!batch.length) throw Error("нет текстовых публикаций");
                for (const p of batch) merged.set(p.key, p);
                added = true
            } catch (err) {
                errors.push(file.name + " — " + err.message)
            }
        }
        if (added) {
            let updated = [...merged.values()];
            let enabled = false;
            if (localMode) {
                try {
                    const pending = updated.filter(p => !Number.isFinite(p.confidence));
                    for (let i = 0; i < pending.length; i += 64) {
                        const group = pending.slice(i, i + 64);
                        el("status").textContent = "RuBERT обрабатывает публикации: " + i + " / " + pending.length;
                        const resp = await fetch("/scores", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify(group.map(p => excerpt(p.text)))
                        });
                        if (!resp.ok) throw Error("ошибка локального сервера");
                        const predictions = await resp.json();
                        if (predictions.length !== group.length || !predictions.every(x => [-1, 0, 1].includes(x.bert) && Number.isFinite(x.confidence))) throw Error("некорректный ответ модели");
                        group.forEach((p, j) => Object.assign(p, predictions[j]));
                    }
                    enabled = true;
                } catch (err) {
                    errors.push("RuBERT: " + err.message)
                }
            } else {
                errors.push("Для применения RuBERT к своим постам откройте приложение через start.cmd")
            }
            if (localMode) {
                try {
                    updated = await requestArchive(updated);
                    enabled = updated.every(p => Number.isInteger(p.bert));
                    el("storage").textContent = "SQLite · публикаций в архиве: " + updated.length;
                } catch (error) {
                    errors.push("Изменения только в памяти вкладки. " + error.message);
                    el("storage").textContent = "Ошибка сохранения SQLite";
                }
            }
            for (const id of ["channel", "topic", "start", "end"]) el(id).value = "";
            el("method").options[0].disabled = !enabled;
            el("method").value = enabled ? "bert" : "dict";
            rows = updated;
            isDemo = false;
            limit = 30;
            refresh();notifyUser("Загружено публикаций · "+rows.length);
        }
        el("status").textContent = [isDemo ? "Демонстрационные данные" : "Загружено публикаций: " + rows.length, ...errors].join(" · ")
    } finally {
        input.value = "";
        input.disabled = false;
        el("demo").disabled = false;
        el("real").disabled = false;
        el("archive").disabled = false
    }
};

el("real").click();
openArchive();
