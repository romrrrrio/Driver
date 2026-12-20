(() => {
  const el=id=>document.getElementById(id);
  const taxes=['fop-single','fop-esv','fop-vz','fop-other'];
  const taxOf=e=>['taxi','courier'].includes(e.type)&&e.date>='2027-01-01'&&['gross','net'].includes(e.shiftTax?.mode)&&Number.isSafeInteger(e.shiftTax.cents)&&e.shiftTax.cents>0?e.shiftTax.cents/100:0;
  const due=e=>e.shiftTax?.mode==='gross'?taxOf(e):0;
  const taxItems=entries=>entries.filter(e=>due(e)).map(e=>({date:e.date,type:'expense',service:e.type,category:'platform-tax',amount:due(e)}));
  function taxRows(entries){
    const sum=f=>entries.reduce((s,e)=>s+f(e),0);
    const paid=sum(e=>e.shiftTax?.mode==='net'?taxOf(e):0),deduct=sum(due),fop=sum(e=>e.type==='expense'&&taxes.includes(e.category)?num(e.amount):0);
    const turnover=sum(e=>['courier','taxi'].includes(e.type)&&e.shiftTax?.mode==='fop'&&Number.isSafeInteger(e.shiftTax.base)?e.shiftTax.base/100:0);
    return (turnover?row('Внесений оборот ФОП · довідково',money(turnover)):'')+(paid?row('Уже утримано · довідково',money(paid)):'')+
      (deduct?row('Податок платформи у витратах',money(deduct)):'')+(fop?row('Платежі ФОП у витратах',money(fop)):'');
  }
  function cents(id){
    const input=el(id);
    if(input.validity?.badInput)return NaN;
    if(input.value==='')return null;
    const value=Number(input.value),rounded=Math.round(value*100);
    return value>=0&&Number.isSafeInteger(rounded)&&rounded/100===value?rounded:NaN;
  }
  let extra=false,estimate=false,priorTax=null,untouched=true;
  function setTax(action){
    const mode=el('tax-mode');
    if(action==='more')extra=!extra;
    else if(action==='method')estimate=!estimate;
    else {
      if(action===mode.value)return;
      mode.value=action;extra=false;estimate=false;
      el('tax-base').value='';el('tax-actual').value='';
    }
    untouched=false;taxUI();
  }
  function taxUI(){
    const mode=el('tax-mode').value,fop=mode==='fop',gross=mode==='gross',visible=gross||extra;
    const validDate=el('m-date').value>='2027-01-01',baseField=fop||estimate;
    el('tax-panel').hidden=!validDate&&mode==='off'&&!extra;
    for(const v of ['off','gross','fop'])el('tax-'+v).setAttribute('aria-pressed',String(v===mode));
    el('tax-fields').hidden=!visible;el('tax-manual').hidden=baseField;el('tax-base-wrap').hidden=!baseField;
    el('tax-label').textContent=fop?'Оборот за зміну, ₴':'Сума для розрахунку зі звіту, ₴';
    el('tax-help').textContent=fop?'Податки та ЄСВ додавайте у витратах за датою сплати. Оборот не змінює баланс.':gross?'Якщо в касі ще не враховано податок, віднімемо його один раз.':'Якщо податок уже утримано або його немає, нічого вводити не потрібно.';
    const more=el('tax-more');more.hidden=gross;more.textContent=extra?'Прибрати '+(fop?'оборот':'суму утримання'):fop?'+ Вказати оборот за бажанням':'+ Вказати утриману суму для звіту';
    el('tax-method').hidden=fop;el('tax-method').textContent=estimate?'Ввести точну суму':'Розрахувати 10% зі звіту';
    const base=visible&&baseField?cents('tax-base'):null,actual=visible&&!baseField?cents('tax-actual'):null;
    const amount=actual??(base===null?null:Math.floor(base/10)+(base%10>=5?1:0));
    const note=el('tax-note'),title=el('tax-title');
    title.textContent=fop?'ФОП':gross?'Відняти':extra?'Вже утримано':'Не віднімати';
    note.textContent='';note.dataset.error='false';
    const error=msg=>{note.dataset.error='true';note.textContent=msg;return false};
    if(!validDate&&(mode!=='off'||extra))return error('Для дати до 2027 року приберіть податкові дані.');
    if(!visible)return fop?{mode,base:null}:null;
    if(!Number.isSafeInteger(amount)){
      if(!gross&&base===null&&actual===null)return fop?{mode,base:null}:null;
      return error('Введіть невід’ємну суму до копійок.');
    }
    if(fop)return {mode,base};
    const fmt=n=>(n/100).toLocaleString('uk-UA',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₴';
    title.textContent=(gross?'−':'Утримано ')+fmt(amount);
    note.textContent=(estimate?fmt(base)+' × 10% = '+fmt(amount)+'. ':'')+(gross?'Віднімемо від каси.':'Лише для звіту. Баланс не зміниться.');
    if(untouched&&priorTax?.actual===actual&&priorTax?.base!=null&&actual!=null&&priorTax.cents===amount)return priorTax;
    return {mode:gross?'gross':'net',cents:amount,base,actual};
  }
  function resetTax(t){
    priorTax=t;untouched=true;
    el('tax-mode').value=['gross','fop'].includes(t?.mode)?t.mode:'off';
    estimate=t?.base!=null&&t.actual==null;
    extra=t?.mode!=='gross'&&(t?.base!=null||t?.actual!=null||t?.cents>0);
    el('tax-base').value=t?.base==null?'':t.base/100;
    el('tax-actual').value=t?.actual!=null?t.actual/100:!estimate&&t?.cents>0?t.cents/100:'';
    el('tax-panel').open=false;el('m-date').onchange=taxUI;taxUI();
  }
  const names = { 'platform-tax':'Податок платформи', 'fop-single':'ФОП · єдиний податок','fop-esv':'ФОП · ЄСВ','fop-vz':'ФОП · військовий збір','fop-other':'ФОП · інші податки',
    rent:'Оренда авто', wash:'Мийка', repair:'Ремонт', maintenance:'ТО та запчастини',
    parking:'Паркування', insurance:'Страхування', 'taxi-topup':'Поповнення рахунку таксі',
    commission:'Комісія, списана окремо', groceries:'Продукти', lunch:'Обід', coffee:'Кава',
    housing:'Квартплата', utilities:'Комунальні послуги', internet:'Інтернет', mobile:'Мобільний зв’язок',
    health:'Здоров’я й аптека', transport:'Транспорт', clothing:'Одяг', subscriptions:'Підписки',
    household:'Побутові товари', leisure:'Відпочинок', other:'Інше'
  };
  const services = {courier:'Кур’єр', taxi:'Таксі', shared:'Спільні', personal:'Особисті витрати', unassigned:'Не розподілено'};
  const personalCategories = ['groceries','lunch','coffee'];
  const categorySets = {
    taxi:['rent','wash','repair','maintenance','parking','insurance','taxi-topup','commission',...taxes,'other'],
    courier:['rent','wash','repair','maintenance','parking','insurance','commission',...taxes,'other'],
    personal:['groceries','lunch','coffee','housing','utilities','internet','mobile','health','transport','clothing','subscriptions','household','leisure','other'],
    shared:['rent','wash','repair','maintenance','parking','insurance','housing','utilities',...taxes,'other'],
    unassigned:Object.keys(names).filter(k=>k!=='platform-tax')
  };
  let financeWeek = '';
  const money = n => (Number(n)||0).toLocaleString('uk-UA',{minimumFractionDigits:1,maximumFractionDigits:1}) + ' ₴';
  const num = n => Number(n)||0;
  const esc = s => escapeHtml(String(s ?? ''));
  function dateKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function weekStart(value) {
    const d = new Date(value + 'T12:00:00');
    if (Number.isNaN(d.getTime())) return todayStr();
    d.setDate(d.getDate() - (d.getDay()+6)%7);
    return dateKey(d);
  }
  function weekEnd(value) {
    const d = new Date(weekStart(value) + 'T12:00:00');
    d.setDate(d.getDate()+6);
    return dateKey(d);
  }
  function prettyDate(value) { return String(value || '').split('-').reverse().join('.'); }
  function inPeriod(e) {
    const date = String(e.date || '');
    if (currentPeriod === 'day') return date === reportDay;
    if (currentPeriod === 'month') return date.startsWith(reportMonth);
    return date >= financeWeek && date <= weekEnd(financeWeek);
  }
  // Older backups stored free-text names without a service or category.
  // Resolve them for display only. Keep the original records unchanged.
  function expenseCategory(e) {
    if (e.category && e.category !== 'other' && Object.prototype.hasOwnProperty.call(names,e.category)) return e.category;
    const name = String(e.name || e.category || '').trim().toLocaleLowerCase('uk-UA');
    const matches = [
      [/^(продукти|продукты)(\s|$)/,'groceries'], [/^(кава|кофе)(\s|$)/,'coffee'],
      [/^(обід|обед)(\s|$)/,'lunch'], [/^(мийка|мойка)(\s|$)/,'wash'],
      [/^оренда авто(\s|$)/,'rent'], [/^(квартплата)(\s|$)/,'housing'],
      [/^(поповнення|пополнение) (таксі|такси|уклон|онтаксі|онтакси|uклон|bolt|uber)(\s|$)/,'taxi-topup']
    ];
    for (const [pattern,category] of matches) if (pattern.test(name)) return category;
    return e.category || 'other';
  }
  function expenseService(e) {
    const category = expenseCategory(e);
    if (category === 'taxi-topup') return 'taxi';
    if (Object.prototype.hasOwnProperty.call(services, e.service)) return e.service;
    return personalCategories.includes(category) ? 'personal' : 'unassigned';
  }
  function categoryName(e) { const category=expenseCategory(e); return names[category] || String(category); }
  function shiftIncome(e) {
    return num(e.gross) + num(e.tips) + (e.type === 'courier' ? num(e.pointIncome) + num(e.kmCompensation) : 0);
  }
  function shiftFuel(e) {
    return e.fuelCost != null ? num(e.fuelCost) : getEntryEnergyAmount(e) * getEntryEnergyPrice(e);
  }
  function reimbursed(e) { return e.courierFuelReimbursed !== false; }
  function shiftNet(e) {
    const cost = shiftFuel(e);
    return shiftIncome(e) - due(e) - cost + (e.type === 'courier' && reimbursed(e) ? cost : 0);
  }
  function summary(entries) {
    entries=entries.concat(taxItems(entries));
    const groups = Object.fromEntries(Object.keys(services).map(k=>[k,{income:0,fuel:0,refund:0,expenses:0,items:[],shifts:[]}]));
    let transfers = 0, paidFuel = 0, returnedFuel = 0, cashIncome = 0, cashExpenses = 0, otherIncome = 0;
    const cashItems = [];
    for (const e of entries) {
      if (e.type === 'courier' || e.type === 'taxi') {
        const g = groups[e.type], income = shiftIncome(e), fuel = shiftFuel(e);
        g.income += income; g.fuel += fuel;
        if (e.type === 'courier' && reimbursed(e)) g.refund += fuel;
        g.shifts.push(e);
        cashIncome += income;
        cashItems.push({date:e.date, label:'Дохід · ' + services[e.type], amount:income});
      } else if (e.type === 'income') {
        const amount = num(e.amount);
        otherIncome += amount; cashIncome += amount;
        cashItems.push({date:e.date,label:Wallet.incomeName(e) + (e.name ? ' · ' + e.name : ''),amount});
      } else if (e.type === 'expense') {
        const g = groups[expenseService(e)], amount = num(e.amount);
        g.items.push(e);
        if (expenseCategory(e) === 'taxi-topup') transfers += amount;
        else g.expenses += amount;
        cashExpenses += amount;
        cashItems.push({date:e.date,label:categoryName(e) + (e.name ? ' · ' + e.name : ''),amount:-amount});
      } else if (e.type === 'refuel') {
        const amount = num(e.amount);
        paidFuel += amount; cashExpenses += amount;
        cashItems.push({date:e.date,label:'Заправка · ' + (e.station || 'АЗС'),amount:-amount});
        if (e.service === 'courier' && e.fuelReimbursed !== false) {
          returnedFuel += amount; cashIncome += amount;
          cashItems.push({date:e.date,label:'Компенсація заправки кур’єра',amount});
        }
      }
    }
    for (const g of Object.values(groups)) g.net = g.income - g.fuel + g.refund - g.expenses;
    const workIncome = Object.values(groups).reduce((s,g)=>s+g.income,0);
    const income = workIncome + otherIncome;
    const fuel = Object.values(groups).reduce((s,g)=>s+g.fuel-g.refund,0);
    const expenses = Object.values(groups).reduce((s,g)=>s+g.expenses,0);
    const wallet = cashIncome - cashExpenses + transfers;
    return {groups,income,workIncome,otherIncome,fuel,expenses,net:income-fuel-expenses,wallet,transfers,paidFuel,returnedFuel,cashIncome,cashExpenses,cashItems};
  }
  function row(label, value, cls='') {
    return '<div class="fin-row ' + cls + '"><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }
  function expenseDetails(items) {
    if (!items.length) return '<p class="fin-muted">Додаткових витрат немає.</p>';
    const by = new Map();
    for (const e of items) {
      const key = expenseCategory(e) === 'other' && e.name ? 'Інше · ' + e.name : categoryName(e);
      if (!by.has(key)) by.set(key,[]);
      by.get(key).push(e);
    }
    return Array.from(by, ([label, records]) => {
      const total = records.reduce((s,e)=>s+num(e.amount),0);
      return '<details class="fin-detail"><summary>' + esc(label) + ' <b>' + esc(money(total)) + '</b></summary>' +
        records.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(e=>
          row(prettyDate(e.date) + ' · ' + services[expenseService(e)] + (e.name ? ' · ' + e.name : ''),money(e.amount))).join('') + '</details>';
    }).join('');
  }
  function previousPeriod() {
    if (currentPeriod === 'month') {
      const d = new Date(reportMonth+'-01T12:00:00');
      d.setMonth(d.getMonth()-1);
      const month = dateKey(d).slice(0,7);
      return {label:'попереднім місяцем',matches:e=>String(e.date||'').startsWith(month)};
    }
    const d = new Date((currentPeriod === 'week' ? financeWeek : reportDay)+'T12:00:00');
    d.setDate(d.getDate() - (currentPeriod === 'week' ? 7 : 1));
    const start = dateKey(d), end = currentPeriod === 'week' ? weekEnd(start) : start;
    return {label:currentPeriod === 'week' ? 'попереднім тижнем' : 'попереднім днем',
      matches:e=>String(e.date||'') >= start && String(e.date||'') <= end};
  }
  function resultAfterExpenses(g) {
    return g.courier.net + g.taxi.net - g.personal.expenses - g.shared.expenses - g.unassigned.expenses;
  }
function renderCourierCheck(entries){
  const host=document.getElementById('courier-check');
  if(!host)return;
  const today=todayStr();
  const first=currentPeriod==='month'?reportMonth+'-01':currentPeriod==='week'?financeWeek:reportDay;
  const cursor=new Date(first+'T12:00:00');
  if(!Number.isFinite(cursor.getTime())){host.textContent='Оберіть дату для звірки.';return;}
  const end=new Date(cursor);
  if(currentPeriod==='month')end.setMonth(end.getMonth()+1,0);
  if(currentPeriod==='week')end.setDate(end.getDate()+6);
  const last=dateKey(end),cutoff=last<today?last:today;
  const number=v=>Number(v).toLocaleString('uk-UA',{minimumFractionDigits:1,maximumFractionDigits:1});
  const km=items=>items.reduce((s,e)=>s+num(e.km),0);
  const amount=items=>{
    const groups=new Map();
    for(const item of items){
      const kind=getEntryEnergyType(item);
      groups.set(kind,(groups.get(kind)||0)+getEntryEnergyAmount(item));
    }
    return Array.from(groups,([k,q])=>number(q)+' '+ENERGY_TYPES[k].unit+' '+ENERGY_TYPES[k].short).join(' · ');
  };
  const shifts=entries.filter(e=>e.type==='courier');
  const isFill=e=>e.type==='refuel'&&e.service==='courier';
  const fills=entries.filter(isFill);
  const past=state.entries.filter(e=>isFill(e)&&e.date&&e.date<=cutoff);
  const latest=past.reduce((s,e)=>e.date>s?e.date:s,'');
  const recent=past.filter(e=>e.date===latest);
function tankReport(){
 const rates=state.settings?.energyRatesCourier||{};
 const kinds=new Set([...shifts,...fills].map(getEntryEnergyType));
 if(!kinds.size)kinds.add(state.settings?.energyTypeCourier||'petrol');
 const moves=state.entries.filter(e=>(e.type==='courier'||isFill(e))&&e.date>first).sort((a,b)=>b.date.localeCompare(a.date));
 const stocks=new Map([...kinds].map(k=>[k,Number(rates[k]?.stock)]));
 const closing=new Map();
 let pos=0;
 for(const day=new Date(end);day>=cursor;day.setDate(day.getDate()-1)){
  const key=dateKey(day);
  while(pos<moves.length&&moves[pos].date>key){
   const e=moves[pos++],k=getEntryEnergyType(e);
   if(!stocks.has(k))continue;
   const q=getEntryEnergyAmount(e);
   const used=Number.isFinite(e.stockUsed)&&e.stockUsed>=0&&e.stockUsed<=q?e.stockUsed:q;
   const v=stocks.get(k)+(isFill(e)?-q:used);
   stocks.set(k,!e.fuelStockTracked||v< -1e-7?NaN:Math.max(0,v));
  }
  closing.set(key,[...stocks].map(([k,v])=>(kinds.size>1?ENERGY_TYPES[k].label+' ':'')+(Number.isFinite(v)&&key<=today?'≈'+number(v)+' '+ENERGY_TYPES[k].unit:'н/д')).join(' · '));
 }
 return closing;
}
  const closing=tankReport();
  const byDay=new Map();
  for(const e of [...shifts,...fills]){
    if(!byDay.has(e.date))byDay.set(e.date,{work:[],pumps:[]});
    byDay.get(e.date)[isFill(e)?'pumps':'work'].push(e);
  }
  const range=first===last?prettyDate(first):prettyDate(first)+' – '+prettyDate(last);
  const weekdays=['нд','пн','вт','ср','чт','пт','сб'];
  let rows='',days=0,missing=0;
  const notes=['Кур’єр · '+range,'Залишок на кінець дня розрахунковий. Ручні коригування можуть впливати на попередні дні.'];
  const describe=e=>[amount([e]),e.fuelGrade,e.station].filter(Boolean).join(' · ');
  const recentLabel=recent.length&&recent.every(e=>getEntryEnergyType(e)==='electric')?'Останнє заряджання':recent.some(e=>getEntryEnergyType(e)==='electric')?'Заправки й заряджання':'Остання заправка';
  const brief=latest?prettyDate(latest)+' · '+amount(recent):'До '+prettyDate(cutoff)+' записів немає';
  const total=shifts.length?number(km(shifts))+' км · '+amount(shifts):'Немає кур’єрських змін';
  notes.push('Пробіг і витрата: '+total,'Заправлено: '+(amount(fills)||'немає записів'),recentLabel+': '+brief);
  for(let i=0;i<31&&cursor<=end;i++,cursor.setDate(cursor.getDate()+1)){
    const d=dateKey(cursor),{work,pumps}=byDay.get(d)||{work:[],pumps:[]};
    if(d>today&&!work.length&&!pumps.length)continue;
    const title=prettyDate(d).slice(0,5)+' '+weekdays[cursor.getDay()];
    const distance=number(km(work)),used=amount(work);
    const gap=work.length===0;
    if(gap&&d<=today)missing++;else if(!gap)days++;
    const suspect=work.some(e=>!(num(e.km)>0)||!(getEntryEnergyAmount(e)>0));
    const hint=suspect?'Перевірте пробіг і витрату':'';
    rows+='<tr><th scope="row">'+esc(title)+(work.length>1?'<small>Змін: '+work.length+'</small>':'')+'</th>'+
      (gap?'<td colspan="2" class="cc-gap">Немає зміни</td>':'<td>'+esc(distance)+'</td><td>'+esc(used)+'</td>')+'<td><b>'+esc(closing.get(d))+'</b></td></tr>';
    notes.push(title+' · '+(gap?'Немає зміни':distance+' км · '+used)+' · Залишок: '+closing.get(d)+(hint?' · '+hint:''));
    if(hint)rows+='<tr><td colspan="4" class="cc-gap">'+hint+'</td></tr>';
    for(const e of pumps){
      const line=(getEntryEnergyType(e)==='electric'?'Заряджено':'Заправлено')+' · '+describe(e);
      rows+='<tr><td colspan="4" class="cc-fill">'+esc(line)+'</td></tr>';
      notes.push(line);
    }
  }
  const table=rows?'<table><thead><tr><th scope="col">День</th><th scope="col">Км</th><th scope="col">Витрачено</th><th scope="col">Залишок</th></tr></thead><tbody>'+rows+'</tbody></table>':'<p class="fin-muted">За майбутні дати записів ще немає.</p>';
  const checked=host.open;
  host.innerHTML='<summary>Звірка кур’єра по днях</summary><p><strong>'+esc(total)+'</strong></p>'+
    '<div class="fin-muted">'+esc(range)+' · Днів зі змінами: '+days+' · Без зміни: '+missing+'.</div>'+
    (latest?'<div class="cc-recent"><small>'+esc(recentLabel)+' · '+esc(prettyDate(latest))+'</small>'+
    recent.map(e=>'<div>'+esc(describe(e))+'</div>').join('')+'</div>':'<p>'+esc(brief)+'</p>')+
    '<p>Заправлено за період · <b>'+esc(amount(fills)||'немає записів')+'</b></p>'+
    '<p class="fin-muted">Витрата за записами змін, включно з компенсованим пальним. Залишок на кінець дня оцінено з поточного запасу кур’єра, заправок і змін. Ручні коригування можуть впливати на попередні дні. н/д означає, що даних недостатньо. День без зміни може бути вихідним. Майбутні дні без записів приховано.</p>'+
    table+'<details class="fin-detail"><summary>Текст для бухгалтерії</summary><p class="fin-muted">Виділіть і скопіюйте звіт. Відправлення вручну.</p><textarea readonly rows="7" aria-label="Звіт кур’єра для копіювання"></textarea></details>';
  host.querySelector('textarea').value=notes.join('\n');
  host.open=checked;
}
  function renderFinance(entries) {
    renderCourierCheck(entries);
    const s = summary(entries), g = s.groups;
    const workResult = resultAfterExpenses(g);
    const label = currentPeriod === 'week' ? prettyDate(financeWeek) + ' – ' + prettyDate(weekEnd(financeWeek)) :
      currentPeriod === 'month' ? new Intl.DateTimeFormat('uk-UA',{month:'long',year:'numeric'}).format(new Date(reportMonth+'-01T12:00:00')) : prettyDate(reportDay);
    document.getElementById('net-title').innerText = 'Заробіток після витрат · ' + label;
    document.getElementById('total-net').innerText = money(workResult);
    document.getElementById('net-breakdown').textContent =
      'За змінами після робочих витрат: ' + money(g.courier.net+g.taxi.net) +
      '. Особисті витрати: ' + money(g.personal.expenses) +
      '. Спільні та без напрямку: ' + money(g.shared.expenses+g.unassigned.expenses) +
      '. Особисті витрати враховано за період без прив’язки до зміни. Поповнення рахунку таксі є переказом.';
    document.getElementById('extra-expenses-total').innerText = '−' + money(s.expenses);
    document.getElementById('report-expense-details').innerHTML =
      expenseDetails(entries.concat(taxItems(entries)).filter(e=>e.type==='expense' && expenseCategory(e)!=='taxi-topup'));
    const prior = previousPeriod(), priorEntries = state.entries.filter(prior.matches);
    const comparison = document.getElementById('period-comparison');
    if (!entries.length) comparison.textContent = 'За обраний період немає записів для порівняння.';
    else if (!priorEntries.length) comparison.textContent = 'Немає записів для порівняння з ' + prior.label + '.';
    else {
      const previous = summary(priorEntries).groups;
      const previousNet = resultAfterExpenses(previous), delta = Number(formatDecimal(workResult-previousNet));
      comparison.textContent = 'Порівняно з ' + prior.label + ' · ' +
        (delta === 0 ? 'без змін' : (delta > 0 ? 'більше на ' : 'менше на ') + money(Math.abs(delta))) +
        ' (було ' + money(previousNet) + ')';
    }
    const km = entries.filter(e=>e.type==='courier'||e.type==='taxi').reduce((v,e)=>v+num(e.km),0);
    const hours = entries.filter(e=>e.type==='courier'||e.type==='taxi').reduce((v,e)=>v+num(e.hours),0);
    document.getElementById('avg-km').innerText = (km ? (workResult/km).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false}) : '0') + ' ₴/км';
    document.getElementById('avg-hr').innerText = (hours ? (workResult/hours).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false}) : '0') + ' ₴/год';
    document.getElementById('set-courier-refund').value = state.settings.courierFuelReimbursedDefault === false ? 'no' : 'yes';
    document.getElementById('c-net').innerText = money(g.courier.net);
    document.getElementById('t-net').innerText = money(g.taxi.net);
    document.getElementById('t-ded').innerText = '−' + money(g.taxi.fuel);
    for (const service of ['courier','taxi']) {
      const prefix = service === 'courier' ? 'c' : 't', group = g[service];
      const km = group.shifts.reduce((v,e)=>v+num(e.km),0), hours = group.shifts.reduce((v,e)=>v+num(e.hours),0);
      document.getElementById(prefix+'-rate-km').innerText = (km ? (group.net/km).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false}) : '0') + ' ₴/км';
      document.getElementById(prefix+'-rate-hr').innerText = (hours ? (group.net/hours).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false}) : '0') + ' ₴/год';
      const box = document.getElementById('fin-'+service);
      box.innerHTML = row('Пальне витрачено',money(group.fuel)) +
        (service === 'courier' ? row('Компенсація пального',money(group.refund)) : '') +
        row('Інші витрати','−' + money(group.expenses)) + expenseDetails(group.items.filter(e=>expenseCategory(e)!=='taxi-topup'));
    }
    document.getElementById('fin-ledger').innerHTML =
      row('Заробіток кур’єра й таксі',money(s.workIncome)) +
      row('Пальне за пробігом','−' + money(g.courier.fuel+g.taxi.fuel)) +
      row('Компенсація пального кур’єра','+' + money(g.courier.refund)) +
      row('Робочі та нерозподілені витрати','−' + money(s.expenses-g.personal.expenses)) +
      row('Особисті витрати','−' + money(g.personal.expenses)) +
      row('Заробіток після всіх витрат',money(resultAfterExpenses(g)),'fin-total') +
      '<details class="fin-detail"><summary>Деталі особистих витрат</summary>' + expenseDetails(g.personal.items) + '</details>' +
      '' + taxRows(entries) + '<details class="fin-detail"><summary>Рух коштів з урахуванням заправок</summary>' +
      row('Зарплата, аванс та інші надходження',money(s.otherIncome)) +
      row('Отримана компенсація заправок',money(s.returnedFuel)) +
      row('Заправки та заряджання','−' + money(s.paidFuel)) +
      row('Зміна коштів у гаманці',money(s.cashIncome-s.cashExpenses)) +
      row('З них переказано на рахунок таксі',money(s.transfers)) +
      '<p class="fin-muted">Рух коштів враховує оплачені заправки за датою. Заробіток вище враховує пальне за змінами. Ці суми можуть відрізнятися через дати заправок і компенсацій.</p></details>' +
      '<p class="fin-muted">Заробіток розраховано так само, як на головній, за той самий період. Каса таксі вже після комісії. Поповнення рахунку таксі є переказом.</p>';
    document.getElementById('fin-unassigned').innerHTML =
      row('Спільні витрати',money(g.shared.expenses)) + expenseDetails(g.shared.items) +
      row('Не розподілено',money(g.unassigned.expenses)) + expenseDetails(g.unassigned.items) +
      '<p class="fin-muted">Ці витрати враховані в загальному результаті. Відредагуйте запис в історії, щоб обрати напрямок.</p>';
    const cashRows = s.cashItems.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    document.getElementById('fin-cash').innerHTML =
      row('Записані надходження',money(s.cashIncome)) + row('Записані платежі','−' + money(s.cashExpenses)) +
      row('Різниця',money(s.cashIncome-s.cashExpenses),'fin-total') +
      '<p class="fin-muted">За датами змін і заправок. Це сума записаних рухів, вона може відрізнятися від залишку на картці. Компенсація заправки врахована, якщо її позначено отриманою.</p>' +
      cashRows.map(e=>row(prettyDate(e.date)+' · '+e.label,(e.amount<0?'−':'+')+money(Math.abs(e.amount)))).join('');
    const refuels = entries.filter(e=>e.type==='refuel').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    document.getElementById('report-refuels').innerHTML = refuelReport(refuels);
  }
  function refuelReport(entries) {
    return [['courier','Кур’єр'],['taxi','Таксі'],['personal','Особисті'],['legacy','Без напрямку']].map(([key,label])=>{
      const items = entries.filter(e => (['courier','taxi','personal'].includes(e.service) ? e.service : 'legacy') === key);
      if (key === 'legacy' && !items.length) return '';
      const total = items.reduce((s,e)=>s+num(e.amount),0);
      const details = items.map(e=>{
        const meta = ENERGY_TYPES[getEntryEnergyType(e)];
        const grade = e.fuelGrade ? ' · ' + e.fuelGrade : '';
        return row(prettyDate(e.date)+' · '+(e.station||'АЗС не вказана')+' · '+meta.label+grade,
          getEntryEnergyAmount(e).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1,useGrouping:false})+' '+meta.unit+' × '+money(getEntryEnergyPrice(e))+' · '+money(e.amount));
      }).join('');
      return '<details class="fin-detail"><summary>'+esc(label)+' ('+items.length+') <b>'+esc(money(total))+'</b></summary>'+
        (details || '<p class="fin-muted">Заправок немає.</p>')+'</details>';
    }).join('');
  }
  function initFinance() {
    financeWeek = weekStart(todayStr());
    const style = document.createElement('style');
    style.textContent = '#courier-check{margin:14px 0;padding:12px;background:var(--card2);border-radius:14px;font-size:14px;line-height:1.45;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}#courier-check>summary{font-weight:650;font-size:15px;cursor:pointer;padding:2px 0;list-style:revert}#courier-check small{display:block;color:var(--muted);font-size:13px;font-weight:400}#courier-check table{border-collapse:collapse;table-layout:fixed;width:100%;font-size:13px}#courier-check td,#courier-check th{border-bottom:1px solid var(--border);text-align:right;padding:9px 3px}#courier-check th:first-child{width:21%;text-align:left}#courier-check thead th:nth-child(2){width:16%}#courier-check thead th{font-size:clamp(10px,3vw,13px)}#courier-check td{font-variant-numeric:tabular-nums;padding-inline:2px}#courier-check .cc-gap{color:#f6c678}#courier-check .cc-fill{color:var(--green);text-align:left}#courier-check .cc-recent{background:var(--bg);border-radius:10px;padding:10px;margin:8px 0}#courier-check textarea{box-sizing:border-box;width:100%;font-size:16px;user-select:text;-webkit-user-select:text;color:var(--text);background:var(--bg);border:1px solid var(--border);border-radius:10px;padding:8px}.fin-row{display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:7px 0;border-bottom:1px solid var(--border);font-size:13px}.fin-row span,.fin-row b{min-width:0;overflow-wrap:anywhere}.fin-row b{text-align:right}.fin-detail summary b{float:none;white-space:normal;margin-left:6px}.fin-total{font-size:16px;color:var(--green);font-weight:700}.fin-muted{font-size:12px;color:var(--muted);line-height:1.5;margin:8px 0}.fin-detail{margin:6px 0}.fin-detail summary{cursor:pointer;padding:8px 0;font-size:13px}.fin-detail summary b{float:none}.fin-block{margin-top:12px}.fin-check{display:flex;align-items:center;gap:10px}.fin-check input{width:20px;height:20px}.period-bar{flex-wrap:wrap}';
    document.head.appendChild(style);
    document.getElementById('btn-month').insertAdjacentHTML('beforebegin','<button class="period-btn" id="btn-week" onclick="setPeriod(\'week\')">За тиждень</button>');
    document.getElementById('month-controls').insertAdjacentHTML('afterend','<div class="period-picker" id="week-controls" style="display:none"><label for="report-week">Оберіть будь-який день тижня</label><input class="period-input" id="report-week" type="date" onchange="Finance.selectWeek()"><button class="period-btn" onclick="goToCurrentPeriod()">Цей тиждень</button></div>');
    document.getElementById('report-week').value = financeWeek;
    document.querySelector('#tab-report .actions').insertAdjacentHTML('afterend',
      '<div class="card"><details class="fin-detail"><summary style="font-size:16px;font-weight:700">Фінансовий підсумок</summary><div id="fin-ledger"></div>' +
      '<button class="btn btn-sub" style="width:100%;margin-top:8px" onclick="Finance.openPersonal()">+ Особиста витрата</button>' +
      '<details class="fin-detail"><summary>Рух коштів за датами</summary><div id="fin-cash"></div></details>' +
      '<details class="fin-detail"><summary>Спільні та нерозподілені витрати</summary><div id="fin-unassigned"></div></details></details></div>');
    document.querySelector('#c-net').closest('.split-col').insertAdjacentHTML('beforeend','<div class="fin-block" id="fin-courier"></div>');
    document.querySelector('#t-net').closest('.split-col').insertAdjacentHTML('beforeend','<div class="fin-block" id="fin-taxi"></div>');
    document.getElementById('expense-category-group').insertAdjacentHTML('beforeend',
      '<div class="form-group"><label for="e-service">Напрямок витрати</label><div class="select-wrap"><select id="e-service">' +
      Object.entries(services).map(([key,label])=>'<option value="'+key+'">'+esc(label)+'</option>').join('') + '</select></div></div>');
    const directionGroup = document.getElementById('e-service').closest('.form-group');
    document.getElementById('expense-category-group').prepend(directionGroup);
    document.getElementById('r-service').options[1].textContent = 'Кур’єр';
    document.getElementById('shift-fields').insertAdjacentHTML('beforeend',
      '<div class="form-group" id="courier-refund-group" style="display:none"><label for="m-courier-refund">Компенсація пального за зміну</label><div class="select-wrap"><select id="m-courier-refund"><option value="yes">Компенсує компанія</option><option value="no">Без компенсації</option></select></div><p class="fin-muted" id="courier-refund-help"></p></div>');
    document.getElementById('refuel-fields').insertAdjacentHTML('beforeend',
      '<div class="form-group" id="refuel-refund-group" style="display:none"><label for="r-courier-refund">Компенсація заправки</label><div class="select-wrap"><select id="r-courier-refund"><option value="yes">Компенсує компанія</option><option value="no">Без компенсації</option></select></div><p class="fin-muted" id="refuel-refund-help"></p></div>');
    document.getElementById('set-point-rate').closest('.form-group').insertAdjacentHTML('beforebegin',
      '<div class="form-group"><label for="set-courier-refund">Компенсація пального за замовчуванням</label><div class="select-wrap"><select id="set-courier-refund"><option value="yes">Компенсує компанія</option><option value="no">Без компенсації</option></select></div><p class="fin-muted">Для кожної нової зміни можна змінити окремо.</p></div>');
    document.getElementById('set-courier-refund').onchange = () => {
      state.settings.courierFuelReimbursedDefault = document.getElementById('set-courier-refund').value === 'yes';
      saveState();
    };
    document.getElementById('e-category').addEventListener('change', financeCategoryChange);
    document.getElementById('e-service').addEventListener('change', () => {
      fillCategories(document.getElementById('e-service').value,'');
      updateExpenseLabel();
      financeCategoryChange();
    });
    fillCategories('taxi','');
    document.getElementById('r-service').addEventListener('change', financeRefreshRefuel);
    document.getElementById('m-courier-refund').addEventListener('change', financeRefundHelp);
    document.getElementById('r-courier-refund').addEventListener('change', financeRefundHelp);
    financeRefundHelp();
    let previous = financePreviousRaw;
    if (previous) {
      const button = document.createElement('button');
      button.className = 'btn btn-sub';
      button.style.cssText = 'width:100%;margin-top:10px';
      button.textContent = 'Зберегти копію до оновлення';
      button.onclick = async () => {
        const file = new File([financePreviousRaw || previous], 'marshrut-kontrol-before-update.json', {type:'application/json'});
        if (navigator.share && navigator.canShare && navigator.canShare({files:[file]})) {
          try { await navigator.share({files:[file],title:'Копія до оновлення'}); return; }
          catch (err) { if (err.name === 'AbortError') return; }
        }
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),1000);
      };
      document.getElementById('backup-help').before(button);
    }
  }
  function selectFinanceWeek() {
    const value = document.getElementById('report-week').value;
    if (!value) return;
    financeWeek = weekStart(value);
    document.getElementById('report-week').value = financeWeek;
    render();
  }
  function financePeriodControls(p) {
    for (const key of ['day','week','month']) {
      document.getElementById('btn-'+key).classList.toggle('active',p===key);
      document.getElementById(key+'-controls').style.display = p===key ? 'flex' : 'none';
    }
  }
  function fillCategories(service, selected='other', preserveUnknown=false) {
    const select = document.getElementById('e-category');
    const options = (categorySets[service] || categorySets.unassigned).slice();
    if (preserveUnknown && selected && !options.includes(selected)) options.push(selected);
    const hint=new Option('Обрати','');hint.disabled=true;
    options.splice(options.indexOf('other'),1);options.push('other');
    select.replaceChildren(hint,...options.map(key=>new Option(names[key] || key,key)));
    select.value = options.includes(selected) ? selected : '';window.syncExpenseCategoryPicker?.();
  }
  function financeCategoryChange() {
    const category = document.getElementById('e-category').value, service = document.getElementById('e-service');
    if (category === 'taxi-topup' && service.value !== 'taxi') {
      service.value = 'taxi';
      fillCategories('taxi','taxi-topup');
    }
    service.disabled = false;
  }
  function financeRefreshRefuel() {
    document.getElementById('refuel-refund-group').style.display =
      document.getElementById('r-service').value === 'courier' ? 'block' : 'none';
  }
  function financeRefundHelp() {
    for (const [select,help] of [['m-courier-refund','courier-refund-help'],['r-courier-refund','refuel-refund-help']]) {
      document.getElementById(help).textContent = document.getElementById(select).value === 'yes'
        ? 'пальне не враховується у ваших витратах.'
        : 'вартість пального враховується у витратах.';
    }
  }
  function financeOpenModal(mode) {
    document.getElementById('courier-refund-group').style.display = mode === 'courier' ? 'block' : 'none';
    document.getElementById('m-courier-refund').value = state.settings.courierFuelReimbursedDefault === false ? 'no' : 'yes';
    document.getElementById('r-courier-refund').value = state.settings.courierFuelReimbursedDefault === false ? 'no' : 'yes';
    if (mode === 'refuel') document.getElementById('r-grade').value = '';
    financeRefundHelp();
    document.getElementById('e-service').value = mode === 'expense' ? 'taxi' : 'unassigned';
    if (mode === 'expense') fillCategories('taxi','');
    financeCategoryChange();
    financeRefreshRefuel();
  }
  function financeEditEntry(e) {
    if (e.type === 'courier') document.getElementById('m-courier-refund').value = reimbursed(e) ? 'yes' : 'no';
    if (e.type === 'refuel') {
      document.getElementById('r-courier-refund').value = e.fuelReimbursed === false ? 'no' : 'yes';
      document.getElementById('r-grade').value = e.fuelGrade || '';
      financeRefreshRefuel();
    }
    financeRefundHelp();
    if (e.type === 'expense') {
      const service = expenseService(e);
      document.getElementById('e-service').value = service;
      fillCategories(service,expenseCategory(e),true);
      financeCategoryChange();
    }
  }
  function financeSaveEntry(e, old) {
    if (e.type === 'courier') {
      e.courierFuelReimbursed = document.getElementById('m-courier-refund').value === 'yes';
      e.net = shiftNet(e);
    }
    if (e.type === 'expense') e.service = document.getElementById('e-service').value;
    if (e.type === 'refuel') {
      e.fuelGrade = document.getElementById('r-grade').value.trim();
      if (e.service === 'courier') e.fuelReimbursed = document.getElementById('r-courier-refund').value === 'yes';
    }
    return old ? {...old,...e} : e;
  }
  function openPersonal() {
    openModal('expense');
    document.getElementById('e-service').value = 'personal';
    fillCategories('personal','');
    updateExpenseLabel();
  }
  window.Finance = {setTax,taxUI,resetTax,due,taxOf,taxRows,init:initFinance, render:renderFinance, summary, inPeriod, periodControls:financePeriodControls,
    currentWeek:()=>{ financeWeek=weekStart(todayStr()); document.getElementById('report-week').value=financeWeek; },
    selectWeek:selectFinanceWeek, openModal:financeOpenModal, editEntry:financeEditEntry, saveEntry:financeSaveEntry,
    refreshRefuel:financeRefreshRefuel, openPersonal, categoryName, expenseCategory, expenseService, expenseDetails, resultAfterExpenses, shiftNet, reimbursed };
})();

