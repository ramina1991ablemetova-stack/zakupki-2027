'use strict';

const reminders = [
  'Внимательно проверяйте суммы договоров и корректность заполнения данных.',
  'Указывайте суммы без НДС.',
  'Сверяйте плановые и фактические показатели.',
  'Контролируйте остаток по договору перед внесением оплаты.',
  'Проверяйте соответствие данных сетевого графика утверждённому бюджету.'
];
let tipIndex = 0;

// Показывает приветствие по местному времени и случайное рабочее напоминание.
function showGreeting() {
  const hour = new Date().getHours();
  let greeting;

  if (hour < 12) {
    greeting = 'Доброе утро';
  } else if (hour < 18) {
    greeting = 'Добрый день';
  } else {
    greeting = 'Добрый вечер';
  }

  tipIndex = Math.floor(Math.random() * reminders.length);

  document.querySelector('#greeting').textContent = greeting;
  document.querySelector('#work-reminder').textContent = reminders[tipIndex];
}

// Показывает следующий совет и возвращается к первому после последнего.
function showNextTip() {
  tipIndex += 1;
  if (tipIndex >= reminders.length) {
    tipIndex = 0;
  }
  document.querySelector('#work-reminder').textContent = reminders[tipIndex];
}

document.querySelector('#next-tip').addEventListener("click", showNextTip);
showGreeting();

