(() => {
    const panel = el("annotation"),
        dashboard = el("dashboard");
    const items=controlRows.filter(p=>p.holdout).sort((a,b)=>a.reviewOrder-b.reviewOrder);
    const key="telegram-monitor.grodno100.v1";
    const ids = new Set(items.map(p => p.source));
    const snapshot = JSON.stringify(items.map(p => [p.source, p.lead]));
    let hash = 2166136261;
    for (let i = 0; i < snapshot.length; i++) hash = Math.imul(hash ^ snapshot.charCodeAt(i), 16777619) >>> 0;
    const setId = "grodno100-" + hash.toString(16);
    let state = {
        setId,
        labels: {},
        index: 0,
        finished: false
    };
    const valid = v => v === -1 || v === 0 || v === 1;

    function validate(s) {
        if (!s || s.setId !== setId || !s.labels || typeof s.labels !== "object" || Array.isArray(s.labels) ||
            !Number.isInteger(s.index) || s.index < 0 || s.index >= items.length || typeof s.finished !== "boolean")
            throw Error("Файл не соответствует этой выборке.");
        const entries = Object.entries(s.labels);
        if (entries.some(([id, v]) => !ids.has(id) || !valid(v)) || (s.finished && entries.length !== items.length))
            throw Error("В файле есть некорректные оценки.");
        return {
            setId,
            labels: Object.fromEntries(entries),
            index: s.index,
            finished: s.finished
        };
    }

    function persist(silent=false) {
        try {
            localStorage.setItem(key, JSON.stringify(state));
            if(!silent)notifyUser("Разметка сохранена в браузере");
            el("saveInfo").textContent = "Сохранено в этом браузере. Для переноса используйте файл JSON."
        } catch {
            el("saveInfo").textContent = "Автосохранение недоступно. Скачайте файл оценок перед закрытием."
        }
    }
    const sets=["manual100","manualSecond"].map(id=>validate(JSON.parse(el(id).textContent)));
    const buttons=Array.from(el("passSwitch").children);
    function selectPass(i){
        state=sets[i];
        buttons.forEach((b,j)=>b.setAttribute("aria-pressed",i===j));
        el("saveInfo").textContent=buttons[i].textContent+" · 100 оценок";
        draw();
    }
    buttons.forEach((b,i)=>b.onclick=()=>selectPass(i));
    comparePasses(items,sets);
    const picker=el("errorMethod");
    for(const [name,field] of methods)picker.add(new Option(name,field));
    picker.value="bert";
    picker.onchange=()=>{el("cellPosts").replaceChildren();showMatrices();review()};
    el("simpleEval").before(el("passSwitch"));
    function simpleScores(){
        const box=el("simpleEval");box.replaceChildren();
        for(const [name,field] of [...methods].reverse().sort((a,b)=>items.filter(p=>state.labels[p.source]===p[b[1]]).length-items.filter(p=>state.labels[p.source]===p[a[1]]).length)){
            const n=items.filter(p=>state.labels[p.source]===p[field]).length;
            const row=document.createElement("div"),title=document.createElement("span"),score=document.createElement("b"),bar=document.createElement("i");
            title.textContent=name;score.textContent=n+" из 100";
            bar.style.setProperty("--score",n+"%");
            row.append(title,bar,score);box.append(row);
        }
    }
    function showMatrices() {
        const box = el("matrices");
        box.replaceChildren();
        const classes = [-1, 0, 1];
        for (const [name, field] of methods) {
            if(field!==picker.value)continue;
            const table = document.createElement("table");
            table.createCaption().textContent = name;
            const header = table.insertRow();
            for (const title of ["Вы ↓ / прогноз →", ...classes.map(label)]) {
                const th = document.createElement("th");
                th.textContent = title;
                header.append(th);
            }
            for (const actual of classes) {
                const row = table.insertRow();
                row.insertCell().textContent = label(actual);
                for (const predicted of classes) {
                    const examples = items.filter(p => state.labels[p.source] === actual && p[field] === predicted);
                    const cell = row.insertCell();
                    cell.style.background = actual === predicted ? "#dcefe5" : examples.length ? "#fbe8db" : "transparent";
                    if (!examples.length) {
                        cell.textContent = "0";
                        continue
                    }
                    const button = document.createElement("button");
                    button.textContent = examples.length;
                    button.onclick = () => {
                        const list = el("cellPosts");
                        list.replaceChildren();
                        const heading = document.createElement("h4");
                        heading.textContent = name + " · ваша оценка — " + label(actual) + ", прогноз — " + label(predicted);
                        list.append(heading);
                        for (const p of examples) {
                            const article = document.createElement("article");
                            article.textContent = p.lead;
                            list.append(article);
                        }
                        list.scrollIntoView({
                            block: "start"
                        });
                    };
                    cell.append(button);
                }
            }
            box.append(table);
        }
    }

    function review() {
        const list = el("review");
        list.replaceChildren();
        for (const p of items) {
            const mine = state.labels[p.source];
            if (el("onlyErrors").checked && mine === p[picker.value]) continue;
            const card = document.createElement("article"),
                body = document.createElement("p"),
                meta = document.createElement("strong"),
                link = document.createElement("a");
            meta.textContent = "Вы: " + label(mine) + " · " + describe(p);
            body.textContent = p.lead;
            link.textContent = "Оригинал";
            link.href = "https://t.me/" + p.source;
            link.target = "_blank";
            link.rel = "noopener";
            card.append(meta, body, link);
            list.append(card);
        }
        if (!list.children.length) list.textContent = "Все оценки совпали.";
    }

    function draw() {
        const n = Object.keys(state.labels).length;
        if (unlocked !== state.finished) {
            unlocked = state.finished;
            
            if (isDemo && rows.some(p => p.source)) el("real").onclick();
            else render();
        }
        el("progressText").textContent = buttons[sets.indexOf(state)].textContent+" · оценено " + n + " из " + items.length;
        el("progressBar").max=items.length;
        el("progressBar").value = n;
        const counts=new Map();
        for(const p of items)counts.set(p.channel,(counts.get(p.channel)||0)+1);
        el("channelSample").textContent=[...counts].sort().map(([name,n])=>"@"+name+" · "+n).join("   /   ");
        el("blindEditor").hidden = state.finished;
        el("humanResults").hidden = !state.finished;
        if (state.finished) {
            simpleScores();showStatistics(items,state.labels);
            el("cellPosts").replaceChildren();
            el("humanSupport").textContent = "Ваши оценки: " + [-1, 0, 1].map(c => label(c) + " — " + Object.values(state.labels).filter(v => v === c).length).join(" · ");
            const report = el("confidenceReport");
            report.replaceChildren();
            for (const [low, high] of [
                    [0, .5],
                    [.5, .7],
                    [.7, 1.01]
                ]) {
                const group = items.filter(p => p.confidence >= low && p.confidence < high);
                const line = document.createElement("p");
                const correct = group.filter(p => p.bert === state.labels[p.source]).length;
                line.textContent = (low === 0 ? "До 50%" : low === .5 ? "От 50 до 70%" : "От 70%") + " · совпадений " + correct + " из " + group.length + " · " + pct(correct, group.length);
                report.append(line);
            }
            showMatrices();
            review();
            return;
        }
        const p = items[state.index],
            value = state.labels[p.source];
        el("position").textContent = "Публикация " + (state.index + 1) + " из " + items.length;
        el("fragment").textContent = p.lead;
        el("selection").textContent = valid(value) ? "Ваша оценка: " + label(value) : "Оценка ещё не выбрана.";
        for (const b of el("choices").children) b.setAttribute("aria-pressed", String(Number(b.dataset.v) === value));
        el("prev").disabled = state.index === 0;
        el("next").disabled = state.index === items.length - 1;
        el("unanswered").disabled = n === items.length;
        el("finish").disabled = n !== items.length;
    }
    for (const b of el("choices").children) b.onclick = () => {
        state.labels[items[state.index].source] = Number(b.dataset.v);
        persist();
        draw();
    };

    function move(index) {
        state.index = index;
        persist(true);
        draw()
    }
    el("prev").onclick = () => move(state.index - 1);
    el("next").onclick = () => move(state.index + 1);
    el("unanswered").onclick = () => move(items.findIndex(p => !valid(state.labels[p.source])));
    el("finish").onclick = async () => {
        if (Object.keys(state.labels).length === items.length && await askGlass("Зафиксировать все 100 оценок и открыть прогнозы? После просмотра сравнения эта разметка будет доступна только для чтения.")) {
            state.finished = true;
            persist();
            draw()
        }
    };
    el("onlyErrors").onchange = review;
    el("saveLabels").onclick = () => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([JSON.stringify(state===sets[1]?JSON.parse(el("manualSecond").textContent):state, null, 2)], {
            type: "application/json"
        }));
        a.download = ["labels-100.json","labels-pass2.json","import.json"][sets.indexOf(state)];
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    el("restoreLabels").onchange = async e => {
        try {
            const s = validate(JSON.parse(await e.target.files[0].text()));
            if(!s.finished)throw Error("Для сравнения нужны 100 зафиксированных оценок.");
            sets[2]=s;
            buttons[2].hidden=false;
            selectPass(2);
        } catch (err) {
            el("saveInfo").textContent = "Не удалось восстановить оценки. " + err.message
        } finally {
            e.target.value = ""
        }
    };
    el("switchMode").onclick = () => {

        panel.hidden = !panel.hidden;
        dashboard.hidden = !panel.hidden;
        if (!dashboard.hidden) requestAnimationFrame(() => charts.forEach(chart => chart.resize()));
        el("switchMode").textContent = panel.hidden ? "К ручной разметке" : "Открыть мониторинг";
    };
    selectPass(1);
})();
