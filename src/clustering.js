const ignored = new Set("этого которые который когда чтобы можно после также этом более будет было будут сегодня только всех если очень есть через своих других сообщает сообщили времени всего здесь года своей этих теперь около нашей время такие была может".split(" "));

function topicVectors(posts, useLemmas=el("lemmaMode").checked) {
    const frequency = new Map();
    const docs = posts.map(p => {
        const counts = new Map();
        for (const word of words(useLemmas && p.lemmas ? p.lemmas : excerpt(p.text))) {
            if (word.length < 4 || ignored.has(word) || !/[а-я]/.test(word)) continue;
            counts.set(word, (counts.get(word) || 0) + 1);
        }
        for (const word of counts.keys()) frequency.set(word, (frequency.get(word) || 0) + 1);
        return counts;
    });
    const vectors = [];
    docs.forEach((counts, index) => {
        const v = new Map();
        let size = 0;
        for (const [word, n] of counts) {
            const df = frequency.get(word);
            if (df < 2 || df > posts.length * .85) continue;
            const value = (1 + Math.log(n)) * (1 + Math.log((1 + posts.length) / (1 + df)));
            v.set(word, value);
            size += value * value;
        }
        if (size) {
            for (const [word, value] of v) v.set(word, value / Math.sqrt(size));
            vectors.push({
                v,
                index,
                group: -1
            });
        }
    });
    return vectors;
}

function clusters(posts, vectors, k) {
    for (const row of vectors) row.group = -1;
    if (!vectors.length) return [];

    function distance(v, center) {
        let dot = 0;
        for (const [term, x] of v) dot += x * (center.v.get(term) || 0);
        return 1 + center.size - 2 * dot;
    }
    let centers = [{
        v: vectors[0].v,
        size: 1
    }];
    while (centers.length < k) {
        let best = 1e-9,
            chosen;
        for (const row of vectors) {
            const nearest = Math.min(...centers.map(c => distance(row.v, c)));
            if (nearest > best) {
                best = nearest;
                chosen = row
            }
        }
        if (!chosen) break;
        centers.push({
            v: chosen.v,
            size: 1
        });
    }
    for (let iteration = 0; iteration < 30; iteration++) {
        let changed = false;
        const next = centers.map(() => ({
            v: new Map(),
            size: 0,
            items: []
        }));
        for (const row of vectors) {
            const distances = centers.map(c => distance(row.v, c));
            const group = distances.indexOf(Math.min(...distances));
            if (row.group !== group) changed = true;
            row.group = group;
            const center = next[group];
            center.items.push(posts[row.index]);
            for (const [term, x] of row.v) center.v.set(term, (center.v.get(term) || 0) + x);
        }
        for (const center of next) {
            for (const [term, total] of center.v) {
                const mean = total / center.items.length;
                center.v.set(term, mean);
                center.size += mean * mean;
            }
        }
        centers = next;
        if (!changed) break;
    }
    return centers.filter(c => c.items.length).sort((a, b) => b.items.length - a.items.length);
}
// Матрица скалярных произведений TF-IDF нужна и силуэту, и PCA.
function gramMatrix(vectors) {
    const matrix = vectors.map(() => new Float64Array(vectors.length));
    vectors.forEach(({
        v
    }, i) => {
        matrix[i][i] = 1;
        for (let j = 0; j < i; j++) {
            let dot = 0;
            for (const [term, x] of v) dot += x * (vectors[j].v.get(term) || 0);
            matrix[i][j] = matrix[j][i] = dot;
        }
    });
    return matrix;
}

function silhouette(matrix, labels) {
    const n = labels.length;
    const labelsSet = [...new Set(labels)];
    if (labelsSet.length < 2 || labelsSet.length >= n) return null;
    const counts = new Map(labelsSet.map(id => [id, 0]));
    for (const id of labels) counts.set(id, counts.get(id) + 1);
    let sum = 0;
    for (let i = 0; i < n; i++) {
        const own = labels[i];
        if (counts.get(own) === 1) continue; // Силуэт одиночного объекта равен нулю.
        const distances = new Float64Array(11);
        for (let j = 0; j < n; j++) {
            distances[labels[j]] += Math.sqrt(Math.max(0, 2 - 2 * matrix[i][j]));
        }
        const a = distances[own] / (counts.get(own) - 1);
        let b = Infinity;
        for (const id of labelsSet)
            if (id !== own) b = Math.min(b, distances[id] / counts.get(id));
        if (Math.max(a, b) > 0) sum += (b - a) / Math.max(a, b);
    }
    return sum / n;
}

