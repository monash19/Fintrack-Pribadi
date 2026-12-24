/**
 * FINTRACK v1.0 — Personal & Business Finance Manager
 * Google Apps Script Web App + Google Sheets
 *
 * SETUP:
 * 1) Create a standalone Apps Script project at https://script.google.com
 * 2) Add Code.gs and Index.html from this package.
 * 3) Run setupFintrack() once and authorize.
 * 4) Deploy > New deployment > Web app.
 */
const APP = {
  NAME: 'FINTRACK',
  VERSION: '1.0.0',
  PROP_ID: 'FINTRACK_SPREADSHEET_ID',
  SHEETS: {
    SETTINGS: ['key','value'],
    ACCOUNTS: ['id','scope','name','type','opening_balance','created_at','active'],
    CATEGORIES: ['id','scope','flow','name','active'],
    TRANSACTIONS: ['id','date','scope','type','account_id','to_account_id','category','description','amount','counterparty','reference','created_at','updated_at'],
    BUDGETS: ['id','scope','period','category','limit_amount','created_at'],
    GOALS: ['id','scope','name','target_amount','current_amount','target_date','notes','created_at','active'],
    DEBTS: ['id','scope','kind','party','description','principal','paid_amount','due_date','status','created_at'],
    ASSETS: ['id','scope','name','category','current_value','acquired_date','notes','active'],
    AUDIT_LOG: ['id','timestamp','action','record_type','record_id','details']
  }
};

function setupFintrack() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty(APP.PROP_ID);
  let ss;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('FINTRACK Database');
    props.setProperty(APP.PROP_ID, ss.getId());
  }
  Object.keys(APP.SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = APP.SHEETS[name];
    if (sh.getLastRow() === 0) sh.getRange(1,1,1,headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#173746').setFontColor('#ffffff');
  });
  const defaults = [
    ['APP_VERSION', APP.VERSION],
    ['CURRENCY','IDR'],
    ['CREATED_AT', new Date().toISOString()]
  ];
  const settings = ss.getSheetByName('SETTINGS');
  if (settings.getLastRow() < 2) settings.getRange(2,1,defaults.length,2).setValues(defaults);
  seedCategories_(ss);
  seedAccounts_(ss);
  return {ok:true, spreadsheetUrl:ss.getUrl(), message:'FINTRACK database siap digunakan.'};
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('FINTRACK — Finance Manager')
    .addMetaTag('viewport','width=device-width, initial-scale=1');
}

function getAppData() {
  const ss = db_();
  const data = {};
  Object.keys(APP.SHEETS).forEach(name => data[name.toLowerCase()] = rows_(ss.getSheetByName(name)));
  data.accounts = data.accounts.filter(x => String(x.active) !== 'false');
  data.categories = data.categories.filter(x => String(x.active) !== 'false');
  data.goals = data.goals.filter(x => String(x.active) !== 'false');
  data.assets = data.assets.filter(x => String(x.active) !== 'false');
  data.summary = makeSummary_(data);
  data.databaseUrl = ss.getUrl();
  data.version = APP.VERSION;
  return data;
}

function saveRecord(type, payload) {
  const allowed = ['ACCOUNTS','TRANSACTIONS','BUDGETS','GOALS','DEBTS','ASSETS'];
  type = String(type || '').toUpperCase();
  if (!allowed.includes(type)) throw new Error('Jenis data tidak diizinkan.');
  payload = payload || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = db_(), sh = ss.getSheetByName(type), headers = APP.SHEETS[type];
    const id = payload.id || Utilities.getUuid();
    const now = new Date().toISOString();
    const all = rows_(sh);
    const existingIndex = all.findIndex(r => String(r.id) === String(id));
    const old = existingIndex >= 0 ? all[existingIndex] : {};
    const record = Object.assign({}, old, payload, {id:id});
    if (!old.created_at) record.created_at = now;
    if (type === 'TRANSACTIONS') {
      record.updated_at = now;
      validateTransaction_(record);
    }
    if (type === 'ACCOUNTS') {
      record.scope = scope_(record.scope); record.active = true;
      record.opening_balance = number_(record.opening_balance);
    }
    if (type === 'BUDGETS') {
      record.scope = scope_(record.scope);
      record.limit_amount = positive_(record.limit_amount);
      if (!record.period || !/^\d{4}-\d{2}$/.test(record.period)) throw new Error('Periode anggaran harus YYYY-MM.');
    }
    if (type === 'GOALS') {
      record.scope = scope_(record.scope);
      record.target_amount = positive_(record.target_amount);
      record.current_amount = number_(record.current_amount);
      record.active = true;
    }
    if (type === 'DEBTS') {
      record.scope = scope_(record.scope);
      record.principal = positive_(record.principal);
      record.paid_amount = number_(record.paid_amount);
      if (record.paid_amount > record.principal) throw new Error('Pembayaran melebihi nilai pokok.');
      record.status = record.paid_amount >= record.principal ? 'LUNAS' : 'BERJALAN';
    }
    if (type === 'ASSETS') {
      record.scope = scope_(record.scope);
      record.current_value = number_(record.current_value);
      record.active = true;
    }
    const values = headers.map(h => record[h] === undefined ? '' : record[h]);
    if (existingIndex >= 0) sh.getRange(existingIndex+2,1,1,headers.length).setValues([values]);
    else sh.appendRow(values);
    audit_(ss,'SAVE',type,id,JSON.stringify({scope:record.scope || '',name:record.name || record.description || ''}));
    return {ok:true,id:id};
  } finally { lock.releaseLock(); }
}

