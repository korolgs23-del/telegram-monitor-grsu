async function makeWorkbook(data,experiment,comparison){
    const book=new ExcelJS.Workbook();
    function sheet(name,headers,widths,records,percent=[]){
        const tab=book.addWorksheet(name,{views:[{state:"frozen",ySplit:1}]});
        tab.columns=widths.map((width,i)=>({header:headers[i],width}));
        tab.addRows(records);
        tab.autoFilter={from:{row:1,column:1},to:{row:records.length+1,column:headers.length}};
        tab.eachRow((row,index)=>{
            row.height=index===1?32:24;
            row.eachCell((cell,column)=>{
                cell.alignment={vertical:"middle",wrapText:index===1};
                cell.font={name:"Calibri",size:11,bold:index===1,color:{argb:index===1?"FFFFFFFF":"FF18223E"}};
                cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:index===1?"FF42378E":index%2?"FFF1F2FA":"FFFFFFFF"}};
                if(index>1&&percent.includes(column))cell.numFmt="0.0%";
            });
        });
        return tab;
    }
    if(comparison){
        const {names,scores,rows}=comparison;
        const methods=sheet("Сравнение",["Метод","Accuracy I","Accuracy II","Разница, п. п.","Macro-F1 I","Macro-F1 II"],[42,16,16,18,16,16],
            scores.map(([u,v],i)=>[names[i]||"Всегда нейтрально",u.accuracy,v.accuracy,v.correct-u.correct,u.macro,v.macro]),[2,3]);
        for(const i of [5,6])methods.getColumn(i).numFmt="0.0000";
        const posts=sheet("Оценки",["Источник","Проход I","Проход II","Изменена","Группа",...names,"Фрагмент"],[48,19,19,16,14,...names.map(n=>Math.max(19,n.length+4)),88],
            rows.map(r=>["https://t.me/"+r.source,label(r.x),label(r.y),r.x===r.y?"Нет":"Да",r.x===r.pred[2]?55:45,...r.pred.slice(0,-1).map(v=>label(v)),r.lead]));
        posts.eachRow((row,i)=>{if(i>1){row.height=104;row.getCell(18).alignment={wrapText:true,vertical:"middle"}}});
        sheet("Методика",["Параметр","Описание"],[32,110],[
            ["Объект","100 фрагментов из пяти Telegram-каналов Гродно. Один разметчик, два прохода."],
            ["Группа 45","Сначала повторно оценены 45 расхождений с исходным RuBERT."],
            ["Группа 55","Затем повторно оценены 55 совпадений. В обеих группах прогнозы и старые ответы скрыты."],
            ["Интерпретация","Прогнозы зафиксированы. Разница показывает зависимость метрик от разметки."],
            ["Macro-F1","Среднее F1 негативного, нейтрального и позитивного классов с равными весами."]]);
        return book.xlsx.writeBuffer();
    }
    const summary=sheet("Сводка",["Показатель","Значение"],[26,88],[
        ["Метод тональности",data.method],["Публикации",data.posts.length],["Каналы",data.channels.length],
        ...data.lines.map(line=>["Наблюдение",line]),["Темы",experiment?"Результаты на листе «Кластеризация»":"Сравнение моделей не запускалось"]
    ]);
    summary.eachRow((row,i)=>{if(i>1){row.height=42;row.getCell(2).alignment={wrapText:true,vertical:"middle"}}});
    sheet("Каналы",["Канал","Посты","Ведущая тема","Доля темы","Негатив","Нейтрально","Позитив"],[32,12,25,17,16,17,16],data.channels,[4,5,6,7]);
    sheet("Недели",["Понедельник","Все посты","В выборке","Доля выборки","Негатив","Нейтрально","Позитив"],[20,16,16,18,16,17,16],
        data.weeks.map(([day,w])=>[day,w.total,w.n,w.n/w.total,...w.m.map(n=>w.n?n/w.n:null)]),[4,5,6,7]);
    if(experiment)sheet("Кластеризация",["Метод","Тексты","K","Силуэт","Векторы, мс","Группировка и силуэт, мс"],[26,14,10,20,22,28],experiment.results);
    const posts=sheet("Публикации",["Дата","Канал","Тема","Словарь","Регрессия","RuBERT","Уверенность","TF-IDF · группа","SBERT · группа","Текст","Источник","Эмоция"],[16,28,22,17,17,17,17,18,18,85,40,20],
        data.posts.map(p=>[p.day,p.channel,p.topic,label(p.mood),label(p.linear),label(p.bert)||null,p.confidence??null,...(experiment?.assignments.get(p)||[null,null]),p.text.slice(0,32767),p.source?"https://t.me/"+p.source:"",p.emotion||""]),[7]);
    posts.eachRow((row,i)=>{if(i>1){row.height=82;row.getCell(10).alignment={wrapText:true,vertical:"top"}}});
    return book.xlsx.writeBuffer();
}
el("exportExcel").onclick=async()=>{
    const button=el("exportExcel");
    button.disabled=true;
    try{
        const bytes=await makeWorkbook(report,activeComparison);
        const link=document.createElement("a");
        link.href=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
        link.download="Мониторинг Telegram.xlsx";
        link.click();notifyUser("Файл Excel подготовлен");
        setTimeout(()=>URL.revokeObjectURL(link.href),3000);
        el("excelMessage").textContent="Файл подготовлен.";
    }catch(error){notifyUser("Не удалось создать файл Excel");el("excelMessage").textContent="Ошибка экспорта: "+error.message}
    finally{button.disabled=!report.posts.length}
};