function dotProduct(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
}
// PCA через собственные векторы центрированной матрицы Грама.
// Вычисляем только две оси степенным методом с ортогонализацией.
function projectPCA(gram) {
    const n = gram.length;
    const means = gram.map(row => row.reduce((a, b) => a + b, 0) / n);
    const overall = means.reduce((a, b) => a + b, 0) / n;
    const centered = gram.map((row, i) => row.map((v, j) => v - means[i] - means[j] + overall));
    const trace = centered.reduce((sum, row, i) => sum + row[i], 0);
    const axes = [];
    for (let axis = 0; axis < 2; axis++) {
        let direction = Float64Array.from(means, (_, i) => Math.sin((i + 1) * (axis + 1) * 1.71));
        let eigenvalue = 0;
        for (let iteration = 0; iteration < 180; iteration++) {
            const next = Float64Array.from(centered, row => dotProduct(row, direction));
            for (const previous of axes) {
                const overlap = dotProduct(next, previous.direction);
                for (let i = 0; i < n; i++) next[i] -= overlap * previous.direction[i];
            }
            const length = Math.sqrt(dotProduct(next, next));
            if (length < 1e-10) {
                direction.fill(0);
                eigenvalue = 0;
                break
            }
            for (let i = 0; i < n; i++) next[i] /= length;
            const change = 1 - dotProduct(next, direction);
            direction = next;
            eigenvalue = length;
            if (iteration > 1 && change < 1e-10) break;
        }
        axes.push({
            direction,
            variance: trace > 1e-9 ? 100 * eigenvalue / trace : 0,
            points: direction.map(x => x * Math.sqrt(eigenvalue))
        });
    }
    return axes;
}
const palette = ["#829cba","#70ad9d","#a8a0bd","#ce897f","#c1a06f","#799ca5","#a1ad82","#b98eab","#8691a3","#b48768"];

function drawMap(groups, axes, indices, chartId="pca", detailId="selectedPost") {
    const datasets = groups.map((group, i) => ({
        label: "Группа " + (i + 1),
        backgroundColor: palette[i],
        pointRadius: 5,
        pointHoverRadius: 8,
        data: group.items.map(post => {
            const index = indices.get(post);
            return {
                x: axes[0].points[index],
                y: axes[1].points[index],
                post
            };
        })
    }));

    function axisConfig(i) {
        return {
            title: {
                display: true,
                text: "PC" + (i + 1) + " · " + axes[i].variance.toFixed(1) + "% дисперсии"
            },
            grid: {
                color: "#eef0f6"
            }
        };
    }
    const chart = new Chart(el(chartId), {
        type: "scatter",
        data: {
            datasets
        },
        options: {
            maintainAspectRatio: false,
            animation: false,
            scales: {
                x: axisConfig(0),
                y: axisConfig(1)
            },
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        usePointStyle: true
                    }
                },
                tooltip: {
                    callbacks: {
                        label: ctx => [ctx.dataset.label, ctx.raw.post.channel, ...ctx.raw.post.text.replace(/\s+/g, " ").slice(0, 140).match(/.{1,32}/g)]
                    }
                }
            },
            onClick(event, hits) {
                if (!hits.length) return;
                const hit = hits[0],
                    post = datasets[hit.datasetIndex].data[hit.index].post;
                el(detailId).textContent = post.day + " · " + post.channel + " · " + post.text;
            }
        }
    });
    charts.set(chartId, chart);
}

function chooseClusters(allPosts) {
    // Ограничиваем квадратичные затраты, сохраняя представительство всего периода.
    const posts = allPosts.length <= 400 ? allPosts : Array.from({
        length: 400
    }, (_, i) => allPosts[Math.floor(i * allPosts.length / 400)]);
    const vectors = topicVectors(posts);
    const gram = gramMatrix(vectors);
    const requested = Number(el("clusterCount").value);
    const scores = [];
    let best = null,
        groups = [];
    const max = requested || Math.min(10, vectors.length - 1);
    for (let k = requested || 2; k <= max; k++) {
        const candidate = clusters(posts, vectors, k);
        const score = silhouette(gram, vectors.map(row => row.group));
        if (requested) groups = candidate;
        if (candidate.length !== k || score === null) continue;
        scores.push("K=" + k + " · " + score.toFixed(5));
        if (best === null || score > best) {
            best = score;
            groups = candidate
        }
    }
    if (!groups.length && vectors.length) groups = clusters(posts, vectors, Math.min(2, vectors.length));
    el("silhouette").textContent = best === null ? "Недостаточно разных текстов для оценки силуэта." : (requested ? "Ручной выбор" : "Максимум среди проверенных вариантов") + " · K=" + groups.length + " · силуэт " + best.toFixed(5);
    el("candidates").textContent = scores.join("   /   ");
    el("scope").textContent = "Для анализа взято " + posts.length + " из " + allPosts.length + " публикаций. Без общих терминов: " + (posts.length - vectors.length) + ".";
    charts.get("pca")?.destroy();
    charts.delete("pca");
    el("selectedPost").textContent = "";
    el("mapPanel").hidden = vectors.length < 2 || groups.length < 2;
    if (!el("mapPanel").hidden) drawMap(groups, projectPCA(gram), new Map(vectors.map((row, i) => [posts[row.index], i])));
    return groups;
}

function displayClusters(posts) {
    const box = el("clusterList");
    box.replaceChildren();
    const groups = chooseClusters(posts);
    for (const group of groups) {
        const details = document.createElement("details"),
            summary = document.createElement("summary");
        const terms = [...group.v].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([term]) => term);
        summary.style.borderLeft = "5px solid " + palette[groups.indexOf(group)];
        summary.style.paddingLeft = "10px";
        summary.textContent = "Группа " + (groups.indexOf(group) + 1) + " · " + terms.join(" · ") + "  (" + group.items.length + ")";
        details.append(summary);
        details.ontoggle = () => {
            if (!details.open || details.children.length > 1) return;
            for (const post of group.items) {
                const article = document.createElement("article");
                article.textContent = post.day + " · " + post.channel + " — " + post.text;
                details.append(article);
            }
        };
        box.append(details);
    }
}

