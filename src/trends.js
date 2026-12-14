function spikes(weeks) {
    const results = [];
    for (const [week, current] of weeks) {
        if (current.n < 5) continue;
        let cursor = week;
        const history = [];
        for (let i = 0; i < 4; i++) {
            cursor = previousMonday(cursor);
            const earlier = weeks.get(cursor);
            if (earlier?.n >= 5) history.push(earlier.m[0] / earlier.n);
        }
        if (history.length !== 4) continue;
        const mean = history.reduce((s, x) => s + x, 0) / 4;
        const sd = Math.sqrt(history.reduce((s, x) => s + (x - mean) ** 2, 0) / 4);
        const rate = current.m[0] / current.n;
        results.push({
            week,
            mean,
            rate,
            z: sd > 1e-9 ? (rate - mean) / sd : null
        });
    }
    return results.sort((a, b) => b.week.localeCompare(a.week));
}

function displaySpikes(weeks) {
    const tested = spikes(weeks);
    const box = el("spikeList");
    box.replaceChildren();
    const available = tested.filter(r => r.z !== null);
    const flagged = available.filter(r => r.z >= 2);
    el("spikeInfo").textContent = !tested.length ? "Недостаточно данных. Нужны пять соседних недель минимум с пятью постами в каждой." :
        "Проверено недель: " + available.length + " · всплесков: " + flagged.length + " · без разброса в истории: " + (tested.length - available.length);
    for (const row of flagged) {
        const button = document.createElement("button");
        button.textContent = row.week + " · " + pct(row.mean, 1) + " → " + pct(row.rate, 1) + " · Z = " + row.z.toFixed(2);
        button.onclick = () => {
            el("compareWeek").value = row.week;
            el("compareWeek").dispatchEvent(new Event("change"));
            el("weekDetails").open = true;
            el("compareWeek").scrollIntoView({
                block: "center"
            });
        };
        box.append(button);
    }
}

const dataset = JSON.parse(document.getElementById("dataset").textContent);
const controlRows=JSON.parse(el("frozenControl").textContent).map(p=>({...p,channel:p.source.split("/")[0],linear:linearPredict(p.lead),mood:mood(p.lead)}));
const realRows = dataset.map(p => ({
    ...p,
    ...featureLookup[p.source],
    linear: linearPredict(p.lead),
    channel: p.source.split("/")[0],
    day: p.date,
    key: p.source,
    text: p.lead,
    topic: classify(p.lead),
    mood: mood(p.lead)
}));
let unlocked = false;
let rows = [],
    isDemo = true,
    limit = 30;

el("real").onclick = () => {
    rows = unlocked ? realRows : realRows.filter(p => !p.holdout);
    isDemo = true;
    limit = 30;
    el("method").options[0].disabled = false;
    el("method").value = "bert";
    for (const id of ["start", "end", "channel", "topic"]) el(id).value = "";
    el("status").textContent = "Гродно · 14.09–14.12.2026 · "+rows.length.toLocaleString("ru-RU")+" публикаций с текстом · 5 каналов";
    refresh()
};

function options(id, all, items) {
    const s = el(id),
        old = s.value;
    s.replaceChildren(new Option(all, ""), ...items.map(t => new Option(t, t)));
    if (items.includes(old)) s.value = old
}

function refresh() {
    keyword15="";
    for (const post of rows) post.linear ??= linearPredict(post.text);
    options("channel", "Все каналы", [...new Set(rows.map(p => p.channel))].sort());
    options("topic", "Все темы", [...Object.keys(profiles), "Прочее"]);
    render()
}
const pct = (n, total) => total ? Math.round(n / total * 100) + "%" : "—";

function previousMonday(week) {
    const date = new Date(week + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() - 7);
    return date.toISOString().slice(0, 10);
}
const stopTokens = new Set("доброе добрый становится стали было будет будут время этом этот которые также сегодня завтра всех можно чтобы после когда года более очень только уже".split(" "));

function phraseCounts(posts) {
    const counts = new Map();
    for (const post of posts) {
        const unique = new Set();
        for (const sentence of post.text.toLowerCase().replaceAll("ё", "е").split(/[^а-яa-z \t-]+/)) {
            const tokens = sentence.trim().split(/\s+/);
            for (let i = 1; i < tokens.length; i++) {
                const first = tokens[i - 1],
                    second = tokens[i];
                if (!/^[а-я]{4,}$/.test(first) || !/^[а-я]{4,}$/.test(second)) continue;
                if (stopTokens.has(first) || stopTokens.has(second)) continue;
                unique.add(first + " " + second);
            }
        }
        for (const phrase of unique) {
            if (!counts.has(phrase)) counts.set(phrase, []);
            counts.get(phrase).push(post);
        }
    }
    return counts;
}

