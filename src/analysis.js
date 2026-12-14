const profiles = {
 "Происшествия и ДТП":"дтп авария столкновение погиб пострадал пожар спасатели мчс уголовный кража водитель сбил пострадавший милиция мошенники",
 Транспорт:"автобус маршрут остановка проезд поезд транспорт билет движение автомобиль дорога троллейбус гаи парковка перекрытие граница",
 Экономика:"экономика бизнес цена цены рубль рублей зарплата деньги валюта товар налог банк предприятие торговля кредит инвестиции",
 "Политика и общество":"политика общество президент выборы депутат правительство заседание исполком власть закон встреча граждане решение",
 "ЖКХ и инфраструктура":"вода водоснабжение отопление труба ремонт коммунальный электричество водопровод жкх благоустройство строительство жилье отключение",
 "Культура и мероприятия":"театр выставка концерт музей спектакль фестиваль библиотека праздник сцена афиша экскурсия ярмарка кино музыка",
 Спорт:"спорт футбол хоккей матч команда чемпионат соревнование турнир победа стадион тренер медаль неман",
 Здравоохранение:"врач медицина больница здоровье поликлиника лечение пациент заболевание инфекция операция профилактика вакцина",
 Образование:"школа ученик учитель школьник студент университет колледж обучение образование экзамен педагог абитуриент гимназия"
};
const words = s => (s.toLowerCase().replaceAll("ё", "е").match(/[а-яa-z]+/g) || []);
const stem = w => w.slice(0, 5);

function vector(s) {
    const v = new Map();
    for (const w of words(s).map(stem)) v.set(w, (v.get(w) || 0) + 1);
    return v
}
const norm = v => Math.sqrt([...v.values()].reduce((s, n) => s + n * n, 0));
const refs = Object.entries(profiles).map(([name, s]) => [name, vector(s)]);

function classify(s) {
    const v = vector(s),
        length = norm(v);
    let best = 0,
        topic = "Прочее";
    for (const [name, r] of refs) {
        let dot = 0;
        for (const [w, n] of r) dot += n * (v.get(w) || 0);
        const score = length ? dot / (length * norm(r)) : 0;
        if (score > best) {
            best = score;
            topic = name
        } else if (score === best) topic = "Прочее"
    }
    return topic
}
const positive = new Set(words("отлично удобно радует прекрасно понравилось благодарность улучшение успешно довольны").map(stem));
const negative = new Set(words("плохо жалоба задержка отменили недовольны ужасный проблема возмущение сбой авария").map(stem));

function mood(s) {
    let value = 0;
    const tokens = words(s);
    tokens.forEach((w, i) => {
        const k = stem(w);
        value += (Number(positive.has(k)) - Number(negative.has(k))) * (tokens[i - 1] === "не" ? -1 : 1)
    });
    return Math.sign(value)
}
const excerpt = text => Array.from(text).slice(0, 320).join("").trim();

function parseExport(data) {
    if (!Array.isArray(data.messages) || typeof data.name !== "string") throw Error("нужен экспорт истории одного канала");
    return data.messages.flatMap(m => {
        if (m.type !== "message") return [];
        const text = (Array.isArray(m.text) ? m.text.map(x => typeof x === "string" ? x : x?.text || "").join("") : String(m.text || "")).trim();
        const day = String(m.date).slice(0, 10);
        if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || m.id == null) return [];
        return [{
            key: JSON.stringify([String(data.id ?? data.name), String(m.id)]),
            source: /^[A-Za-z0-9_]+$/.test(data.username ?? "") && Number.isSafeInteger(m.id) ? data.username + "/" + m.id : undefined,
            channel: data.name,
            day,
            published: m.date_unixtime && Number.isFinite(new Date(Number(m.date_unixtime)*1000).getTime()) ?
                new Date(Number(m.date_unixtime)*1000).toISOString() : String(m.date),
            text,
            topic: classify(text),
            mood: mood(excerpt(text))
        }]
    })
}
const samples = ["Автобус меняет маршрут с понедельника.", "Музей открыл выставку. Посетители довольны.", "В сквере установили фонари.", "Авария на водопроводе, поступают жалобы.", "Новый трамвай ходит часто, это удобно.", "На остановке снова задержка автобуса.", "Концерт перенесли на пятницу.", "Парк после ремонта радует жителей.", "Проезд подорожал, пассажиры недовольны.", "Билет на автобус теперь удобно покупать онлайн.", "В театре состоялся спектакль.", "Отопление включат в четверг."];

function demoRows() {
    return samples.flatMap((text, i) => parseExport({
        id: i % 2,
        name: ["Город сегодня", "Районные новости"][i % 2],
        messages: [{
            id: i,
            type: "message",
            text,
            date: "2026-11-" + String(2 + i * 2).padStart(2, "0")
        }]
    }))
}

function monday(day) {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
    return d.toISOString().slice(0, 10)
}

function aggregate(base, topic) {
    const weeks = new Map(),
        posts = [];
    for (const p of base) {
        const w = monday(p.day);
        if (!weeks.has(w)) weeks.set(w, {
            total: 0,
            n: 0,
            m: [0, 0, 0]
        });
        const a = weeks.get(w);
        a.total++;
        if (!topic || topic === p.topic) {
            a.n++;
            a.m[(p[el("method").value === "dict" ? "mood" : el("method").value]) + 1]++;
            posts.push(p)
        }
    }
    return {
        weeks,
        posts
    }
}
const el = id => document.getElementById(id);
const label = n => ["негатив", "нейтрально", "позитив"][n + 1];
const linearModel = JSON.parse(el("linearModel").textContent);

function linearPredict(text) {
    const counts = new Map();
    for (const token of words(excerpt(text))) {
        if (Object.hasOwn(linearModel.terms, token)) counts.set(token, (counts.get(token) || 0) + 1);
    }
    const scores = linearModel.bias.slice();
    let squared = 0;
    for (const [token, count] of counts) {
        const [idf, ...coefficients] = linearModel.terms[token];
        const weight = count * idf;
        squared += weight * weight;
        for (let j = 0; j < 3; j++) scores[j] += weight * coefficients[j];
    }
    const scale = Math.sqrt(squared) || 1;
    const logits = scores.map((value, i) => linearModel.bias[i] + (value - linearModel.bias[i]) / scale);
    return logits.indexOf(Math.max(...logits)) - 1;
}
const methods = [
    ["Словарь", "mood"],
    ["TF-IDF + логрегрессия", "linear"],
    ["RuBERT", "bert"]
];

function describe(p) {
    const results = methods.filter(([, field]) => Number.isInteger(p[field])).map(([name, field]) => name + " · " + label(p[field]));
    if (Number.isFinite(p.confidence)) results.push("Уверенность RuBERT " + (100 * p.confidence).toFixed(1) + "%");
    return results.join("  /  ");
}
