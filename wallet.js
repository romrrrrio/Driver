(() => {
  const incomeNames = {salary:'Зарплата',advance:'Аванс',other:'Інше надходження'};
  let editSnapshot, mode = '', editingId = null, fixedDirection = 'withdraw';
  const n = v => Number(v)||0;
  const fmt = v => n(v).toLocaleString('uk-UA',{minimumFractionDigits:1,maximumFractionDigits:1})+' ₴';
  const esc = v => escapeHtml(String(v ?? ''));
  function incomeName(e) { return incomeNames[e.category] || incomeNames.other; }
  function key(d) { return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
  function lastCompleteMonth() {
    const d = new Date();
    return key(new Date(d.getFullYear(),d.getMonth()-1,1)).slice(0,7);
  }
  function monthEnd(month) {
    const d = new Date(month+'-01T12:00:00');
    return key(new Date(d.getFullYear(),d.getMonth()+1,0));
  }
  function monthLabel(month) {
    return new Intl.DateTimeFormat('uk-UA',{month:'long',year:'numeric'}).format(new Date(month+'-01T12:00:00'));
  }
  function balanceAt(date,skipId=null,source=state) {
    const opening = source.settings.walletOpening || null;
    if (opening && date < opening.from) return {free:0,savings:0,available:false};
    const entries = source.entries.filter(e=>e.id !== skipId && e.date && e.date <= date && (!opening || e.date >= opening.from));
    const flows = Finance.summary(entries);
    let free = opening ? n(opening.free) : 0, savings = opening ? n(opening.savings) : 0;
    free += flows.cashIncome - flows.cashExpenses;
    for (const e of entries) if (e.type === 'saving') {
      const amount = n(e.amount);
      if (e.direction === 'withdraw') { free += amount; savings -= amount; }
      else { free -= amount; savings += amount; }
    }
    return {free,savings,available:true};
  }
  function validSavings(entries,opening=state.settings.walletOpening) {
    let balance = opening ? n(opening.savings) : 0;
    const moves = entries.filter(e=>e.type==='saving' && (!opening || e.date>=opening.from))
      .slice().sort((a,b)=>String(a.date).localeCompare(String(b.date)) || (a.direction==='withdraw')-(b.direction==='withdraw'));
    for (const e of moves) {
      balance += e.direction === 'withdraw' ? -n(e.amount) : n(e.amount);
      if (balance < -0.000001) return false;
    }
    return true;
  }
  function init() {
    const style = document.createElement('style');
    style.textContent = '.nav-item{flex:1 1 auto;min-width:0;font-size:clamp(9px,2.65vw,12px);padding:4px 1px}.nav-icon{font-size:18px}.wallet-balances{display:grid;grid-template-columns:1fr 1fr;gap:8px}.wallet-balances>div{background:var(--card2);border-radius:12px;padding:12px}.wallet-balances small{color:var(--muted);display:block}.wallet-balances b{font-size:18px;display:block;margin-top:4px}.wallet-actions{display:grid;gap:8px;margin-top:12px}.wallet-actions .btn{width:100%}.wallet-modal .form-group{margin:12px 0}.wallet-modal select,.wallet-modal input{width:100%}.wallet-intro{color:var(--muted);font-size:14px;line-height:1.5;margin:6px 0 14px}.wallet-secondary{display:flex;gap:8px}.wallet-secondary .btn{flex:1}';
    document.head.appendChild(style);
    document.getElementById('wallet-page').innerHTML =
      '<div class="card"><h2 style="font-size:19px">Гаманець</h2><p class="wallet-intro">Ваші кошти на сьогодні за записаними операціями.</p>'+
      '<div class="wallet-balances"><div><small>Вільні кошти</small><b id="wallet-free">0 ₴</b></div><div><small>Заощадження</small><b id="wallet-savings">0 ₴</b></div></div>'+
      '<div class="fin-row fin-total"><span>Загальний баланс</span><b id="wallet-total">0 ₴</b></div><p class="fin-muted" id="wallet-note"></p><div id="wallet-stock"></div>'+
      '<div class="wallet-actions"><div class="wallet-secondary"><button class="btn btn-courier" onclick="Wallet.open(\'income\')">+ Надходження</button>'+
      '<button class="btn btn-sub" onclick="Finance.openPersonal()">+ Витрата</button></div>'+
      '<button class="btn btn-sub" onclick="Wallet.open(\'close-month\')">Відкласти залишок, почати новий місяць</button>'+
      '<p class="fin-muted">Після підтвердження вільний залишок завершеного місяця перейде в заощадження. Записи збережуться.</p>'+
      '<button class="btn btn-sub" onclick="Wallet.open(\'transfer\')">Переказати на баланс місяця</button>'+
      '<p class="fin-muted">Якщо потрібні кошти на велику витрату, переведіть частину заощаджень у вільні кошти.</p></div></div>'+
      '<div class="card"><h3 style="font-size:16px">Поточний місяць</h3><div id="wallet-month-summary"></div>'+
      '<button class="btn btn-sub" style="width:100%;margin-top:8px" onclick="Wallet.showAnalytics()">Переглянути фінансові деталі</button></div>'+
      '<div class="card"><details class="fin-detail"><summary>Налаштувати початковий баланс</summary>'+
      '<p class="fin-muted">Задайте кошти на початок обраного дня, якщо ведете облік із середини місяця.</p>'+
      '<button class="btn btn-sub" style="width:100%" onclick="Wallet.open(\'opening\')">Змінити початковий баланс</button></details></div>';
    document.body.insertAdjacentHTML('beforeend',
      '<div class="modal wallet-modal" id="wallet-modal"><div class="modal-box"><div class="modal-head"><h2 id="wallet-title"></h2><button class="close-btn" onclick="Wallet.close()">✕</button></div>'+
      '<form id="wallet-form"><div class="form-group" id="wallet-date-group"><label for="wallet-date">Дата</label><input type="date" id="wallet-date"></div>'+
      '<div class="form-group" id="wallet-month-group"><label for="wallet-month">Завершений місяць</label><input type="month" id="wallet-month"></div>'+
      '<div class="form-group" id="wallet-income-group"><label for="wallet-category">Вид надходження</label><select id="wallet-category"><option value="salary">Зарплата</option><option value="advance">Аванс</option><option value="other">Інше надходження</option></select></div>'+
      '<div class="form-group" id="wallet-amount-group"><label for="wallet-amount">Сума (₴)</label><input id="wallet-amount" type="number" min="0.01" step="0.01"></div>'+
      '<div id="wallet-opening-group"><div class="form-group"><label for="wallet-opening-free">Вільні кошти на початок дня (₴)</label><input id="wallet-opening-free" type="number" step="0.01"></div>'+
      '<div class="form-group"><label for="wallet-opening-savings">Заощадження на початок дня (₴)</label><input id="wallet-opening-savings" type="number" min="0" step="0.01"></div></div>'+
      '<div class="form-group" id="wallet-name-group"><label for="wallet-name">Назва або примітка</label><input id="wallet-name" maxlength="120"></div>'+
      '<p class="fin-muted" id="wallet-help"></p><button type="submit" class="btn btn-courier" style="width:100%" id="wallet-submit">Зберегти</button></form></div></div>');
    document.getElementById('wallet-form').addEventListener('submit', save);
    document.getElementById('wallet-date').addEventListener('change', updateHelp);
    document.getElementById('wallet-month').addEventListener('change', updateHelp);
    setupFinanceDetails();
  }
  function setupFinanceDetails() {
    const section=document.createElement('div');
    section.className='card';
    section.id='wallet-analytics';
    section.innerHTML='<h3 style="font-size:16px">Фінансова аналітика</h3>'+
      '<p class="fin-muted">Оберіть період для витрат, надходжень і заправок. Цей період також використовується на головній.</p>'+
      '<div class="period-bar"><button class="period-btn" data-wallet-period="day" onclick="Wallet.selectPeriod(\'day\')">День</button>'+
      '<button class="period-btn" data-wallet-period="week" onclick="Wallet.selectPeriod(\'week\')">Тиждень</button>'+
      '<button class="period-btn" data-wallet-period="month" onclick="Wallet.selectPeriod(\'month\')">Місяць</button></div>'+
      '<div class="period-picker"><label for="wallet-period-date">Оберіть період</label><input class="period-input" type="date" id="wallet-period-date" onchange="Wallet.selectDate()">'+
      '<input class="period-input" type="month" id="wallet-period-month" onchange="Wallet.selectDate()"></div><div id="wallet-finance-details"></div>';
    document.getElementById('wallet-page').appendChild(section);
    const target=document.getElementById('wallet-finance-details');
    const ledger=document.getElementById('fin-ledger').closest('.card');
    const fuel=document.getElementById('c-fuel-used-liters').closest('.card');
    const refuels=document.getElementById('report-refuels').closest('.card');
    const expenses=document.createElement('div');
    expenses.className='card';
    expenses.innerHTML='<h3 style="font-size:16px">Витрати за період</h3><div id="wallet-expense-list"></div>';
    target.append(expenses,ledger,document.getElementById('home-expense-detail'),refuels,fuel);
  }
  function selectPeriod(period) { setPeriod(period); }
  function selectDate() {
    if (currentPeriod==='month') {
      const value=document.getElementById('wallet-period-month').value;
      if (value) { reportMonth=value; renderAppPeriod(); }
    } else {
      const value=document.getElementById('wallet-period-date').value;
      if (!value) return;
      if (currentPeriod==='week') { document.getElementById('report-week').value=value; Finance.selectWeek(); }
      else { reportDay=value; renderAppPeriod(); }
    }
  }
  function renderAppPeriod() { setPeriod(currentPeriod); }
  function showAnalytics() { document.getElementById('wallet-analytics').scrollIntoView({behavior:'smooth',block:'start'}); }
function fuelPayments(entries){
 const fills=entries.filter(e=>e.type==='refuel').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 if(!fills.length)return '';
 const {paidFuel,returnedFuel}=Finance.summary(fills);
 const row=(name,value)=>'<div class="fin-row"><span style="min-width:0;overflow-wrap:anywhere">'+esc(name)+'</span><b>'+esc(fmt(value))+'</b></div>';
 return '<details class="fin-detail"><summary>Заправки та заряджання ('+fills.length+') · '+esc(fmt(paidFuel-returnedFuel))+' власним коштом</summary>'+
 row('Оплачено',paidFuel)+row('Компенсовано',returnedFuel)+
 '<p class="fin-muted">У гаманці враховано оплату за чеком. Пробіг повторно грошей не списує.</p>'+
 fills.map(e=>{
   const service=e.service==='courier'?'Кур’єр':e.service==='taxi'?'Таксі':e.service==='personal'?'Особисті':'Без напрямку';
   const label=[String(e.date||'').split('-').reverse().join('.'),service,e.station].filter(Boolean).join(' · ');
   return row(label,-n(e.amount))+(e.service==='courier'&&e.fuelReimbursed!==false?row('Повернула компанія',n(e.amount)):'');
 }).join('')+'</details>';
}
function stockValue(){
 let total=0,unknown=false,lines='';
 for(const [service,label] of [['Courier','Кур’єр'],['Taxi','Таксі']]){
  for(const [kind,meta] of Object.entries(ENERGY_TYPES)){
   const rate=state.settings['energyRates'+service]?.[kind];
   const stock=n(rate?.stock),price=n(rate?.price);
   if(stock<=0)continue;
   if(price>0)total+=stock*price;else unknown=true;
   const amount=stock.toLocaleString('uk-UA',{minimumFractionDigits:1,maximumFractionDigits:1});
   lines+='<div class="fin-row"><span>'+esc(label+' · '+meta.label+' · '+amount+' '+meta.unit)+'</span><b>'+esc(price>0?fmt(stock*price):'Ціну не задано')+'</b></div>';
  }
 }
 return lines?'<details class="fin-detail"><summary>Вартість запасу пального й заряду'+(unknown?'':' ≈ '+esc(fmt(total)))+'</summary>'+lines+
 '<p class="fin-muted">Оцінка за поточними цінами в налаштуваннях, включно з компенсованим пальним. До балансу і заробітку не додається.</p></details>':'';
}
  function render() {
    const periodEntries=state.entries.filter(Finance.inPeriod);
    const expenses=periodEntries.filter(e=>e.type==='expense');
    document.getElementById('wallet-stock').innerHTML=stockValue();
    const total=expenses.reduce((sum,e)=>sum+n(e.amount),0);
    const groups=[['taxi','Таксі'],['courier','Кур’єр'],['personal','Особисті'],['shared','Спільні'],['unassigned','Без напрямку']];
    const expenseList=document.getElementById('wallet-expense-list');
    expenseList.innerHTML=fuelPayments(periodEntries)+Finance.taxRows(periodEntries)+'<div class="fin-row"><span>Окремо внесені витрати ('+expenses.length+')</span><b>'+esc(fmt(total))+'</b></div>'+
      '<p class="fin-muted">Поповнення рахунку таксі показано серед записів окремо як переказ.</p>'+
      groups.map(([service,label])=>{
        const items=expenses.filter(e=>Finance.expenseService(e)===service);
        if (!items.length) return '';
        const amount=items.reduce((sum,e)=>sum+n(e.amount),0);
        return '<details class="fin-detail"><summary>'+esc(label)+' ('+items.length+') <b>'+esc(fmt(amount))+'</b></summary>'+
          items.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(e=>
            '<div class="fin-row"><span>'+esc(String(e.date||'').split('-').reverse().join('.')+' · '+Finance.categoryName(e)+(e.name?' · '+e.name:''))+
            '</span><b>'+esc(fmt(e.amount))+'</b><button class="edit-btn" aria-label="Редагувати" onclick="editEntryAt('+state.entries.indexOf(e)+')"><svg class="mk-glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16 17 3Q18 2 19 3L21 5Q22 6 21 7L8 20 3 21ZM15 5 19 9"/></svg></button></div>').join('')+
          (service==='unassigned'?'<p class="fin-muted">Відредагуйте запис, щоб вказати напрямок. Ці суми вже враховані в загальному результаті.</p>':'')+'</details>';
      }).join('')+(expenses.length||periodEntries.some(e=>e.type==='refuel')?'':'<p class="fin-muted">За обраний період записів витрат немає. Спробуйте обрати місяць.</p>');
    document.querySelectorAll('[data-wallet-period]').forEach(b=>b.classList.toggle('active',b.dataset.walletPeriod===currentPeriod));
    const date=document.getElementById('wallet-period-date'), monthInput=document.getElementById('wallet-period-month');
    date.style.display=currentPeriod==='month'?'none':'block';
    monthInput.style.display=currentPeriod==='month'?'block':'none';
    date.value=currentPeriod==='week'?document.getElementById('report-week').value:reportDay;
    monthInput.value=reportMonth;
    const b = balanceAt(todayStr());
    document.getElementById('wallet-free').textContent = b.available ? fmt(b.free) : '—';
    document.getElementById('wallet-savings').textContent = b.available ? fmt(b.savings) : '—';
    document.getElementById('wallet-total').textContent = b.available ? fmt(b.free+b.savings) : '—';
    document.getElementById('wallet-note').textContent = (b.free < 0 ? 'Вільний баланс від’ємний. Перевірте початковий баланс і записи. ' : '')+
      'Оплата заправки зменшує вільні кошти, компенсація повертає їх. Пробіг впливає тільки на заробіток. Рахунок агрегатора окремий.';
    const today = todayStr(), month = today.slice(0,7), entries = state.entries.filter(e=>String(e.date||'').startsWith(month) && e.date<=today);
    const result = Finance.summary(entries);
    document.getElementById('wallet-month-summary').innerHTML =
      '<div class="fin-row"><span>Заробіток після витрат</span><b>'+esc(fmt(Finance.resultAfterExpenses(result.groups)))+'</b></div>'+
      '<div class="fin-row"><span>Зміна коштів у гаманці</span><b>'+esc(fmt(result.cashIncome-result.cashExpenses))+'</b></div>'+
      '<details class="fin-detail"><summary>Чому суми різні?</summary>'+
      '<div class="fin-row"><span>Пальне за пробігом власним коштом</span><b>'+esc(fmt(result.fuel))+'</b></div>'+
      '<div class="fin-row"><span>Заправки після компенсацій</span><b>'+esc(fmt(result.paidFuel-result.returnedFuel))+'</b></div>'+
      '<p class="fin-muted">Заробіток враховує вартість пального за пробігом. Зміна коштів показує надходження мінус платежі з початку місяця, включно із заправками й поповненнями рахунку таксі. Перекази між вільними коштами та заощадженнями не змінюють загальну суму.</p></details>';
  }
  function showReport() {
    reportMonth=todayStr().slice(0,7);
    setPeriod('month');
    switchTab('report');
  }
  function open(kind, entry=null) {
    mode=kind; editingId=entry ? entry.id : null; editSnapshot=JSON.stringify(kind==='opening'?state.settings.walletOpening:entry);
    fixedDirection=entry?.direction || 'withdraw';
    const opening=state.settings.walletOpening, closing=kind==='close-month';
    document.getElementById('wallet-title').textContent =
      kind==='opening' ? 'Початковий баланс' : kind==='income' ? (entry?'Редагувати надходження':'Додати надходження') :
      closing ? 'Відкласти залишок, почати новий місяць' : kind==='transfer' ? 'Переказати на баланс місяця' : 'Редагувати переказ';
    document.getElementById('wallet-date').value = entry?.date || (kind==='opening' && opening ? opening.from : todayStr());
    const month = document.getElementById('wallet-month');
    month.max=lastCompleteMonth(); month.value=entry?.closeMonth || lastCompleteMonth();
    document.getElementById('wallet-category').value=entry?.category || 'salary';
    document.getElementById('wallet-amount').value=entry?.amount || '';
    document.getElementById('wallet-name').value=entry?.name || '';
    document.getElementById('wallet-opening-free').value=opening?.free ?? 0;
    document.getElementById('wallet-opening-savings').value=opening?.savings ?? 0;
    const display = (id,show) => {
      const group=document.getElementById(id);
      group.style.display=show?'block':'none';
      group.querySelectorAll('input,select').forEach(control=>control.disabled=!show);
    };
    display('wallet-date-group',!closing); display('wallet-month-group',closing);
    display('wallet-income-group',kind==='income'); display('wallet-opening-group',kind==='opening');
    display('wallet-amount-group',kind!=='opening'); display('wallet-name-group',kind==='income'||kind==='transfer'||kind==='saving-edit');
    document.getElementById('wallet-amount').readOnly=closing;
    document.getElementById('wallet-submit').textContent=closing?'Відкласти залишок':kind==='transfer'?'Переказати':'Зберегти';
    document.getElementById('wallet-modal').classList.add('open');
    updateHelp();
  }
  function updateHelp() {
    const help=document.getElementById('wallet-help');
    if (mode==='opening') {
      help.textContent='Суми на початок обраного дня. Записи з цієї дати включно змінюють баланс. Старі звіти залишаться доступними.';
    } else if (mode==='close-month') {
      const month=document.getElementById('wallet-month').value;
      const b=month ? balanceAt(monthEnd(month),editingId) : {available:false};
      const amount=b.available ? Math.max(0,b.free) : 0;
      document.getElementById('wallet-amount').value=String(amount);
      help.textContent=month && b.available ? 'На кінець '+monthLabel(month)+' у заощадження перейде '+fmt(amount)+
        '. Новий місяць почнеться без перенесеного вільного залишку. Пізніші записи залишаться на балансі.' :
        'Оберіть завершений місяць після початку обліку.';
    } else if (mode==='transfer' || mode==='saving-edit') {
      const date=document.getElementById('wallet-date').value, b=date?balanceAt(date,editingId):{available:false};
      help.textContent=b.available ? 'Заощадження на цю дату: '+fmt(b.savings)+'. Переказ змінює розподіл коштів, загальний баланс залишається тим самим.' :
        'Дата раніше початкового балансу.';
    } else help.textContent='Надходження збільшують вільні кошти. Заробіток із записаних змін уже враховано.';
  }
  function close() { document.getElementById('wallet-modal').classList.remove('open'); mode=''; editingId=null; }
  function save(event) {
    event.preventDefault();
    if ((editingId!=null && JSON.stringify(state.entries.find(e=>e.id===editingId))!==editSnapshot) || (mode==='opening' && JSON.stringify(state.settings.walletOpening)!==editSnapshot)) return alert('Поки ви редагували, дані змінилися на іншому пристрої. Закрийте форму та перевірте актуальний запис в історії.');
    const before=JSON.stringify(state);
    let date=document.getElementById('wallet-date').value;
    if (mode==='close-month') {
      const month=document.getElementById('wallet-month').value;
      if (!month || month>lastCompleteMonth()) return alert('Оберіть завершений місяць.');
      if (state.entries.some(e=>e.type==='saving' && e.closeMonth===month && e.id!==editingId)) return alert('Цей місяць уже закрито. Переказ можна змінити в історії.');
      date=monthEnd(month);
    }
    if (!date) return;
    if (mode==='opening') {
      const free=Number(document.getElementById('wallet-opening-free').value), savings=Number(document.getElementById('wallet-opening-savings').value);
      if (date>todayStr() || !Number.isFinite(free) || !Number.isFinite(savings) || savings<0) return alert('Перевірте дату та суми.');
      const opening={from:date,free,savings};
      if (!validSavings(state.entries,opening)) return alert('Початкових заощаджень недостатньо для записаних переказів.');
      state.settings.walletOpening=opening;
    } else {
      const old=state.entries.find(e=>e.id===editingId);
      const id=old?old.id:(typeof crypto!=='undefined' && crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random());
      const name=document.getElementById('wallet-name').value.trim();
      let record;
      if (mode==='income') {
        const amount=Number(document.getElementById('wallet-amount').value);
        if (!(amount>0) || !Number.isFinite(amount)) return alert('Вкажіть коректну суму.');
        record={id,type:'income',date,amount,category:document.getElementById('wallet-category').value,name};
      } else {
        const b=balanceAt(date,editingId);
        if (date>todayStr() || !b.available) return alert('Оберіть дату від початку обліку до сьогодні.');
        const direction=mode==='close-month'?'deposit':mode==='transfer'?'withdraw':fixedDirection;
        const amount=mode==='close-month'?Math.max(0,b.free):Number(document.getElementById('wallet-amount').value);
        if (!(amount>0) || !Number.isFinite(amount)) return alert('Немає коштів для переказу.');
        if (amount>(direction==='deposit'?b.free:b.savings)+0.000001) return alert('На цю дату недостатньо коштів.');
        if (mode==='close-month') {
          const current=balanceAt(todayStr(),editingId);
          if (current.available && current.free-amount < -0.005 &&
              !confirm('Після переказу сьогоднішній вільний баланс буде від’ємним. Продовжити?')) return;
        }
        const month=mode==='close-month'?document.getElementById('wallet-month').value:old?.closeMonth;
        record={id,type:'saving',date,amount,direction,name:mode==='close-month'?'Залишок за '+month:name};
        if (month) record.closeMonth=month;
        const updated=state.entries.filter(e=>e.id!==id).concat(record);
        if (!validSavings(updated)) return alert('Переказ зробить заощадження від’ємними у пізнішому записі.');
      }
      if (old) state.entries[state.entries.findIndex(e=>e.id===id)]={...old,...record};
      else state.entries.unshift(record);
    }
    if (!saveState()) { state=JSON.parse(before); return; }
    close();
  }
  function edit(entry) {
    if (entry.type==='income') open('income',entry);
    else if (entry.closeMonth) open('close-month',entry);
    else open('saving-edit',entry);
  }
  function canDelete(entry) {
    if (entry?.type!=='saving' || validSavings(state.entries.filter(e=>e.id!==entry.id))) return true;
    alert('Спочатку виправте пізніші перекази із заощаджень.'); return false;
  }
  function historyItem(e,index) {
    const title=e.type==='income'?incomeName(e):e.direction==='withdraw'?'На баланс місяця':'До заощаджень';
    const amount=(e.type==='income'||e.direction==='withdraw'?'+':'−')+fmt(e.amount);
    return '<div class="hist-item"><div><b>'+esc(title)+(e.name?' · '+esc(e.name):'')+'</b><div class="fin-muted">'+esc(e.date||'')+'</div></div>'+
      '<div class="entry-controls"><b>'+esc(amount)+'</b><button class="edit-btn" aria-label="Редагувати" onclick="editEntryAt('+index+')"><svg class="mk-glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16 17 3Q18 2 19 3L21 5Q22 6 21 7L8 20 3 21ZM15 5 19 9"/></svg></button>'+
      '<button class="del-btn" aria-label="Видалити" onclick="deleteEntryAt('+index+')"><svg class="mk-glyph" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6H21M9 6V3H15V6M5 6 6 19Q6 21 8 21H16Q18 21 18 19L19 6M10 10V17M14 10V17"/></svg></button></div></div>';
  }
  window.Wallet={balanceAt,init,render,open,close,edit,canDelete,historyItem,incomeName,showReport,showAnalytics,selectPeriod,selectDate};
})();