function phraseTrends(left, right) {
    const box = el("phraseTrends");
    box.replaceChildren();
    if (!left.length || !right.length) {
        box.textContent = "Для анализа фраз нужны посты выбранной темы в обеих неделях.";
        return;
    }
    const earlier = phraseCounts(left),
        later = phraseCounts(right);
    const trends = [];
    for (const [phrase, posts] of later) {
        const before = earlier.get(phrase) || [];
        const growth = 100 * (posts.length / right.length - before.length / left.length);
        if (posts.length >= 2 && growth > 0) trends.push({
            phrase,
            posts,
            before,
            growth
        });
    }
    trends.sort((a, b) => b.growth - a.growth || b.posts.length - a.posts.length);
    if (!trends.length) box.textContent = "Повторяющихся фраз с ростом доли за этот период нет.";
    for (const {
            phrase,
            posts,
            before,
            growth
        }
        of trends.slice(0, 8)) {
        const group = document.createElement("details");
        const title = document.createElement("summary");
        title.textContent = phrase + " · " + before.length + "/" + left.length + " → " + posts.length + "/" + right.length + " · +" + growth.toFixed(1) + " п. п.";
        group.append(title);
        group.ontoggle = () => {
            if (!group.open || group.children.length > 1) return;
            for (const post of [...posts, ...before]) {
                const item = document.createElement("article");
                item.textContent = post.day + " · " + post.channel + " — " + post.text;
                group.append(item);
            }
        };
        box.append(group);
    }
}

function compareWeeks(base) {
    const groups = new Map();
    for (const post of base) {
        const week = monday(post.day);
        if (!groups.has(week)) groups.set(week, []);
        groups.get(week).push(post);
    }
    const picker = el("compareWeek"),
        previous = picker.value;
    const pairs = [...groups.keys()].filter(w => groups.has(previousMonday(w))).sort().reverse();
    picker.replaceChildren(...pairs.map(w => new Option(w, w)));
    if (pairs.includes(previous)) picker.value = previous;
    picker.disabled = !pairs.length;
    el("weekBody").hidden = !pairs.length;
    el("weekPosts").replaceChildren();
    el("weekDetails").open = false;
    if (!pairs.length) {
        el("weekNote").textContent = "Для сравнения нужны публикации в двух соседних календарных неделях. Попробуйте расширить период.";
        return;
    }
    const current = picker.value,
        prior = previousMonday(current);
    el("older").textContent = prior;
    el("newer").textContent = current;
    const [a, b] = [groups.get(prior), groups.get(current)];
    el("weekNote").textContent = "Начало недели — понедельник. В выборке " + a.length + " и " + b.length + " публикаций соответственно. Доли учитывают текущие фильтры канала и дат. При малом числе постов даже одна публикация заметно меняет результат.";
    const chosen = el("topic").value;
    const topics = chosen ? [chosen] : [...new Set([...a, ...b].map(p => p.topic))].sort();
    const table = el("changes");
    table.replaceChildren();

    function metric(name, n1, d1, n2, d2) {
        const display = (n, d) => d ? (100 * n / d).toFixed(1) + "% (" + n + "/" + d + ")" : "—";
        const delta = d1 && d2 ? 100 * (n2 / d2 - n1 / d1) : null;
        const change = delta === null ? "—" : (delta > 0 ? "+" : "") + delta.toFixed(1) + " п. п.";
        const tr = table.insertRow();
        for (const v of [name, display(n1, d1), display(n2, d2), change]) tr.insertCell().textContent = v;
    }
    for (const topic of topics) metric("Доля темы · " + topic, a.filter(p => p.topic === topic).length, a.length, b.filter(p => p.topic === topic).length, b.length);
    const included = p => !chosen || p.topic === chosen;
    const left = a.filter(included),
        right = b.filter(included);
    phraseTrends(left, right);
    for (const [name, field] of methods) {
        const la = left.filter(p => Number.isInteger(p[field])),
            lb = right.filter(p => Number.isInteger(p[field]));
        if (la.length || lb.length) metric("Негатив · " + name, la.filter(p => p[field] === -1).length, la.length, lb.filter(p => p[field] === -1).length, lb.length);
    }
    el("weekDetails").ontoggle = () => {
        if (!el("weekDetails").open || el("weekPosts").children.length) return;
        for (const group of [right, left]) {
            for (const p of [...group].sort((x, y) => y.day.localeCompare(x.day))) {
                const card = document.createElement("article"),
                    meta = document.createElement("strong"),
                    body = document.createElement("p");
                meta.textContent = [p.day, p.channel, p.topic, describe(p)].filter(Boolean).join(" · ");
                body.textContent = p.text;
                card.append(meta, body);
                if (p.source) {
                    const link = document.createElement("a");
                    link.href = "https://t.me/" + p.source;
                    link.target = "_blank";
                    link.rel = "noopener";
                    link.textContent = "Открыть пост";
                    card.append(link)
                }
                el("weekPosts").append(card);
            }
        }
        if (!left.length && !right.length) el("weekPosts").textContent = "За обе недели в этой теме нет постов.";
    };
}
el("compareWeek").onchange = render;