function deleteRecord(type, id) {
  type = String(type || '').toUpperCase();
  if (!['ACCOUNTS','TRANSACTIONS','BUDGETS','GOALS','DEBTS','ASSETS'].includes(type)) throw new Error('Jenis data tidak diizinkan.');
  const ss=db_(), sh=ss.getSheetByName(type), all=rows_(sh);
  const index=all.findIndex(r=>String(r.id)===String(id));
  if(index<0) throw new Error('Data tidak ditemukan.');
  if(type==='ACCOUNTS') {
    const used=rows_(ss.getSheetByName('TRANSACTIONS')).some(t=>String(t.account_id)===String(id)||String(t.to_account_id)===String(id));
    if(used) throw new Error('Rekening sudah digunakan transaksi. Nonaktifkan, jangan hapus.');
  }
  sh.deleteRow(index+2);
  audit_(ss,'DELETE',type,id,'Record deleted');
  return {ok:true};
}

function getReport(filters) {
  const data=getAppData(), f=filters||{};
  const scope=f.scope||'ALL', period=f.period||'month';
  const now=new Date(), year=Number(f.year)||now.getFullYear(), month=Number(f.month)||now.getMonth()+1;
  const tx=data.transactions.filter(t=>{
    const d=new Date(t.date);
    if(isNaN(d)) return false;
    if(scope!=='ALL' && t.scope!==scope) return false;
    if(period==='year') return d.getFullYear()===year;
    if(period==='month') return d.getFullYear()===year && d.getMonth()+1===month;
    return true;
  });
  const income=tx.filter(t=>t.type==='INCOME').reduce((s,t)=>s+number_(t.amount),0);
  const expense=tx.filter(t=>t.type==='EXPENSE').reduce((s,t)=>s+number_(t.amount),0);
  const byCategory={};
  tx.filter(t=>t.type==='EXPENSE').forEach(t=>byCategory[t.category||'Tanpa kategori']=(byCategory[t.category||'Tanpa kategori']||0)+number_(t.amount));
  return {income,expense,net:income-expense,count:tx.length,byCategory,transactions:tx};
}

function createBackup() {
  const ss=db_();
  const snapshot={created_at:new Date().toISOString(),spreadsheet_id:ss.getId(),sheets:{}};
  Object.keys(APP.SHEETS).forEach(n=>snapshot.sheets[n]=rows_(ss.getSheetByName(n)));
  const file=DriveApp.createFile('FINTRACK_BACKUP_'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyyMMdd_HHmmss')+'.json',JSON.stringify(snapshot,null,2),MimeType.PLAIN_TEXT);
  audit_(ss,'BACKUP','DATABASE',file.getId(),file.getUrl());
  return {ok:true,url:file.getUrl(),name:file.getName()};
}

function getDashboard(filters) {
  const d=getAppData(), f=filters||{}, scope=f.scope||'ALL';
  const tx=d.transactions.filter(t=>scope==='ALL'||t.scope===scope);
  const now=new Date(), y=now.getFullYear(), m=now.getMonth()+1;
  const current=tx.filter(t=>{const x=new Date(t.date);return x.getFullYear()===y&&x.getMonth()+1===m;});
  const sum=(arr,type)=>arr.filter(t=>t.type===type).reduce((s,t)=>s+number_(t.amount),0);
  const income=sum(current,'INCOME'), expense=sum(current,'EXPENSE');
  const balances=d.accounts.filter(a=>scope==='ALL'||a.scope===scope).map(a=>{
    const related=tx.filter(t=>String(t.account_id)===String(a.id)||String(t.to_account_id)===String(a.id));
    let bal=number_(a.opening_balance);
    related.forEach(t=>{
      const amount=number_(t.amount);
      if(t.type==='INCOME'&&String(t.account_id)===String(a.id)) bal+=amount;
      if(t.type==='EXPENSE'&&String(t.account_id)===String(a.id)) bal-=amount;
      if(t.type==='TRANSFER') {
        if(String(t.account_id)===String(a.id)) bal-=amount;
        if(String(t.to_account_id)===String(a.id)) bal+=amount;
      }
    });
    return Object.assign({},a,{balance:bal});
  });
  const totalBalance=balances.reduce((s,a)=>s+a.balance,0);
  const monthKey=y+'-'+String(m).padStart(2,'0');
  const budgets=d.budgets.filter(b=>b.period===monthKey&&(scope==='ALL'||b.scope===scope)).map(b=>{
    const spent=current.filter(t=>t.type==='EXPENSE'&&t.scope===b.scope&&t.category===b.category).reduce((s,t)=>s+number_(t.amount),0);
    return Object.assign({},b,{spent:spent,remaining:number_(b.limit_amount)-spent,percent:number_(b.limit_amount)?spent/number_(b.limit_amount)*100:0});
  });
  return {totalBalance,income,expense,net:income-expense,accounts:balances,budgets,goals:d.goals.filter(g=>scope==='ALL'||g.scope===scope),recent:tx.sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,8),month:monthKey};
}

