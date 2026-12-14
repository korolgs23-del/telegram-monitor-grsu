const localMode = location.protocol === "http:" && location.hostname === "127.0.0.1";
async function requestArchive(batch) {
    const response = await fetch("/archive", batch ? {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(batch)
    } : {
        cache: "no-store"
    });
    if (!response.ok) throw Error("SQLite · HTTP " + response.status);
    const data = await response.json();
    return data.map(p => ({
        ...p,
        bert: p.bert ?? undefined,
        topic: classify(p.text),
        mood: mood(excerpt(p.text))
    }));
}
async function openArchive() {
    if (!localMode) return;
    for (const id of ["files", "real", "demo", "archive"]) el(id).disabled = true;
    try {
        const stored = await requestArchive();
        if (!stored.length) {
            el("storage").textContent = "SQLite · архив пуст";
            return
        }
        rows = stored;
        isDemo = false;
        limit = 30;
        for (const id of ["channel", "topic", "start", "end"]) el(id).value = "";
        const ready = stored.every(p => Number.isInteger(p.bert));
        el("method").options[0].disabled = !ready;
        el("method").value = ready ? "bert" : "dict";
        el("storage").textContent = "SQLite · публикаций в архиве: " + stored.length;
        el("status").textContent = "Личный архив" + (ready ? "" : " · для завершения анализа RuBERT повторите импорт");
        refresh();notifyUser("Архив загружен · "+stored.length);
    } catch (error) {
        el("storage").textContent = "Архив недоступен · " + error.message
    } finally {
        for (const id of ["files", "real", "demo", "archive"]) el(id).disabled = false
    }
}
el("archive").hidden = !localMode;
el("archive").onclick = openArchive;
