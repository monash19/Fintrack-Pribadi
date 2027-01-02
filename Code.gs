/**
 * FINTRACK Personal v1.1.0
 * Optimized reads, idempotent writes, transaction edit and soft-delete.
 */
const APP = {
  NAME: 'FINTRACK', VERSION: '2.2.4', PROP_ID: 'FINTRACK_SPREADSHEET_ID',
  SHEETS: {
    SETTINGS: ['key','value'],
    ACCOUNTS: ['id','scope','name','type','opening_balance','created_at','active'],
    CATEGORIES: ['id','scope','flow','name','active'],
    TRANSACTIONS: ['id','date','scope','type','account_id','to_account_id','category','description','amount','counterparty','reference','created_at','updated_at','status','deleted_at','deleted_reason'],
    BUDGETS: ['id','scope','period','category','limit_amount','created_at'],
    GOALS: ['id','scope','name','target_amount','current_amount','target_date','notes','created_at','active'],
    DEBTS: ['id','scope','kind','party','description','principal','paid_amount','due_date','status','created_at'],
    ASSETS: ['id','scope','name','category','current_value','acquired_date','notes','active'],
    AUDIT_LOG: ['id','timestamp','action','record_type','record_id','details'],
    IDEMPOTENCY: ['request_id','record_type','record_id','state','created_at']
  }
};

function setupFintrack() {
  const props=PropertiesService.getScriptProperties(); let id=props.getProperty(APP.PROP_ID), ss;
  if(id){try{ss=SpreadsheetApp.openById(id);}catch(e){ss=null;}}
  if(!ss){ss=SpreadsheetApp.create('FINTRACK Database');props.setProperty(APP.PROP_ID,ss.getId());}
  Object.keys(APP.SHEETS).forEach(name=>{
    let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);
    ensureHeaders_(sh,APP.SHEETS[name]);sh.setFrozenRows(1);
    sh.getRange(1,1,1,sh.getLastColumn()).setFontWeight('bold').setBackground('#173746').setFontColor('#ffffff');
  });
  const settings=ss.getSheetByName('SETTINGS');
  if(settings.getLastRow()<2)settings.getRange(2,1,3,2).setValues([['APP_VERSION',APP.VERSION],['CURRENCY','IDR'],['CREATED_AT',new Date().toISOString()]]);
  else {
    const settingRows=rows_(settings),versionRow=settingRows.findIndex(r=>r.key==='APP_VERSION');
    if(versionRow>=0)settings.getRange(versionRow+2,2).setValue(APP.VERSION);
    else settings.getRange(settings.getLastRow()+1,1,1,2).setValues([['APP_VERSION',APP.VERSION]]);
  }
  seedCategories_(ss);ensurePersonalCategories_(ss);seedAccounts_(ss);ensureDefaultSettings_(ss);
  ss.setSpreadsheetTimeZone('Asia/Jakarta');
  return {ok:true,spreadsheetUrl:ss.getUrl(),message:'FINTRACK database siap. Skema diperbarui ke '+APP.VERSION};
}

function doGet(){return HtmlService.createHtmlOutputFromFile('Index').setTitle('FINTRACK — Personal Finance').addMetaTag('viewport','width=device-width, initial-scale=1');}

function getAppData(){
  const ss=db_(),data={};
  ['CATEGORIES','TRANSACTIONS','DEBTS','ACCOUNTS'].forEach(n=>data[n.toLowerCase()]=rows_(ss.getSheetByName(n)));
  data.transactions=data.transactions.filter(t=>String(t.status||'ACTIVE')!=='VOID');
  ['accounts','categories'].forEach(k=>data[k]=data[k].filter(x=>String(x.active)!=='false'));
  data.settings=settingsMap_(ss);data.openingBalance=number_((data.accounts.find(a=>a.scope==='PERSONAL')||{}).opening_balance);
  data.summary={transactions:data.transactions.length,debts:data.debts.length};data.databaseUrl=ss.getUrl();data.version=APP.VERSION;return data;
}