const storageKey='procurement-schedule-v1';
const columns=[['name','Наименование закупки'],['contractNumber','Номер договора'],['supplier','Поставщик / примечание'],['owner','Ответственный'],['contractAmount','Сумма договора, ₸ без НДС'],['deviation','Отклонение от суммы договора, ₸'],['material','Материал SAP'],['category','Вид затрат'],['status','Статус закупки']];
const sections={priority:'Первоочередные закупки',regular:'Непервоочередные закупки'};
const months=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const monthKeys=months.flatMap((_,i)=>[`plan${i}`,`fact${i}`]);
const message=document.querySelector('#message');
// Упаковывает XML-файлы книги XLSX в ZIP-архив без сжатия.
function zipFiles(files){
  const encoder=new TextEncoder(),parts=[],central=[];let offset=0;
  // Заполняет буфер заданного размера через DataView.
  function bytes(size,write){const a=new Uint8Array(size);write(new DataView(a.buffer));return a;}
  // Вычисляет контрольную сумму CRC-32 для массива байтов.
  function crc32(data){let crc=0xffffffff;for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
  for(const [name,content] of Object.entries(files)){
    const n=encoder.encode(name),data=encoder.encode(content),crc=crc32(data);
    const local=bytes(30,v=>{v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);});
    const entry=bytes(46,v=>{v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);});
    parts.push(local,n,data);central.push(entry,n);offset+=local.length+n.length+data.length;
  }
  const size=central.reduce((sum,p)=>sum+p.length,0),end=bytes(22,v=>{v.setUint32(0,0x06054b50,true);v.setUint16(8,Object.keys(files).length,true);v.setUint16(10,Object.keys(files).length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);});
  return new Blob([...parts,...central,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
// Формирует книгу Excel из сохранённых закупок.
function makeWorkbook(saved){
  // Удаляет недопустимые символы и экранирует текст для XML.
  const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  // Создаёт XML-разметку текстовой ячейки Excel.
  const text=(s,style=2)=>`<c s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(s)}</t></is></c>`;
  // Создаёт числовую ячейку Excel с заданным числом десятичных знаков.
  const numericCell=(value,style,places)=>{
    if(value===undefined||value==='')return `<c s="${style}"/>`;
    const number=BigInt(value);
    const absolute=number<0n?-number:number;
    const scale=10n**BigInt(places);
    const decimals=(absolute%scale).toString().padStart(places,'0');
    return `<c s="${style}"><v>${number<0n?'-':''}${absolute/scale}.${decimals}</v></c>`;
  };
  // Создаёт денежную ячейку Excel из суммы в тиынах.
  const money=(value,banded)=>numericCell(value,banded?7:1,2);
  // Создаёт процентную ячейку Excel, записывая процент как долю единицы.
  const percentage=(numerator,denominator,banded)=>{
    const style=banded?10:9;
    const rounded=percentHundredths(numerator,denominator);
    // Excel percentage cells store a fraction, so 25.00% is stored as 0.2500.
    return rounded===null?text('—',style):numericCell(rounded,style,4);
  };
  // Формирует ячейки годовых итогов и освоения договора.
  const annualCells=({totalPlan,totalFact,balance,contractAmount},banded)=>[
    money(totalPlan,banded),
    money(totalFact,banded),
    balance===null?text('—',banded?7:1):money(balance,banded),
    percentage(totalFact,contractAmount,banded)
  ];
  // Преобразует индекс столбца в буквенное обозначение Excel.
  const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
  const monthHeadings=['План','Факт','Отклонение, ₸','Отклонение, %'];
  const annualHeadings=['Итого план','Итого факт','Остаток по договору','Освоение договора, %'];
  const monthlyColumnCount=columns.length+months.length*monthHeadings.length;
  const columnCount=monthlyColumnCount+annualHeadings.length;
  const lastColumn=col(columnCount-1);
  // Создаёт строку Excel с заголовком и пустыми ячейками для объединения.
  const mergedRow=(title,style)=>[text(title,style),...Array(columnCount-1).fill(text('',style))];
  const merges=[`A1:${lastColumn}1`,...columns.map((_,i)=>`${col(i)}2:${col(i)}3`)];
  const header=columns.map(([,label])=>text(label,3));
  months.forEach((month,i)=>{
    const start=columns.length+i*monthHeadings.length;
    header.push(text(month,3),...Array(monthHeadings.length-1).fill(text('',3)));
    merges.push(`${col(start)}2:${col(start+monthHeadings.length-1)}2`);
  });
  header.push(text('Итого за 2027 год',3),...Array(annualHeadings.length-1).fill(text('',3)));
  merges.push(`${col(monthlyColumnCount)}2:${lastColumn}2`);
  const subheader=columns.map(()=>text('',3)).concat(
    months.flatMap(()=>monthHeadings.map(label=>text(label,6))),annualHeadings.map(label=>text(label,6))
  );
  const lines=[mergedRow('Сетевой график закупок — 2027',5),header,subheader],heights=[48,36,32];
  for(const [section,title] of Object.entries(sections)){
    const rowNumber=lines.length+1,categoryStyle=section==='priority'?4:6;
    lines.push(mergedRow(title,categoryStyle));heights.push(26);merges.push(`A${rowNumber}:${lastColumn}${rowNumber}`);
    const purchases=saved.filter(row=>(row.section||'priority')===section);
    purchases.forEach((row,index)=>{
      const banded=index%2===1;
      const cells=columns.map(([key])=>key==='contractAmount'||key==='deviation'?money(row[key],banded):text(row[key]||'',banded?8:2));
      months.forEach((_,month)=>{
        const planKey=`plan${month}`,factKey=`fact${month}`;
        const difference=calculated(row,`diff${month}`);
        cells.push(money(row[planKey],banded),money(row[factKey],banded),money(difference,banded),
          percentage(difference,amount(row,planKey),banded));
      });
      cells.push(...annualCells({
        totalPlan:calculated(row,'totalPlan'),
        totalFact:calculated(row,'totalFact'),
        balance:calculated(row,'balance'),
        contractAmount:amount(row,'contractAmount')
      },banded));
      lines.push(cells);
      const widths=[28,20,24,24,22,22,20,20,20];
      const wrapped=columns.reduce((max,[key],i)=>Math.max(max,String(row[key]||'').split(/\r\n|\r|\n/).reduce((sum,part)=>sum+Math.max(1,Math.ceil([...part].length/(widths[i]-2))),0)),1);
      heights.push(Math.min(409,Math.max(24,wrapped*16+8)));
    });
    const totals=summarizeSection(purchases);
    const sectionCells=columns.map(([key],index)=>{
      if(index===0)return text('Итого по разделу',6);
      if(key==='contractAmount'||key==='deviation')return money(totals[key],true);
      return text('',8);
    });
    for(const {plan,fact,difference} of totals.months){
      sectionCells.push(money(plan,true),money(fact,true),money(difference,true),percentage(difference,plan,true));
    }
    lines.push(sectionCells.concat(annualCells(totals,true)));
    heights.push(26);
  }
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="3" topLeftCell="C4" activePane="bottomRight" state="frozen"/><selection pane="topRight" activeCell="C1" sqref="C1"/><selection pane="bottomLeft" activeCell="A4" sqref="A4"/><selection pane="bottomRight" activeCell="C4" sqref="C4"/></sheetView></sheetViews><cols><col min="1" max="1" width="28" customWidth="1"/><col min="2" max="2" width="20" customWidth="1"/><col min="3" max="4" width="24" customWidth="1"/><col min="5" max="6" width="22" customWidth="1"/><col min="7" max="9" width="20" customWidth="1"/><col min="10" max="${monthlyColumnCount}" width="19" customWidth="1"/><col min="${monthlyColumnCount+1}" max="${columnCount}" width="24" customWidth="1"/></cols><sheetData>${lines.map((cells,i)=>`<row r="${i+1}" ht="${heights[i]}" customHeight="1">${cells.join('')}</row>`).join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(ref=>`<mergeCell ref="${ref}"/>`).join('')}</mergeCells></worksheet>`;
  const percentageStyles=[0,6].map(fillId=>
    `<xf numFmtId="165" fontId="0" fillId="${fillId}" borderId="1" xfId="0" applyNumberFormat="1" applyFill="${fillId?1:0}" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right" wrapText="1"/></xf>`
  ).join('');
  return zipFiles({
    '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="График 2027" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml':"<?xml version=\"1.0\" encoding=\"UTF-8\"?><styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><numFmts count=\"2\"><numFmt numFmtId=\"164\" formatCode=\"#,##0.00 &quot;₸&quot;\"/><numFmt numFmtId=\"165\" formatCode=\"+0.00 %;-0.00 %;0.00 %\"/></numFmts><fonts count=\"4\"><font><sz val=\"11\"/><color rgb=\"FF182B3A\"/><name val=\"Arial\"/></font><font><b/><sz val=\"11\"/><color rgb=\"FFFFFFFF\"/><name val=\"Arial\"/></font><font><b/><sz val=\"20\"/><color rgb=\"FF064C50\"/><name val=\"Arial\"/></font><font><b/><sz val=\"11\"/><color rgb=\"FF12383A\"/><name val=\"Arial\"/></font></fonts><fills count=\"7\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF087B73\"/><bgColor indexed=\"64\"/></patternFill></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF005C57\"/><bgColor indexed=\"64\"/></patternFill></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFD9F2EF\"/><bgColor indexed=\"64\"/></patternFill></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFA5E3DC\"/><bgColor indexed=\"64\"/></patternFill></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FFF0F8F7\"/><bgColor indexed=\"64\"/></patternFill></fill></fills><borders count=\"2\"><border/><border><left style=\"thin\"><color rgb=\"FF75B8B4\"/></left><right style=\"thin\"><color rgb=\"FF75B8B4\"/></right><top style=\"thin\"><color rgb=\"FF75B8B4\"/></top><bottom style=\"thin\"><color rgb=\"FF75B8B4\"/></bottom></border></borders><cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"11\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/><xf numFmtId=\"164\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyNumberFormat=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" horizontal=\"right\" wrapText=\"1\"/></xf><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" wrapText=\"1\"/></xf><xf numFmtId=\"0\" fontId=\"1\" fillId=\"2\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf><xf numFmtId=\"0\" fontId=\"1\" fillId=\"3\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" wrapText=\"1\"/></xf><xf numFmtId=\"0\" fontId=\"2\" fillId=\"4\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" wrapText=\"1\"/></xf><xf numFmtId=\"0\" fontId=\"3\" fillId=\"5\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" wrapText=\"1\"/></xf><xf numFmtId=\"164\" fontId=\"0\" fillId=\"6\" borderId=\"1\" xfId=\"0\" applyNumberFormat=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" horizontal=\"right\" wrapText=\"1\"/></xf><xf numFmtId=\"0\" fontId=\"0\" fillId=\"6\" borderId=\"1\" xfId=\"0\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\" wrapText=\"1\"/></xf>"+percentageStyles+"</cellXfs></styleSheet>",
    'xl/worksheets/sheet1.xml':sheet
  });
}
document.querySelector('#export-excel').addEventListener('click',()=>{try{if(!readable)throw new Error();const saved=JSON.parse(localStorage.getItem(storageKey)||'[]'),file=makeWorkbook(saved),url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download='График закупок 2027.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{message.textContent='Не удалось сформировать файл Excel. Проверьте сохранённые данные и повторите попытку.';}});
let rows=[],readable=true;
let mode='view',author='';
const localRows=new Set();
const drafts=new Map();
const inputVersions=new WeakMap();
const draftNotices=document.createElement('div');
message.after(draftNotices);
// Приводит текст денежного поля к записи с точкой без пробелов и символа тенге.
function normalizeMoneyInput(value){
  return value.trim().replace(/\s*₸$/,'').replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
}
// Проверяет нормализованную запись и переводит сумму в целые тиыны.
function parseMoney(normalized,signed=false){
  const pattern=signed?/^-?\d+(?:\.\d{1,2})?$/:/^\d+(?:\.\d{1,2})?$/;
  if(!pattern.test(normalized))return null;
  const negative=normalized.startsWith('-');
  const [whole,fraction='']=(negative?normalized.slice(1):normalized).split('.');
  const tiyn=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
  return negative?-tiyn:tiyn;
}
// Форматирует сумму из тиынов в тенге с двумя знаками после запятой.
function formatMoney(value){const n=BigInt(value),neg=n<0n,a=neg?-n:n;return `${neg?'-':''}${(a/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,' ')},${(a%100n).toString().padStart(2,'0')}`;}
// Возвращает сумму из поля в тиынах или ноль для пустого или некорректного поля.
function amount(row,key){return typeof row[key]==='string'&&/^-?\d+$/.test(row[key])?BigInt(row[key]):0n;}
// Вычисляет месячное отклонение, годовой итог или остаток по договору.
function calculated(row,key){if(key.startsWith('diff')){const i=key.slice(4);return amount(row,'fact'+i)-amount(row,'plan'+i);}const plan=months.reduce((sum,_,i)=>sum+amount(row,'plan'+i),0n),fact=months.reduce((sum,_,i)=>sum+amount(row,'fact'+i),0n);if(key==='totalPlan')return plan;if(key==='totalFact')return fact;return row.contractAmount?amount(row,'contractAmount')-fact:null;}
// Собирает помесячные и годовые итоги по закупкам раздела.
function summarizeSection(list){
  // Суммирует значения указанного денежного поля по всем закупкам раздела.
  const sumAmount=key=>list.reduce((sum,row)=>sum+amount(row,key),0n);
  const monthly=months.map((_,index)=>{
    const plan=sumAmount(`plan${index}`),fact=sumAmount(`fact${index}`);
    return {plan,fact,difference:fact-plan};
  });
  const balance=list.reduce((sum,row)=>{
    const value=calculated(row,'balance');
    return value===null?sum:(sum??0n)+value;
  },null);
  return {
    contractAmount:sumAmount('contractAmount'),
    deviation:sumAmount('deviation'),
    months:monthly,
    totalPlan:monthly.reduce((sum,month)=>sum+month.plan,0n),
    totalFact:monthly.reduce((sum,month)=>sum+month.fact,0n),
    balance
  };
}
// Вычисляет отношение в сотых долях процента с округлением.
function percentHundredths(numerator,denominator){
  if(denominator<=0n)return null;
  const absolute=numerator<0n?-numerator:numerator;
  const rounded=(absolute*10000n+denominator/2n)/denominator;
  return numerator<0n?-rounded:rounded;
}
// Форматирует процент со знаком и двумя знаками после запятой.
function percent(numerator,denominator){
  const rounded=percentHundredths(numerator,denominator);
  if(rounded===null)return '—';
  const absolute=rounded<0n?-rounded:rounded;
  const sign=rounded===0n?'':rounded<0n?'-':'+';
  return `${sign}${absolute/100n},${(absolute%100n).toString().padStart(2,'0')} %`;
}
// Выводит процент и при необходимости подсвечивает отклонение.
function showPercent(el,numerator,denominator,indicate=false){el.textContent=percent(numerator,denominator);el.classList.remove('deviation-orange','deviation-red');el.removeAttribute('title');if(indicate&&denominator>0n){const magnitude=numerator<0n?-numerator:numerator;if(magnitude*5n>=denominator){el.classList.add('deviation-red');const warning=document.createElement('span');warning.className='percent-warning';warning.textContent='Отклонение 20 % и более';el.append(warning);}else if(magnitude*10n>=denominator)el.classList.add('deviation-orange');}}
// Создаёт случайный идентификатор закупки.
function newRowId(){
  return Array.from(crypto.getRandomValues(new Uint32Array(4)),part=>part.toString(16).padStart(8,'0')).join('');
}
// Сохраняет изменения закупок под блокировкой от одновременной записи из других вкладок.
async function writeRows(change){
  return navigator.locks.request(storageKey,()=>{
    if(!readable)throw new Error('Storage is unreadable');
    const saved=readSavedRows();
    if(change(saved))localStorage.setItem(storageKey,JSON.stringify(saved));
    return saved;
  });
}
// Показывает сообщение об ошибке сохранения.
function showSaveError(){
  message.textContent='Не удалось сохранить изменения. Измените ячейку ещё раз, чтобы повторить сохранение.';
}
// Обновляет подсказку о некорректном вводе денежных сумм.
function updateInputMessage(){
  if(readable)message.textContent=[...drafts.values()].some(draft=>draft.money&&draft.invalid&&!draft.error)
    ?'Введите сумму с не более чем двумя знаками после запятой. План, факт и сумма договора не могут быть отрицательными.'
    :'';
}
// Готовит значение поля к показу в истории и уведомлениях.
function shownValue(value,money){return value===''?'Пусто':money?formatMoney(value)+' ₸':value;}
// Формирует строку с автором, временем и прежним значением поля.
function historyInfo(entry){return `Автор: ${entry.author}; дата и время: ${new Date(entry.time).toLocaleString('ru-RU')}; прежнее значение: ${shownValue(entry.old,entry.money)}`;}
// Подсвечивает поле, если в истории есть запись о его изменении.
function updateMarker(wrapper,row,key){const input=wrapper.querySelector('input');input.classList.toggle('changed-cell',(row.history||[]).some(item=>item.key===key));}
// Показывает историю изменений с учётом фильтров по дате и названию закупки.
function renderHistory(){
  const root=document.querySelector('#history-list');
  const template=document.querySelector('#history-entry-template');
  const dateFilter=document.querySelector('#history-date').value;
  const search=document.querySelector('#history-search').value.trim().toLocaleLowerCase('ru-RU');
  const entries=rows.flatMap(row=>row.history||[]).sort((a,b)=>b.time.localeCompare(a.time)).filter(entry=>{
    const date=new Date(entry.time);
    const local=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
    return (!dateFilter||local===dateFilter)&&(!search||entry.purchase.toLocaleLowerCase('ru-RU').includes(search));
  });
  document.querySelector('#history-empty').hidden=entries.length>0;
  root.replaceChildren();
  for(const entry of entries){
    const item=template.content.firstElementChild.cloneNode(true);
    const date=new Date(entry.time);
    const values=[date.toLocaleDateString('ru-RU'),date.toLocaleTimeString('ru-RU'),entry.author,entry.purchase,entry.label,shownValue(entry.old,entry.money),shownValue(entry.new,entry.money)];
    item.querySelectorAll('[data-history-value]').forEach((cell,index)=>{cell.textContent=values[index];});
    root.append(item);
  }
}
// Определяет, все ли поля закупки пусты.
function isEmptyPurchase(row){
  return columns.every(([key])=>!row[key])&&monthKeys.every(key=>!row[key])&&!row.amount&&!row.need;
}
// Добавляет пустую строку в каждый раздел, где её ещё нет.
function addEmptyRows(){
  for(const section of Object.keys(sections)){
    if(rows.some(row=>row.section===section&&isEmptyPurchase(row)))continue;
    const id=newRowId();
    localRows.add(id);
    rows.push({id,section});
  }
}
// Обновляет общую сумму по закупкам предыдущей версии.
function updateTotal(){const sum=rows.reduce((n,row)=>n+(typeof row.amount==='string'&&/^\d+$/.test(row.amount)?BigInt(row.amount):0n),0n);document.querySelector('#total').textContent=`${formatMoney(sum)} ₸`;}
// Формирует ключ черновика из идентификатора закупки и имени поля.
function draftKey(id,key){return `${id}:${key}`;}
// Возвращает значение поля или пустую строку, если значение отсутствует.
function fieldValue(row,key){return row[key]??'';}
// Находит идентификатор последнего изменения поля.
function fieldRevision(row,key){return row.history?.findLast(entry=>entry.key===key)?.editId;}
// Возвращает текущее значение поля и идентификатор его последнего изменения.
function fieldVersion(row,key){return {expected:fieldValue(row,key),revision:fieldRevision(row,key)};}

// Обновляет график и связанные вкладки по сохранённым закупкам, сохраняя локальные черновики.
function syncSavedRows(saved){
  const previous=rows;
  const savedIds=new Set(saved.map(row=>row.id));
  for(const id of savedIds)localRows.delete(id);
  rows=[...saved,...previous.filter(row=>localRows.has(row.id))];
  addEmptyRows();
  updateTotal();
  for(const section of Object.keys(sections)){
    const root=document.querySelector(`#${section}-table`);
    const cards=[...root.querySelectorAll('.purchase-card')];
    const sectionRows=rows.filter(row=>row.section===section);
    if(cards.length!==sectionRows.length||cards.some((card,index)=>card.dataset.purchaseId!==sectionRows[index].id)){
      const active=document.activeElement;
      if(!root.contains(active)||!active.dataset.field){renderSection(section);continue;}
      const id=active.closest('.purchase-card').dataset.purchaseId;
      const {field}=active.dataset;
      const {value,selectionStart,selectionEnd,selectionDirection}=active;
      renderSection(section);
      const next=[...root.querySelectorAll('.purchase-card')].find(card=>card.dataset.purchaseId===id)?.querySelector(`input[data-field="${field}"]`);
      if(next){
        next.focus({preventScroll:true});
        if((field==='name'||field==='contractAmount')&&next.value!==value)next.value=value;
        next.setSelectionRange(selectionStart,selectionEnd,selectionDirection);
      }
      continue;
    }
    cards.forEach((card,index)=>{
      const row=sectionRows[index];
      for(const input of card.querySelectorAll('input[data-field]')){
        const key=input.dataset.field;
        if(input!==document.activeElement&&!drafts.has(draftKey(row.id,key))){
          const value=fieldValue(row,key);
          input.value=input.inputMode==='decimal'&&value?formatMoney(value)+' ₸':value;
          const errorId=input.getAttribute('aria-describedby');
          updateFieldValidation(input,null,errorId?document.getElementById(errorId):null);
          inputVersions.set(input,fieldVersion(row,key));
        }
        updateMarker(input.parentElement,row,key);
      }
    });
    refresh(section);
  }
  renderHistory();
  if(!document.querySelector('#budget-panel').hidden)renderBudget();
}

// Показывает уведомления о конфликтах и ошибках сохранения черновиков.
function renderDraftNotices(){
  draftNotices.replaceChildren();
  for(const draft of drafts.values()){
    if(!draft.conflict&&!draft.failed)continue;
    const entry=document.createElement('div');
    const notice=document.createElement('p');
    notice.setAttribute('role','alert');
    if(draft.failed){
      notice.textContent=`Не удалось сохранить поле «${draft.label}». Ваш ввод остался в поле. Можно повторить сохранение.`;
    }else{
      notice.textContent=`Другая вкладка изменила поле «${draft.label}». Сохранено: ${shownValue(draft.expected,draft.money)}. Ваш ввод остался в поле.`;
    }
    const apply=document.createElement('button');
    apply.type='button';
    apply.textContent=draft.failed?'Повторить сохранение':'Сохранить мой вариант';
    apply.disabled=mode!=='edit'||draft.saving||draft.invalid;
    apply.addEventListener('click',()=>{
      if(mode!=='edit'||draft.invalid||draft.saving)return;
      saveDraft(draft,{value:draft.value,editor:author});
    });
    const discard=document.createElement('button');
    discard.type='button';
    discard.className='secondary';
    discard.textContent='Оставить сохранённое';
    discard.disabled=draft.saving;
    discard.addEventListener('click',()=>{
      try{
        const saved=readSavedRows();
        drafts.delete(draftKey(draft.id,draft.key));
        syncSavedRows(saved);
        renderDraftNotices();
        updateInputMessage();
      }catch{showSaveError();}
    });
    entry.append(notice,apply,discard);
    draftNotices.append(entry);
  }
}

// Сохраняет черновик поля и записывает изменение в историю, если версия поля совпадает.
async function saveDraft(draft,edit=draft.queue.shift()){
  draft.saving=true;
  const hadNotice=draft.conflict||draft.failed;
  if(hadNotice)renderDraftNotices();
  const token=draftKey(draft.id,draft.key);
  let committed=false;
  try{
    const saved=await writeRows(records=>{
      const {id,key,section}=draft;
      const {value,editor}=edit;
      let row=records.find(item=>item.id===id);
      if(!row){
        if(!localRows.has(id))throw new Error('Purchase no longer exists');
        row={id,section};
      }
      const old=fieldValue(row,key);
      const revision=fieldRevision(row,key);
      if(old===value){committed=true;return false;}
      if(old!==draft.expected||revision!==draft.revision){
        draft.expected=old;
        draft.revision=revision;
        draft.conflict=true;
        draft.queue.length=0;
        return false;
      }
      if(!records.includes(row))records.push(row);
      row[key]=value;
      row.history||=[];
      const number=records.filter(item=>item.section===section).indexOf(row)+1;
      row.history.push({
        editId:newRowId(),
        key,
        label:draft.label,
        purchase:row.name||`Закупка ${number} (${sections[section]})`,
        author:editor,
        time:new Date().toISOString(),
        old,
        new:value,
        money:draft.money
      });
      committed=true;
      return true;
    });
    draft.failed=false;
    if(committed){
      const version=fieldVersion(saved.find(row=>row.id===draft.id)??{},draft.key);
      Object.assign(draft,version,{conflict:false});
      if(!draft.invalid&&!draft.queue.length&&draft.value===edit.value)drafts.delete(token);
      const active=document.activeElement;
      if(active.dataset.field===draft.key&&active.closest('.purchase-card')?.dataset.purchaseId===draft.id)inputVersions.set(active,version);
    }
    syncSavedRows(saved);
    updateInputMessage();
  }catch{
    committed=false;
    draft.queue.length=0;
    draft.failed=true;
  }finally{
    draft.saving=false;
    if(hadNotice||draft.conflict||draft.failed)renderDraftNotices();
  }
  if(committed&&draft.queue.length)saveDraft(draft);
}
// Возвращает сообщение об ошибке для очищенного наименования.
function purchaseNameError(name){
  if(!name)return 'Введите наименование закупки.';
  if([...name].length>200)return 'Наименование закупки должно содержать не более 200 символов.';
  return '';
}
// Проверяет сумму договора и возвращает целые тиыны или сообщение об ошибке.
function validateContractAmount(raw){
  const text=raw.trim();
  if(!text)return {error:'Введите сумму договора.'};
  const numberText=text.replace(/[ \u00a0\u202f]*₸$/,'');
  const [whole]=numberText.split(/[.,]/,1);
  const validWhole=/^-?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)$/.test(whole);
  if(!validWhole&&/[ \u00a0\u202f]/.test(whole)&&/^-?[\d., \u00a0\u202f]+$/.test(numberText)){
    return {error:'Неверная группировка разрядов. Пример: 1 234,56'};
  }
  const normalized=numberText.replace(/[ \u00a0\u202f]/g,'').replace(',','.');
  if(!validWhole||!/^(?:[.,]\d{1,2})?$/.test(numberText.slice(whole.length))||Number.isNaN(Number(normalized))){
    return {error:'Введите сумму договора числом с не более чем двумя знаками после запятой.'};
  }
  if(/\.\d$/.test(normalized)){
    const example=`${numberText.replace('.',',')}0`;
    return {error:`Укажите два знака после запятой, например ${example}`};
  }
  const tiyn=parseMoney(normalized,true);
  if(tiyn<=0n)return {error:'Сумма договора должна быть больше 0,00 ₸.'};
  if(tiyn>1000000000000n)return {error:'Сумма договора не должна превышать 10 000 000 000,00 ₸.'};
  return {value:tiyn.toString(),error:''};
}
// Обновляет отметку об ошибке и сообщение под полем.
function updateFieldValidation(input,draft,error){
  if(draft?.invalid)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
  if(!error)return;
  const text=draft?.error??'';
  if(error.textContent!==text)error.textContent=text;
  error.hidden=!text;
  if(text)input.setAttribute('aria-describedby',error.id);else input.removeAttribute('aria-describedby');
}
// Создаёт подписанное поле закупки с проверкой ввода и сохранением изменений.
function makeInput(row,key,label,section,money=false,error=null){
  const {id}=row;
  const token=draftKey(id,key);
  const wrapper=document.createElement('div');
  wrapper.className='input-wrap';
  const input=document.createElement('input');
  input.type='text';
  input.autocomplete='off';
  input.readOnly=mode!=='edit';
  input.dataset.field=key;
  input.setAttribute('aria-label',label);
  if(money)input.inputMode='decimal';
  input.value=money&&row[key]?formatMoney(row[key])+' ₸':fieldValue(row,key);
  wrapper.append(input);
  updateMarker(wrapper,row,key);
  inputVersions.set(input,fieldVersion(row,key));
  const existing=drafts.get(token);
  if(existing){
    input.value=existing.raw;
    updateFieldValidation(input,existing,error);
  }
  input.addEventListener('input',()=>{
    if(mode!=='edit')return;
    const draft=drafts.get(token)??{id,key,label,section,money,queue:[],...inputVersions.get(input)};
    draft.raw=input.value;
    let value=draft.raw;
    if(key==='name'){
      value=value.trim();
      draft.error=purchaseNameError(value);
      if(draft.error)value=undefined;
    }else if(key==='contractAmount'){
      const result=validateContractAmount(value);
      draft.error=result.error;
      value=result.value;
    }else if(money){
      if(value.trim()){
        const normalized=normalizeMoneyInput(value);
        const numericAmount=Number(normalized);
        value=Number.isNaN(numericAmount)||!Number.isFinite(numericAmount)
          ?undefined
          :parseMoney(normalized,key==='deviation')?.toString();
      }else{
        value='';
      }
    }
    const wasInvalid=draft.invalid;
    draft.invalid=value===undefined;
    draft.value=value;
    updateFieldValidation(input,draft,error);
    drafts.set(token,draft);
    updateInputMessage();
    if((draft.conflict||draft.failed)&&draft.invalid!==wasInvalid)renderDraftNotices();
    if(!draft.invalid&&!draft.conflict&&!draft.failed){
      draft.queue.push({value,editor:author});
      if(!draft.saving)saveDraft(draft);
    }
  });
  input.addEventListener('focus',()=>{
    if(drafts.has(token))return;
    const current=rows.find(item=>item.id===id);
    const value=fieldValue(current,key);
    inputVersions.set(input,fieldVersion(current,key));
    input.value=money&&value?formatMoney(value)+(input.readOnly?' ₸':''):value;
  });
  input.addEventListener('blur',()=>{
    if(drafts.has(token))return;
    const current=rows.find(item=>item.id===id);
    const value=fieldValue(current,key);
    input.value=money&&value?formatMoney(value)+' ₸':value;
  });
  return wrapper;
}
// Строит карточки закупок выбранного раздела.
function renderSection(section){
  const root=document.querySelector(`#${section}-table`);root.replaceChildren();
  const template=document.querySelector('#purchase-card-template');
  const monthTemplate=document.querySelector('#purchase-month-template');
  rows.filter(row=>row.section===section).forEach((row,index)=>{
    const card=template.content.firstElementChild.cloneNode(true);
    card.dataset.row=index;
    card.dataset.purchaseId=row.id;
    columns.forEach(([key,label])=>{
      const field=card.querySelector(`[data-detail="${key}"]`);
      const caption=field.querySelector('label');
      const inputId=`detail-${section}-${index}-${key}`;
      const error=field.querySelector('[data-field-error]');
      if(error)error.id=`${inputId}-error`;
      const wrapper=makeInput(row,key,`${label}, ${sections[section]}, закупка ${index+1}`,section,key==='contractAmount'||key==='deviation',error);
      const input=wrapper.querySelector('input');
      input.id=inputId;
      caption.htmlFor=input.id;
      caption.textContent=label;
      field.insertBefore(wrapper,error);
    });
    const monthGroup=card.querySelector('[data-purchase-months]');
    monthGroup.setAttribute('aria-label',`Помесячный план и факт, ${sections[section]}, закупка ${index+1}`);
    months.forEach((month,i)=>{
      const block=monthTemplate.content.firstElementChild.cloneNode(true);
      block.querySelector('legend').textContent=month;
      block.querySelector('[data-month-difference]').dataset.calc=`diff${i}`;
      block.querySelector('[data-month-percent]').dataset.percent=i;
      for(const field of block.querySelectorAll('[data-month-input]')){
        const key=field.dataset.monthInput+i;
        const label=field.querySelector('label');
        const wrapper=makeInput(row,key,`${month} 2027, ${label.textContent}, ${sections[section]}, закупка ${index+1}`,section,true);
        const input=wrapper.querySelector('input');
        input.id=`month-${section}-${index}-${key}`;
        label.htmlFor=input.id;
        field.append(wrapper);
      }
      monthGroup.append(block);
    });
    const totals=document.createElement('div');totals.className='row-totals';[['totalPlan','Итого план'],['totalFact','Итого факт'],['balance','Остаток по договору'],['utilization','Освоение договора, %']].forEach(([key,label])=>{const item=document.createElement('div'),span=document.createElement('span'),strong=document.createElement('strong');span.textContent=label;if(key==='utilization')strong.dataset.utilization='';else strong.dataset.calc=key;item.append(span,strong);totals.append(item);});card.append(totals);root.append(card);
  });
  const summary=document.createElement('div');
  summary.className='section-totals';
  const summaryTitle=document.createElement('h4');
  summaryTitle.textContent='Итого по разделу';
  const summaryGrid=document.createElement('div');
  summaryGrid.className='summary-grid';
  summary.append(summaryTitle,summaryGrid);
  root.append(summary);
  refresh(section);
}
// Обновляет расчётные показатели карточек и сводку раздела.
function refresh(section){
  const root=document.querySelector(`#${section}-table`),list=rows.filter(row=>row.section===section);
  for(const card of root.querySelectorAll('.purchase-card')){
    const index=Number(card.dataset.row);
    const row=list[index];
    const name=row.name?.trim();
    const title=card.querySelector('[data-purchase-title]');
    const text=name?`Закупка ${index+1}. ${name}`:`Закупка ${index+1}`;
    if(title.textContent!==text)title.textContent=text;
    for(const el of card.querySelectorAll('[data-calc]')){
      const value=calculated(row,el.dataset.calc);
      el.textContent=value===null?'—':formatMoney(value)+' ₸';
    }
    for(const el of card.querySelectorAll('[data-percent]')){
      const month=el.dataset.percent;
      const plan=amount(row,'plan'+month);
      showPercent(el,amount(row,'fact'+month)-plan,plan,true);
    }
    showPercent(card.querySelector('[data-utilization]'),calculated(row,'totalFact'),amount(row,'contractAmount'));
  }
  const grid=root.querySelector('.summary-grid');if(!grid)return;grid.replaceChildren();
  const totals=summarizeSection(list);
  const entries=[
    ['Сумма договоров',totals.contractAmount],['Отклонение от суммы договора',totals.deviation],
    ...months.flatMap((month,i)=>[
      [`${month}: план`,totals.months[i].plan],[`${month}: факт`,totals.months[i].fact],[`${month}: отклонение`,totals.months[i].difference]
    ]),
    ['Итого план',totals.totalPlan],['Итого факт',totals.totalFact],['Остаток по договорам',totals.balance]
  ];
  for(const [label,amount] of entries){
    const item=document.createElement('div'),name=document.createElement('span'),value=document.createElement('strong');
    name.textContent=label;
    value.textContent=amount===null?'—':formatMoney(amount)+' ₸';
    item.append(name,value);grid.append(item);
  }
  // Добавляет процентный показатель с подписью в сводку раздела.
  function addPercent(label,numerator,denominator,indicate=false){const item=document.createElement('div'),name=document.createElement('span'),value=document.createElement('strong');name.textContent=label;showPercent(value,numerator,denominator,indicate);item.append(name,value);grid.append(item);}
  months.forEach((month,i)=>{
    const {plan,difference}=totals.months[i];
    addPercent(`${month}: отклонение, %`,difference,plan,true);
  });
  addPercent('Освоение договоров, %',totals.totalFact,totals.contractAmount);
}
// Проверяет поля записи журнала, допуская старые записи без идентификатора правки.
function isValidHistoryEntry(entry){
  return entry!==null&&typeof entry==='object'&&!Array.isArray(entry)&&
    ['key','label','purchase','author','time','old','new'].every(key=>typeof entry[key]==='string')&&
    !Number.isNaN(Date.parse(entry.time))&&
    (entry.editId===undefined||(typeof entry.editId==='string'&&entry.editId.length>0))&&
    typeof entry.money==='boolean'&&
    (!entry.money||[entry.old,entry.new].every(value=>value===''||/^-?\d+$/.test(value)));
}
// Читает и проверяет закупки из localStorage, заполняя отсутствующие служебные поля.
function readSavedRows(){
  const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
  if(!Array.isArray(saved)||!saved.every(row=>
    row&&typeof row==='object'&&!Array.isArray(row)&&
    (row.id===undefined||(typeof row.id==='string'&&row.id.length>0))&&
    (row.section===undefined||Object.hasOwn(sections,row.section))&&
    columns.every(([key])=>row[key]===undefined||typeof row[key]==='string')&&
    ['contractAmount','deviation'].every(key=>!row[key]||/^-?\d+$/.test(row[key]))&&
    (row.amount===undefined||(typeof row.amount==='string'&&/^\d+$/.test(row.amount)))&&
    (row.history===undefined||(Array.isArray(row.history)&&row.history.every(isValidHistoryEntry)))&&
    monthKeys.every(key=>row[key]===undefined||row[key]===''||(typeof row[key]==='string'&&/^\d+$/.test(row[key])))
  ))throw new Error('Invalid data');
  // Legacy rows retain their original storage position until a write assigns IDs.
  const identified=saved.map((row,index)=>({...row,id:row.id??`legacy-${index}`,section:row.section||'priority'}));
  if(new Set(identified.map(row=>row.id)).size!==identified.length)throw new Error('Duplicate purchase IDs');
  return identified;
}

const budgetFilters=document.querySelector('#budget-filters');
const budgetSection=document.querySelector('#budget-section');
const budgetStart=document.querySelector('#budget-start');
const budgetEnd=document.querySelector('#budget-end');
const budgetPeriodError=document.querySelector('#budget-period-error');
let budgetPeriod={start:0,end:months.length-1};

Object.entries(sections).forEach(([value,label])=>budgetSection.add(new Option(label,value)));
months.forEach((month,index)=>{
  budgetStart.add(new Option(month,index,index===0));
  budgetEnd.add(new Option(month,index,index===months.length-1));
});
budgetFilters.reset();

// Проверяет выбранный период и обновляет сводку бюджета.
function updateBudgetPeriod(){
  const start=Number(budgetStart.value),end=Number(budgetEnd.value);
  const invalid=start>end;
  budgetStart.setAttribute('aria-invalid',String(invalid));
  budgetEnd.setAttribute('aria-invalid',String(invalid));
  budgetPeriodError.textContent=invalid
    ?`Начальный месяц не может быть позже конечного. Применённый период: ${months[budgetPeriod.start]} — ${months[budgetPeriod.end]}.`
    :'';
  if(invalid)return;
  budgetPeriod={start,end};
  renderBudget();
}

budgetSection.addEventListener('change',renderBudget);
budgetStart.addEventListener('change',updateBudgetPeriod);
budgetEnd.addEventListener('change',updateBudgetPeriod);
document.querySelector('#budget-reset').addEventListener('click',()=>{
  budgetFilters.reset();
  updateBudgetPeriod();
});

// Показывает исполнение бюджета по сохранённым закупкам с учётом фильтров.
function renderBudget(){
  const summary=document.querySelector('#budget-summary');
  const monthlySection=document.querySelector('#budget-monthly');
  const deviationsSection=document.querySelector('#budget-deviations');
  const status=document.querySelector('#budget-status');
  let purchases;
  try{
    purchases=readSavedRows().filter(row=>
      (!budgetSection.value||row.section===budgetSection.value)&&!isEmptyPurchase(row)
    );
  }catch{
    summary.hidden=true;
    monthlySection.hidden=true;
    deviationsSection.hidden=true;
    status.textContent='Данные бюджета недоступны. Не удалось прочитать сохранённые данные.';
    return;
  }

  let hasMonthlyValues=false;
  const monthly=[];
  for(let month=budgetPeriod.start;month<=budgetPeriod.end;month++){
    const planKey=`plan${month}`,factKey=`fact${month}`;
    let plan=0n,fact=0n;
    for(const row of purchases){
      plan+=amount(row,planKey);
      fact+=amount(row,factKey);
      if(row[planKey]||row[factKey])hasMonthlyValues=true;
    }
    monthly.push({label:months[month],plan,fact});
  }
  const plan=monthly.reduce((sum,month)=>sum+month.plan,0n);
  const fact=monthly.reduce((sum,month)=>sum+month.fact,0n);
  status.textContent='';
  if(!purchases.length)status.textContent='За выбранный период закупок нет';
  else if(!hasMonthlyValues)status.textContent='За выбранный период нет сумм плана и факта';

  document.querySelector('#budget-plan').textContent=formatMoney(plan)+' ₸';
  document.querySelector('#budget-fact').textContent=formatMoney(fact)+' ₸';
  document.querySelector('#budget-difference').textContent=formatMoney(fact-plan)+' ₸';
  const execution=document.querySelector('#budget-execution');
  execution.textContent=percent(fact,plan).replace(/^\+/,'');
  execution.classList.toggle('execution-below-plan',plan>0n&&fact<plan);
  execution.classList.toggle('execution-at-plan',plan>0n&&fact>=plan);
  summary.hidden=false;
  renderBudgetMonths(monthly);
  monthlySection.hidden=false;
  renderBudgetDeviations(purchases);
  deviationsSection.hidden=false;
}

// Выводит отклонения по закупкам в порядке убывания абсолютной величины.
function renderBudgetDeviations(purchases){
  const body=document.querySelector('#budget-deviation-rows');
  const entries=Object.keys(sections).flatMap(section=>purchases.filter(row=>row.section===section))
    .map((row,index)=>{
      let plan=0n,fact=0n;
      for(let month=budgetPeriod.start;month<=budgetPeriod.end;month++){
        plan+=amount(row,`plan${month}`);
        fact+=amount(row,`fact${month}`);
      }
      const difference=fact-plan;
      return {row,index,plan,fact,difference,magnitude:difference<0n?-difference:difference};
    })
    .filter(entry=>entry.difference!==0n)
    .sort((a,b)=>a.magnitude===b.magnitude?a.index-b.index:a.magnitude>b.magnitude?-1:1);
  body.replaceChildren();
  document.querySelector('#budget-deviations-empty').hidden=entries.length>0;
  document.querySelector('#budget-deviations-wrap').hidden=entries.length===0;
  for(const {row,plan,fact,difference} of entries){
    const tr=body.insertRow();
    const name=document.createElement('th');
    name.scope='row';
    name.textContent=row.name&&row.name.trim()?row.name:'Без названия';
    tr.append(name);
    for(const value of [sections[row.section],formatMoney(plan)+' ₸',formatMoney(fact)+' ₸',formatMoney(difference)+' ₸',percent(difference,plan)]){
      tr.insertCell().textContent=value;
    }
  }
}

// Строит диаграмму и таблицу плана и факта по месяцам.
function renderBudgetMonths(monthly){
  const chart=document.querySelector('#budget-chart');
  const body=document.querySelector('#budget-month-rows');
  let maximum=0n;
  for(const {plan,fact} of monthly){
    if(plan>maximum)maximum=plan;
    if(fact>maximum)maximum=fact;
  }
  chart.replaceChildren();
  body.replaceChildren();

  for(const {label,plan,fact} of monthly){
    const group=document.createElement('div');
    group.className='budget-month';
    const bars=document.createElement('div');
    bars.className='budget-bars';
    const monthLabel=document.createElement('span');
    monthLabel.textContent=label;
    bars.setAttribute('role','img');
    bars.setAttribute('aria-label',`План ${formatMoney(plan)} ₸, факт ${formatMoney(fact)} ₸`);
    for(const [series,value] of [['plan',plan],['fact',fact]]){
      const bar=document.createElement('span');
      bar.className=`budget-${series}-key`;
      const height=maximum===0n?0:Number(value*10000n/maximum)/100;
      bar.style.height=`${height}%`;
      bars.append(bar);
    }
    group.append(bars,monthLabel);
    chart.append(group);

    const row=body.insertRow();
    const heading=document.createElement('th');
    heading.scope='row';
    heading.textContent=label;
    row.append(heading);
    for(const value of [plan,fact,fact-plan]){
      row.insertCell().textContent=formatMoney(value)+' ₸';
    }
  }
}

// Сворачивает или разворачивает раздел, к которому относится нажатая кнопка.
function togglePurchaseSection(event) {
  const button = event.currentTarget;
  const content = document.getElementById(button.getAttribute('aria-controls'));

  if (content.hidden) {
    content.hidden = false;
    button.textContent = 'Свернуть';
    button.setAttribute('aria-expanded', 'true');
  } else {
    content.hidden = true;
    button.textContent = 'Развернуть';
    button.setAttribute('aria-expanded', 'false');
  }
}

for (const buttonId of ['toggle-priority', 'toggle-regular']) {
  document.getElementById(buttonId).addEventListener("click", togglePurchaseSection);
}

try{rows=readSavedRows();}catch{readable=false;message.textContent='Не удалось прочитать сохранённые данные. Сохранение отключено, чтобы не перезаписать их.';}
addEmptyRows();updateTotal();Object.keys(sections).forEach(section=>{
  const button=document.querySelector(`#add-${section}`);
  button.disabled=mode!=='edit';button.addEventListener('click',async()=>{
    if(mode!=='edit')return;
    try{
      const saved=await writeRows(records=>{records.push({id:newRowId(),section});return true;});
      syncSavedRows(saved);
      updateInputMessage();
    }catch{showSaveError();}
  });
  renderSection(section);
});
renderHistory();
document.querySelector('#history-date').addEventListener('input',renderHistory);document.querySelector('#history-search').addEventListener('input',renderHistory);
const tabs=document.querySelectorAll('.tabs button');
tabs.forEach(button=>button.addEventListener('click',()=>{
  tabs.forEach(tab=>{
    const active=tab===button;
    tab.setAttribute('aria-pressed',String(active));
    document.getElementById(tab.getAttribute('aria-controls')).hidden=!active;
  });
  if(button.id==='tab-budget')renderBudget();
}));
const modeDialog=document.querySelector('#mode-dialog'),accessForm=document.querySelector('#access-form'),accessError=document.querySelector('#access-error'),switchButton=document.querySelector('#switch-mode');
// Переключает режим работы и обновляет доступность полей и кнопок.
function setMode(next){mode=next;document.querySelector('#current-mode').textContent=next==='edit'?'Режим: редактирование':'Режим: просмотр';switchButton.hidden=false;document.querySelectorAll('.purchase-card input').forEach(input=>{input.readOnly=next!=='edit';});document.querySelectorAll('.add-purchase').forEach(button=>{button.disabled=next!=='edit';});renderDraftNotices();accessError.textContent='';modeDialog.close();}
// Открывает диалог выбора режима и очищает данные предыдущего ввода.
function openModeDialog(){accessForm.hidden=true;accessError.textContent='';modeDialog.showModal();}
const authorName=document.getElementById('author-name');
const editModeButton=document.getElementById('edit-mode');
editModeButton.disabled=!readable;
document.querySelector('#view-mode').addEventListener('click',()=>setMode('view'));
editModeButton.addEventListener('click',()=>{accessForm.hidden=false;accessError.textContent='';authorName.focus();});
accessForm.addEventListener('submit',event=>{
  event.preventDefault();
  if(!readable)return;
  const name=authorName.value.trim();
  if(!name){
    accessError.textContent='Укажите имя автора.';
    authorName.focus();
    return;
  }
  if(!navigator.locks?.request){
    accessError.textContent='Браузер не поддерживает безопасное сохранение в нескольких вкладках. Выберите просмотр или откройте страницу в браузере с поддержкой Web Locks.';
    return;
  }
  author=name;
  setMode('edit');
});
switchButton.addEventListener('click',openModeDialog);
modeDialog.addEventListener('cancel',event=>event.preventDefault());
openModeDialog();
