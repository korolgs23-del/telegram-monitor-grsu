// Строка матрицы — оценка человека, столбец — прогноз метода.
function classificationStats(sample, answers, field) {
    const matrix = new Uint32Array(9);
    for (const p of sample) matrix[3 * (answers[p.source] + 1) + p[field] + 1]++;
    const classes = [0,1,2].map(i => {
        const tp = matrix[4*i];
        const support = matrix[3*i]+matrix[3*i+1]+matrix[3*i+2];
        const predicted = matrix[i]+matrix[i+3]+matrix[i+6];
        return {
            support, precision: predicted ? tp/predicted : null,
            recall: support ? tp/support : null,
            f1: support+predicted ? 2*tp/(support+predicted) : 0
        };
    });
    const correct = matrix[0]+matrix[4]+matrix[8];
    return {correct, classes, accuracy:correct/sample.length,
            macro:classes.reduce((sum,c)=>sum+c.f1,0)/3};
}

// В каждом повторе сохраняем размер каждого канала и общие для методов посты.
function bootstrapScores(items, answers, repetitions=2000) {
    const strata=new Map();
    for(const item of items){
        if(!strata.has(item.channel))strata.set(item.channel,[]);
        strata.get(item.channel).push(item);
    }
    let seed=20261214;
    const scores=methods.map(()=>({accuracy:[],macro:[]}));
    const differences=[[],[],[]];
    const pairs=[[1,0],[2,0],[2,1]];
    for(let i=0;i<repetitions;i++){
        const sample=[];
        for(const group of strata.values()){
            for(let j=0;j<group.length;j++){
                seed=(Math.imul(seed,1664525)+1013904223)>>>0;
                sample.push(group[Math.floor(seed/4294967296*group.length)]);
            }
        }
        const values=methods.map(([,field],m)=>{
            const result=classificationStats(sample,answers,field);
            scores[m].accuracy.push(result.accuracy);
            scores[m].macro.push(result.macro);
            return result.macro;
        });
        pairs.forEach(([a,b],j)=>differences[j].push(values[a]-values[b]));
    }
    function interval(numbers){
        numbers.sort((a,b)=>a-b);
        return [.025,.975].map(q=>{
            const x=q*(numbers.length-1),lo=Math.floor(x);
            return numbers[lo]+(x-lo)*(numbers[Math.ceil(x)]-numbers[lo]);
        });
    }
    return {scores:scores.map(s=>({accuracy:interval(s.accuracy),macro:interval(s.macro)})),
            differences:differences.map(interval),pairs};
}
function showStatistics(items,answers){
    const fixed=x=>x==null?"—":x.toFixed(3);
    const range=bounds=>bounds.map(fixed).join(" … ");
    if(items.some(p=>methods.some(([,field])=>![-1,0,1].includes(p[field]))))throw Error("Отсутствуют прогнозы");
    const estimates=methods.map(([,field])=>classificationStats(items,answers,field));
    const boot=bootstrapScores(items,answers);
    tableRows("humanMetrics",methods.map(([name],i)=>{
        const stats=estimates[i];
        return [name,stats.correct+" / "+items.length,fixed(stats.accuracy),fixed(stats.macro),...stats.classes.map(c=>fixed(c.f1))];
    }));
    tableRows("bounds",methods.map(([name],i)=>[name,range(boot.scores[i].accuracy),range(boot.scores[i].macro)]));
    tableRows("pairDiff",boot.pairs.map(([a,b],i)=>{
        const [low,high]=boot.differences[i];
        return [methods[a][0]+" − "+methods[b][0],fixed(estimates[a].macro-estimates[b].macro),
            range([low,high]),low<=0&&high>=0?"Включает ноль":low>0?"Выше у первого":"Выше у второго"];
    }));
    tableRows("classStats",methods.flatMap(([name],i)=>estimates[i].classes.map((c,j)=>
        [name,label(j-1),c.support,fixed(c.precision),fixed(c.recall),fixed(c.f1)])));
}