function saveRecord(type,payload){
  const allowed=['ACCOUNTS','TRANSACTIONS','BUDGETS','GOALS','DEBTS','ASSETS'];
  type=String(type||'').toUpperCase();if(!allowed.includes(type))throw new Error('Jenis data tidak diizinkan.');
  payload=payload||{};const requestId=String(payload.request_id||'');
  if(type==='TRANSACTIONS'&&!requestId)throw new Error('Identitas permintaan tidak ditemukan. Tutup formulir dan coba kembali.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const ss=db_();
    if(requestId){
      const prior=findIdempotency_(ss,requestId);
      if(prior){
        const existing=findRecordById_(ss.getSheetByName(type),prior.record_id);
        if(existing)return {ok:true,id:prior.record_id,duplicate:true,message:'Permintaan ini sudah tersimpan sebelumnya.'};
        removeIdempotency_(ss,requestId);
      }
    }
    const sh=ss.getSheetByName(type),headers=APP.SHEETS[type],id=payload.id||Utilities.getUuid(),now=new Date().toISOString();
    const old=findRecordById_(sh,id)||{};
    if(type==='TRANSACTIONS'&&old.status==='VOID')throw new Error('Transaksi yang sudah dibatalkan tidak dapat diedit. Buat transaksi baru jika diperlukan.');
    const record=Object.assign({},old,payload,{id:id});delete record.request_id;
    if(!old.created_at)record.created_at=now;
    if(type==='TRANSACTIONS'){
      record.updated_at=now;record.status='ACTIVE';record.deleted_at='';record.deleted_reason='';validateTransaction_(record,ss);
    }
    if(type==='ACCOUNTS'){record.scope=scope_(record.scope);record.active=true;record.opening_balance=number_(record.opening_balance);}
    if(type==='BUDGETS'){record.scope=scope_(record.scope);record.limit_amount=positive_(record.limit_amount);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(record.period||''))throw new Error('Periode anggaran harus YYYY-MM.');}
    if(type==='GOALS'){record.scope=scope_(record.scope);record.target_amount=positive_(record.target_amount);record.current_amount=number_(record.current_amount);record.active=true;}
    if(type==='DEBTS'){record.scope=scope_(record.scope);record.principal=positive_(record.principal);record.paid_amount=number_(record.paid_amount);if(record.paid_amount<0||record.paid_amount>record.principal)throw new Error('Pembayaran harus antara nol dan nominal pokok.');record.status=record.paid_amount>=record.principal?'LUNAS':'BERJALAN';}
    if(type==='ASSETS'){record.scope=scope_(record.scope);record.current_value=number_(record.current_value);record.active=true;}
    if(requestId)writeIdempotency_(ss,requestId,type,id,'PROCESSING');
    writeRecord_(sh,headers,record);
    if(type==='DEBTS')syncDebtPayment_(ss,old,record);
    audit_(ss,old.id?'UPDATE':'CREATE',type,id,JSON.stringify({scope:record.scope||'',description:record.description||record.name||''}));
    if(requestId)updateIdempotencyState_(ss,requestId,'DONE');
    return {ok:true,id:id,duplicate:false};
  }catch(err){throw err;}finally{lock.releaseLock();}
}

function deleteRecord(type,id,reason){
  type=String(type||'').toUpperCase();if(!['TRANSACTIONS','ACCOUNTS','BUDGETS','GOALS','DEBTS','ASSETS'].includes(type))throw new Error('Jenis data tidak diizinkan.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const ss=db_(),sh=ss.getSheetByName(type),found=findRecordLocation_(sh,id);if(!found)throw new Error('Data tidak ditemukan.');
    if(type==='TRANSACTIONS'){
      const r=found.record;if(r.status==='VOID')return {ok:true,alreadyVoided:true};
      const headers=headerNames_(sh),statusCol=headers.indexOf('status')+1,deletedAtCol=headers.indexOf('deleted_at')+1,reasonCol=headers.indexOf('deleted_reason')+1,updatedCol=headers.indexOf('updated_at')+1;
      sh.getRange(found.row,statusCol).setValue('VOID');sh.getRange(found.row,deletedAtCol).setValue(new Date().toISOString());sh.getRange(found.row,reasonCol).setValue(String(reason||'Dibatalkan oleh pengguna'));if(updatedCol>0)sh.getRange(found.row,updatedCol).setValue(new Date().toISOString());
      audit_(ss,'VOID','TRANSACTIONS',id,String(reason||'Dibatalkan oleh pengguna'));
      return {ok:true,softDeleted:true};
    }
    if(type==='ACCOUNTS'){
      const used=rows_(ss.getSheetByName('TRANSACTIONS')).some(t=>String(t.account_id)===String(id)||String(t.to_account_id)===String(id));
      if(used)throw new Error('Rekening sudah digunakan transaksi. Nonaktifkan, jangan hapus.');
    }
    sh.deleteRow(found.row);audit_(ss,'DELETE',type,id,'Record deleted');return {ok:true};
  }finally{lock.releaseLock();}
}