function validateTransaction_(r) {
  r.scope=scope_(r.scope);
  if(!r.date) throw new Error('Tanggal transaksi wajib diisi.');
  if(!['INCOME','EXPENSE','TRANSFER'].includes(r.type)) throw new Error('Jenis transaksi tidak valid.');
  r.amount=positive_(r.amount);
  if(!r.account_id) throw new Error('Rekening sumber wajib dipilih.');
  const ss=db_(), accounts=rows_(ss.getSheetByName('ACCOUNTS'));
  const source=accounts.find(a=>String(a.id)===String(r.account_id)&&a.scope===r.scope&&String(a.active)!=='false');
  if(!source) throw new Error('Rekening sumber tidak ditemukan pada ruang keuangan ini.');
  if(r.type==='TRANSFER') {
    const dest=accounts.find(a=>String(a.id)===String(r.to_account_id)&&a.scope===r.scope&&String(a.active)!=='false');
    if(!dest) throw new Error('Rekening tujuan tidak valid.');
    if(String(r.account_id)===String(r.to_account_id)) throw new Error('Rekening asal dan tujuan harus berbeda.');
  }
  if(r.type!=='TRANSFER'&&!r.category) throw new Error('Kategori wajib diisi.');
}

function makeSummary_(d) {
  return {transactions:d.transactions.length,accounts:d.accounts.length,goals:d.goals.length,debts:d.debts.length,assets:d.assets.length};
}
function seedCategories_(ss) {
  const sh=ss.getSheetByName('CATEGORIES');
  if(sh.getLastRow()>1)return;
  const cats=[];
  ['PERSONAL'].forEach(scope=>{
    [['INCOME','Gaji / Pendapatan'],['INCOME','Pendapatan Lain'],['INCOME','Penjualan'],['INCOME','Modal Masuk'],['EXPENSE','Makanan'],['EXPENSE','Transportasi'],['EXPENSE','Tagihan'],['EXPENSE','Belanja'],['EXPENSE','Kesehatan'],['EXPENSE','Pendidikan'],['EXPENSE','Operasional'],['EXPENSE','Marketing'],['EXPENSE','Sewa'],['EXPENSE','Gaji Karyawan'],['EXPENSE','Pajak'],['EXPENSE','Lain-lain']].forEach(c=>cats.push([Utilities.getUuid(),scope,c[0],c[1],true]));
  });
  sh.getRange(2,1,cats.length,cats[0].length).setValues(cats);
}
function seedAccounts_(ss) {
  const sh=ss.getSheetByName('ACCOUNTS');
  if(sh.getLastRow()>1)return;
  const rows=[
    [Utilities.getUuid(),'PERSONAL','Kas Utama','CASH',0,new Date().toISOString(),true]
  ];
  sh.getRange(2,1,rows.length,rows[0].length).setValues(rows);
}
function db_() {
  const id=PropertiesService.getScriptProperties().getProperty(APP.PROP_ID);
  if(!id) throw new Error('Database belum dibuat. Jalankan setupFintrack() terlebih dahulu.');
  return SpreadsheetApp.openById(id);
}
function rows_(sh) {
  if(!sh||sh.getLastRow()<2)return [];
  const vals=sh.getRange(2,1,sh.getLastRow()-1,sh.getLastColumn()).getValues();
  const headers=APP.SHEETS[sh.getName()];
  return vals.map(row=>{const o={};headers.forEach((h,i)=>o[h]=row[i] instanceof Date?row[i].toISOString():row[i]);return o;});
}
function scope_(s){s=String(s||'').toUpperCase();if(s!=='PERSONAL')throw new Error('FINTRACK versi pribadi hanya menerima ruang PERSONAL.');return s;}
function number_(v){const n=Number(v);return isFinite(n)?n:0;}
function positive_(v){const n=number_(v);if(n<=0)throw new Error('Nominal harus lebih besar dari nol.');return n;}
function audit_(ss,action,type,id,details){ss.getSheetByName('AUDIT_LOG').appendRow([Utilities.getUuid(),new Date().toISOString(),action,type,id,details||'']);}
