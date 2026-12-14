// Сравниваем одинаковые фрагменты без вывода прогнозов контрольных постов.
async function benchmark() {
    const button = el("runBenchmark");
    button.disabled = true;
    const texts = realRows.filter(p => !p.holdout).slice(0, 100).map(p => p.lead);
    const results = [];
    const median = times => times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
    el("timings").replaceChildren();
    el("benchStatus").textContent = "Выполняется прогрев и пять замеров…";
    try {
        for (const [name, fn] of [
                ["Словарь", mood],
                ["TF-IDF + логрегрессия", linearPredict]
            ]) {
            texts.map(fn);
            const times = [];
            for (let i = 0; i < 5; i++) {
                const start = performance.now();
                for (let pass = 0; pass < 20; pass++) texts.map(fn);
                times.push((performance.now() - start) / 20);
            }
            results.push([name, median(times)]);
        }
        if (localMode) {
            const response = await fetch("/benchmark", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(texts)
            });
            if (!response.ok) throw Error("HTTP " + response.status);
            results.push(["RuBERT", (await response.json()).milliseconds]);
        }
        el("benchStatus").textContent = localMode ? "Замер завершён." : "Для замера RuBERT откройте start.cmd.";
    } catch (error) {
        el("benchStatus").textContent = "Замер RuBERT недоступен · " + error.message
    } finally {
        for (const [name, ms] of results) {
            const row = el("timings").insertRow();
            for (const value of [name, ms.toFixed(3), (ms / texts.length).toFixed(4)]) row.insertCell().textContent = value;
        }
        button.disabled = false;
    }
}
el("runBenchmark").onclick = benchmark;