function getVoidedTransactions(){const sh=db_().getSheetByName('TRANSACTIONS');return rows_(sh).filter(t=>String(t.status)==='VOID').sort((a,b)=>String(b.deleted_at||'').localeCompare(String(a.deleted_at||'')));}

function restoreTransaction(id){
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{const ss=db_(),sh=ss.getSheetByName('TRANSACTIONS'),found=findRecordLocation_(sh,id);if(!found)throw new Error('Transaksi tidak ditemukan.');if(found.record.status!=='VOID')return {ok:true,alreadyActive:true};
    const h=headerNames_(sh);sh.getRange(found.row,h.indexOf('status')+1).setValue('ACTIVE');sh.getRange(found.row,h.indexOf('deleted_at')+1).setValue('');sh.getRange(found.row,h.indexOf('deleted_reason')+1).setValue('');sh.getRange(found.row,h.indexOf('updated_at')+1).setValue(new Date().toISOString());audit_(ss,'RESTORE','TRANSACTIONS',id,'Transaksi dipulihkan');return {ok:true};
  }finally{lock.releaseLock();}
}

function getReport(filters){
  const data=getAppData(),f=filters||{},scope=f.scope||'ALL',period=f.period||'month',now=new Date(),year=Number(f.year)||now.getFullYear(),month=Number(f.month)||now.getMonth()+1;
  const tx=data.transactions.filter(t=>{const d=new Date(t.date);if(isNaN(d))return false;if(scope!=='ALL'&&t.scope!==scope)return false;if(period==='year')return d.getFullYear()===year;if(period==='month')return d.getFullYear()===year&&d.getMonth()+1===month;return true;});
  const income=tx.filter(t=>t.type==='INCOME').reduce((s,t)=>s+number_(t.amount),0),expense=tx.filter(t=>t.type==='EXPENSE').reduce((s,t)=>s+number_(t.amount),0),byCategory={},byIncomeCategory={};
  tx.filter(t=>t.type==='EXPENSE').forEach(t=>byCategory[t.category||'Tanpa kategori']=(byCategory[t.category||'Tanpa kategori']||0)+number_(t.amount));
  tx.filter(t=>t.type==='INCOME').forEach(t=>byIncomeCategory[t.category||'Tanpa kategori']=(byIncomeCategory[t.category||'Tanpa kategori']||0)+number_(t.amount));
  return {income,expense,net:income-expense,count:tx.length,byCategory,byIncomeCategory,transactions:tx};
}

function settingsMap_(ss){
  const sh=ss.getSheetByName('SETTINGS'),out={};
  rows_(sh).forEach(r=>out[String(r.key)]=r.value);
  return Object.assign({APP_VERSION:APP.VERSION,CURRENCY:'IDR',TIMEZONE:'Asia/Jakarta',WEEK_START:'MONDAY',REFRESH_SECONDS:'60',DEFAULT_TYPE:'EXPENSE',START_DATE:Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd')},out);
}
function ensureDefaultSettings_(ss){
  const sh=ss.getSheetByName('SETTINGS'),existing=settingsMap_(ss),defaults={CURRENCY:'IDR',TIMEZONE:'Asia/Jakarta',WEEK_START:'MONDAY',REFRESH_SECONDS:'60',DEFAULT_TYPE:'EXPENSE',START_DATE:Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd')};
  Object.keys(defaults).forEach(k=>{if(existing[k]===undefined||existing[k]==='')setSetting_(sh,k,defaults[k]);});
  setSetting_(sh,'APP_VERSION',APP.VERSION);
}
function setSetting_(sh,key,value){
  const last=sh.getLastRow();if(last>=2){const vals=sh.getRange(2,1,last-1,2).getValues();for(let i=0;i<vals.length;i++){if(String(vals[i][0])===String(key)){sh.getRange(i+2,2).setValue(value);return;}}}
  sh.getRange(sh.getLastRow()+1,1,1,2).setValues([[key,value]]);
}
function saveAppSettings(payload){
  payload=payload||{};const ss=db_(),sh=ss.getSheetByName('SETTINGS');
  const refresh=String(payload.REFRESH_SECONDS||'60');if(!['30','60','120','300'].includes(refresh))throw new Error('Interval penyegaran tidak valid.');
  const week=String(payload.WEEK_START||'MONDAY');if(!['MONDAY','SUNDAY'].includes(week))throw new Error('Awal minggu tidak valid.');
  const def=String(payload.DEFAULT_TYPE||'EXPENSE');if(!['INCOME','EXPENSE'].includes(def))throw new Error('Jenis transaksi default tidak valid.');
  const start=String(payload.START_DATE||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||isNaN(new Date(start+'T00:00:00').getTime()))throw new Error('Tanggal mulai pencatatan tidak valid.');
  const opening=number_(payload.OPENING_BALANCE);if(opening<0)throw new Error('Saldo awal tidak boleh negatif.');
  setSetting_(sh,'CURRENCY','IDR');setSetting_(sh,'TIMEZONE','Asia/Jakarta');setSetting_(sh,'WEEK_START',week);setSetting_(sh,'REFRESH_SECONDS',refresh);setSetting_(sh,'DEFAULT_TYPE',def);setSetting_(sh,'START_DATE',start);
  const accounts=ss.getSheetByName('ACCOUNTS'),rows=rows_(accounts),primary=rows.find(a=>a.scope==='PERSONAL');
  if(primary){const found=findRecordLocation_(accounts,primary.id);const h=headerNames_(accounts);accounts.getRange(found.row,h.indexOf('opening_balance')+1).setValue(opening);}
  setSetting_(sh,'OPENING_BALANCE',String(opening));ss.setSpreadsheetTimeZone('Asia/Jakarta');
  return {ok:true,settings:settingsMap_(ss),openingBalance:opening};
}
function addCategory(flow,name){
  flow=String(flow||'').toUpperCase();name=String(name||'').trim();
  if(!['INCOME','EXPENSE'].includes(flow))throw new Error('Jenis kategori tidak valid.');
  if(!name||name.length>40)throw new Error('Nama kategori wajib diisi dan maksimal 40 karakter.');
  const ss=db_(),sh=ss.getSheetByName('CATEGORIES'),existing=rows_(sh);
  if(existing.some(x=>x.scope==='PERSONAL'&&x.flow===flow&&String(x.name).toLowerCase()===name.toLowerCase()&&String(x.active)!=='false'))throw new Error('Kategori tersebut sudah tersedia.');
  sh.appendRow([Utilities.getUuid(),'PERSONAL',flow,name,true]);return {ok:true};
}
function resetFinancialData(openingBalance,confirmation){
  if(String(confirmation||'')!=='RESET FINTRACK')throw new Error('Konfirmasi tidak cocok. Ketik RESET FINTRACK untuk melanjutkan.');
  const opening=number_(openingBalance);if(opening<0)throw new Error('Saldo awal tidak boleh negatif.');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try{
    const ss=db_();
    ['TRANSACTIONS','DEBTS','BUDGETS','GOALS','ASSETS','IDEMPOTENCY'].forEach(name=>{const sh=ss.getSheetByName(name);if(sh&&sh.getLastRow()>1)sh.deleteRows(2,sh.getLastRow()-1);});
    const acc=ss.getSheetByName('ACCOUNTS');if(acc.getLastRow()>1)acc.deleteRows(2,acc.getLastRow()-1);
    acc.appendRow([Utilities.getUuid(),'PERSONAL','Saldo Gabungan','CASH',opening,new Date().toISOString(),true]);
    const settings=ss.getSheetByName('SETTINGS');setSetting_(settings,'OPENING_BALANCE',String(opening));
    audit_(ss,'RESET','FINANCIAL_DATA','ALL',JSON.stringify({opening_balance:opening,reset_at:new Date().toISOString()}));
    return {ok:true,openingBalance:opening,message:'Pencatatan keuangan baru berhasil dimulai.'};
  }finally{lock.releaseLock();}
}

function getDashboard(filters){
  const ss=db_(),transactions=rows_(ss.getSheetByName('TRANSACTIONS')).filter(t=>t.scope==='PERSONAL'&&String(t.status||'ACTIVE')!=='VOID');
  const accounts=rows_(ss.getSheetByName('ACCOUNTS')).filter(a=>a.scope==='PERSONAL'&&String(a.active)!=='false');
  const now=new Date(),tz='Asia/Jakarta',today=Utilities.formatDate(now,tz,'yyyy-MM-dd');
  const y=Number(Utilities.formatDate(now,tz,'yyyy')),m=Number(Utilities.formatDate(now,tz,'M')),month=y+'-'+String(m).padStart(2,'0');
  const monday=new Date(now);monday.setHours(0,0,0,0);const weekStartPref=String(settingsMap_(ss).WEEK_START||'MONDAY');monday.setDate(monday.getDate()-(weekStartPref==='SUNDAY'?monday.getDay():(monday.getDay()+6)%7));
  const weekStart=Utilities.formatDate(monday,tz,'yyyy-MM-dd');
  let totalBalance=accounts.reduce((sum,a)=>sum+number_(a.opening_balance),0),income=0,expense=0,todayExpense=0,weekExpense=0,todayIncome=0;
  const byCategory={},dailyWeek={},monthly=[];
  for(let i=5;i>=0;i--){const dt=new Date(y,m-1-i,1);monthly.push({key:Utilities.formatDate(dt,tz,'yyyy-MM'),label:Utilities.formatDate(dt,tz,'MMM'),income:0,expense:0});}
  const monthIndex={};monthly.forEach((x,i)=>monthIndex[x.key]=i);
  transactions.forEach(t=>{
    const amount=number_(t.amount),key=String(t.date||'').slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return;
    if(t.type==='INCOME')totalBalance+=amount;if(t.type==='EXPENSE')totalBalance-=amount;
    if(key===today){if(t.type==='EXPENSE')todayExpense+=amount;if(t.type==='INCOME')todayIncome+=amount;}
    if(key>=weekStart&&key<=today&&t.type==='EXPENSE'){weekExpense+=amount;dailyWeek[key]=(dailyWeek[key]||0)+amount;}
    const mk=key.slice(0,7);if(mk===month){if(t.type==='INCOME')income+=amount;if(t.type==='EXPENSE'){expense+=amount;const cat=String(t.category||'Tanpa kategori');byCategory[cat]=(byCategory[cat]||0)+amount;}}
    if(monthIndex[mk]!==undefined){if(t.type==='INCOME')monthly[monthIndex[mk]].income+=amount;if(t.type==='EXPENSE')monthly[monthIndex[mk]].expense+=amount;}
  });
  transactions.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const weekDaily=[];for(let i=0;i<7;i++){const dt=new Date(monday);dt.setDate(monday.getDate()+i);const key=Utilities.formatDate(dt,tz,'yyyy-MM-dd');weekDaily.push({date:key,label:Utilities.formatDate(dt,tz,'EEE'),expense:dailyWeek[key]||0,isToday:key===today});}
  return {totalBalance,income,expense,net:income-expense,todayExpense,todayIncome,weekExpense,byCategory,recent:transactions.slice(0,8),month,today,weekStart,monthly,weekDaily};
}

function syncDebtPayment_(ss,oldRecord,newRecord){
  const before=oldRecord&&oldRecord.id?number_(oldRecord.paid_amount):0;
  const after=number_(newRecord.paid_amount),delta=after-before;
  if(!delta)return;
  const accounts=rows_(ss.getSheetByName('ACCOUNTS')).filter(a=>a.scope==='PERSONAL'&&String(a.active)!=='false');
  if(!accounts.length)throw new Error('Saldo gabungan belum tersedia. Jalankan reset/pengaturan awal terlebih dahulu.');
  const kind=String(newRecord.kind||'DEBT'),isDebt=kind==='DEBT';
  const flow=delta>0?(isDebt?'EXPENSE':'INCOME'):(isDebt?'INCOME':'EXPENSE');
  const category=isDebt?(flow==='EXPENSE'?'Pembayaran utang':'Koreksi pembayaran utang'):(flow==='INCOME'?'Pembayaran piutang':'Koreksi pembayaran piutang');
  const amount=Math.abs(delta),now=new Date(),id=Utilities.getUuid();
  const tx={id:id,date:Utilities.formatDate(now,'Asia/Jakarta','yyyy-MM-dd'),scope:'PERSONAL',type:flow,account_id:accounts[0].id,to_account_id:'',category:category,description:(delta>0?'Pembayaran ':'Koreksi pembayaran ')+(isDebt?'utang kepada ':'piutang dari ')+(newRecord.party||'pihak terkait'),amount:amount,counterparty:newRecord.party||'',reference:'DEBT:'+newRecord.id,created_at:now.toISOString(),updated_at:now.toISOString(),status:'ACTIVE',deleted_at:'',deleted_reason:''};
  validateTransaction_(tx,ss);writeRecord_(ss.getSheetByName('TRANSACTIONS'),APP.SHEETS.TRANSACTIONS,tx);
  audit_(ss,'SYNC_PAYMENT','TRANSACTIONS',id,'Terhubung dengan catatan utang/piutang '+newRecord.id);
}

function validateTransaction_(r,ss){
  // Transaksi pada aplikasi ini selalu berada dalam ruang PERSONAL.
  // Form transaksi tidak mengirim field scope, jadi tetapkan default PERSONAL
  // jika field tidak disertakan; nilai lain yang dikirim tetap divalidasi.
  r.scope=scope_(r.scope || 'PERSONAL');if(!r.date||isNaN(new Date(r.date).getTime()))throw new Error('Tanggal transaksi tidak valid.');if(!['INCOME','EXPENSE','TRANSFER'].includes(r.type))throw new Error('Jenis transaksi tidak valid.');r.amount=positive_(r.amount);if(!r.account_id)throw new Error('Rekening sumber wajib dipilih.');
  const accounts=rows_(ss.getSheetByName('ACCOUNTS')),source=accounts.find(a=>String(a.id)===String(r.account_id)&&a.scope===r.scope&&String(a.active)!=='false');if(!source)throw new Error('Rekening sumber tidak ditemukan.');
  if(r.type==='TRANSFER'){const dest=accounts.find(a=>String(a.id)===String(r.to_account_id)&&a.scope===r.scope&&String(a.active)!=='false');if(!dest)throw new Error('Rekening tujuan tidak valid.');if(String(r.account_id)===String(r.to_account_id))throw new Error('Rekening asal dan tujuan harus berbeda.');r.category='';}
  else if(!r.category)throw new Error('Kategori wajib diisi.');
}
function makeSummary_(d){return {transactions:d.transactions.length,accounts:d.accounts.length,goals:d.goals.length,debts:d.debts.length,assets:d.assets.length};}
function seedCategories_(ss){const sh=ss.getSheetByName('CATEGORIES');if(sh.getLastRow()>1)return;const cats=[];['PERSONAL'].forEach(scope=>{[['INCOME','Kerja (Part-time)'],['INCOME','Saku dari Orang Tua'],['INCOME','Pemasukan Lain'],['EXPENSE','Makanan'],['EXPENSE','Transportasi'],['EXPENSE','Pendidikan'],['EXPENSE','Kebutuhan Pribadi'],['EXPENSE','Tagihan'],['EXPENSE','Kesehatan'],['EXPENSE','Hiburan'],['EXPENSE','Pembayaran utang'],['EXPENSE','Lain-lain'],['INCOME','Pembayaran piutang']].forEach(c=>cats.push([Utilities.getUuid(),scope,c[0],c[1],true]));});sh.getRange(2,1,cats.length,cats[0].length).setValues(cats);}

function ensurePersonalCategories_(ss){
 const sh=ss.getSheetByName('CATEGORIES'),existing=rows_(sh),wanted=[['INCOME','Kerja (Part-time)'],['INCOME','Saku dari Orang Tua'],['INCOME','Pemasukan Lain'],['EXPENSE','Makanan'],['EXPENSE','Transportasi'],['EXPENSE','Pendidikan'],['EXPENSE','Kebutuhan Pribadi'],['EXPENSE','Tagihan'],['EXPENSE','Kesehatan'],['EXPENSE','Hiburan'],['EXPENSE','Pembayaran utang'],['INCOME','Pembayaran piutang'],['EXPENSE','Lain-lain']];
 const add=wanted.filter(x=>!existing.some(r=>r.scope==='PERSONAL'&&r.flow===x[0]&&r.name===x[1])).map(x=>[Utilities.getUuid(),'PERSONAL',x[0],x[1],true]);
 if(add.length)sh.getRange(sh.getLastRow()+1,1,add.length,5).setValues(add);
}

function seedAccounts_(ss){const sh=ss.getSheetByName('ACCOUNTS');if(sh.getLastRow()>1)return;sh.getRange(2,1,1,7).setValues([[Utilities.getUuid(),'PERSONAL','Kas Utama','CASH',0,new Date().toISOString(),true]]);}
function db_(){const id=PropertiesService.getScriptProperties().getProperty(APP.PROP_ID);if(!id)throw new Error('Database belum dibuat. Jalankan setupFintrack() terlebih dahulu.');return SpreadsheetApp.openById(id);}
function ensureHeaders_(sh,expected){if(sh.getLastRow()===0){sh.getRange(1,1,1,expected.length).setValues([expected]);return;}const current=headerNames_(sh);const missing=expected.filter(h=>!current.includes(h));if(missing.length)sh.getRange(1,current.length+1,1,missing.length).setValues([missing]);}
function headerNames_(sh){if(!sh||sh.getLastColumn()===0)return [];return sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);}
function rows_(sh){if(!sh||sh.getLastRow()<2)return [];const headers=headerNames_(sh),vals=sh.getRange(2,1,sh.getLastRow()-1,headers.length).getValues();return vals.map(row=>{const o={};headers.forEach((h,i)=>o[h]=row[i] instanceof Date?row[i].toISOString():row[i]);return o;});}
function findRecordLocation_(sh,id){if(!sh||sh.getLastRow()<2)return null;const headers=headerNames_(sh),idCol=headers.indexOf('id')+1;if(!idCol)return null;const cell=sh.getRange(2,idCol,sh.getLastRow()-1,1).createTextFinder(String(id)).matchEntireCell(true).findNext();if(!cell)return null;const row=cell.getRow(),values=sh.getRange(row,1,1,headers.length).getValues()[0],record={};headers.forEach((h,i)=>record[h]=values[i] instanceof Date?values[i].toISOString():values[i]);return {row,record};}
function findRecordById_(sh,id){const x=findRecordLocation_(sh,id);return x?x.record:null;}
function writeRecord_(sh,expectedHeaders,record){
  // Always write according to the actual header order in the user's existing sheet.
  // This protects older v1.0 databases where migration columns were appended.
  const actualHeaders=headerNames_(sh);
  const missing=expectedHeaders.filter(h=>!actualHeaders.includes(h));
  if(missing.length)throw new Error('Skema database belum lengkap. Jalankan setupFintrack() terlebih dahulu.');
  const values=actualHeaders.map(h=>record[h]===undefined?'':record[h]);
  const found=findRecordLocation_(sh,record.id);
  if(found)sh.getRange(found.row,1,1,actualHeaders.length).setValues([values]);
  else sh.getRange(sh.getLastRow()+1,1,1,actualHeaders.length).setValues([values]);
}
function findIdempotency_(ss,key){const sh=ss.getSheetByName('IDEMPOTENCY');if(sh.getLastRow()<2)return null;const cell=sh.getRange(2,1,sh.getLastRow()-1,1).createTextFinder(String(key)).matchEntireCell(true).findNext();if(!cell)return null;const v=sh.getRange(cell.getRow(),1,1,5).getValues()[0];return {row:cell.getRow(),record_type:v[1],record_id:v[2],state:v[3]};}
function writeIdempotency_(ss,key,type,id,state){const sh=ss.getSheetByName('IDEMPOTENCY');sh.getRange(sh.getLastRow()+1,1,1,5).setValues([[key,type,id,state,new Date().toISOString()]]);}
function updateIdempotencyState_(ss,key,state){const x=findIdempotency_(ss,key);if(x)ss.getSheetByName('IDEMPOTENCY').getRange(x.row,4).setValue(state);}
function removeIdempotency_(ss,key){const x=findIdempotency_(ss,key);if(x)ss.getSheetByName('IDEMPOTENCY').deleteRow(x.row);}
function audit_(ss,action,type,id,details){const sh=ss.getSheetByName('AUDIT_LOG');sh.getRange(sh.getLastRow()+1,1,1,6).setValues([[Utilities.getUuid(),new Date().toISOString(),action,type,id,details||'']]);}
function scope_(s){s=String(s||'').toUpperCase();if(s!=='PERSONAL')throw new Error('FINTRACK hanya menerima ruang PERSONAL.');return s;}
function number_(v){const n=Number(v);return isFinite(n)?n:0;}
function positive_(v){const n=number_(v);if(n<=0)throw new Error('Nominal harus lebih besar dari nol.');return n;}
