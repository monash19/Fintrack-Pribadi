/**
 * FINTRACK Personal v1.1.0
 * Optimized reads, idempotent writes, transaction edit and soft-delete.
 */
const APP = {
  NAME: 'FINTRACK', VERSION: '1.1.1', PROP_ID: 'FINTRACK_SPREADSHEET_ID',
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
  seedCategories_(ss);seedAccounts_(ss);
  return {ok:true,spreadsheetUrl:ss.getUrl(),message:'FINTRACK database siap. Skema diperbarui ke '+APP.VERSION};
}

function doGet(){return HtmlService.createHtmlOutputFromFile('Index').setTitle('FINTRACK — Personal Finance').addMetaTag('viewport','width=device-width, initial-scale=1');}

function getAppData(){
  const ss=db_(),data={};
  Object.keys(APP.SHEETS).filter(n=>!['IDEMPOTENCY','AUDIT_LOG'].includes(n)).forEach(n=>data[n.toLowerCase()]=rows_(ss.getSheetByName(n)));
  data.transactions=data.transactions.filter(t=>String(t.status||'ACTIVE')!=='VOID');
  ['accounts','categories','goals','assets'].forEach(k=>data[k]=data[k].filter(x=>String(x.active)!=='false'));
  data.summary=makeSummary_(data);data.databaseUrl=ss.getUrl();data.version=APP.VERSION;return data;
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
  const income=tx.filter(t=>t.type==='INCOME').reduce((s,t)=>s+number_(t.amount),0),expense=tx.filter(t=>t.type==='EXPENSE').reduce((s,t)=>s+number_(t.amount),0),byCategory={};
  tx.filter(t=>t.type==='EXPENSE').forEach(t=>byCategory[t.category||'Tanpa kategori']=(byCategory[t.category||'Tanpa kategori']||0)+number_(t.amount));
  return {income,expense,net:income-expense,count:tx.length,byCategory,transactions:tx};
}

function createBackup(){const ss=db_(),snapshot={created_at:new Date().toISOString(),spreadsheet_id:ss.getId(),sheets:{}};Object.keys(APP.SHEETS).forEach(n=>snapshot.sheets[n]=rows_(ss.getSheetByName(n)));const file=DriveApp.createFile('FINTRACK_BACKUP_'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyyMMdd_HHmmss')+'.json',JSON.stringify(snapshot,null,2),MimeType.PLAIN_TEXT);audit_(ss,'BACKUP','DATABASE',file.getId(),file.getUrl());return {ok:true,url:file.getUrl(),name:file.getName()};}

function getDashboard(filters){
  const ss=db_(),scope='PERSONAL',accounts=rows_(ss.getSheetByName('ACCOUNTS')).filter(a=>String(a.active)!=='false'&&a.scope===scope),transactions=rows_(ss.getSheetByName('TRANSACTIONS')).filter(t=>t.scope===scope&&String(t.status||'ACTIVE')!=='VOID'),budgets=rows_(ss.getSheetByName('BUDGETS')),goals=rows_(ss.getSheetByName('GOALS')).filter(g=>String(g.active)!=='false'&&g.scope===scope);
  const now=new Date(),y=now.getFullYear(),m=now.getMonth()+1,month=y+'-'+String(m).padStart(2,'0');let income=0,expense=0;
  const balanceMap={},budgetSpent={};accounts.forEach(a=>balanceMap[String(a.id)]=number_(a.opening_balance));
  transactions.forEach(t=>{
    const amount=number_(t.amount),aid=String(t.account_id),tid=String(t.to_account_id);
    if(t.type==='INCOME'&&balanceMap[aid]!==undefined)balanceMap[aid]+=amount;
    else if(t.type==='EXPENSE'&&balanceMap[aid]!==undefined)balanceMap[aid]-=amount;
    else if(t.type==='TRANSFER'){if(balanceMap[aid]!==undefined)balanceMap[aid]-=amount;if(balanceMap[tid]!==undefined)balanceMap[tid]+=amount;}
    const d=new Date(t.date);if(!isNaN(d)&&d.getFullYear()===y&&d.getMonth()+1===m){if(t.type==='INCOME')income+=amount;if(t.type==='EXPENSE'){expense+=amount;const k=String(t.category||'');budgetSpent[k]=(budgetSpent[k]||0)+amount;}}
  });
  const accountRows=accounts.map(a=>Object.assign({},a,{balance:balanceMap[String(a.id)]||0}));
  const budgetRows=budgets.filter(b=>b.period===month&&b.scope===scope).map(b=>{const spent=budgetSpent[String(b.category)]||0,limit=number_(b.limit_amount);return Object.assign({},b,{spent,remaining:limit-spent,percent:limit?spent/limit*100:0});});
  transactions.sort((a,b)=>new Date(b.date)-new Date(a.date));
  return {totalBalance:accountRows.reduce((s,a)=>s+a.balance,0),income,expense,net:income-expense,accounts:accountRows,budgets:budgetRows,goals,recent:transactions.slice(0,8),month};
}

function validateTransaction_(r,ss){
  r.scope=scope_(r.scope);if(!r.date||isNaN(new Date(r.date).getTime()))throw new Error('Tanggal transaksi tidak valid.');if(!['INCOME','EXPENSE','TRANSFER'].includes(r.type))throw new Error('Jenis transaksi tidak valid.');r.amount=positive_(r.amount);if(!r.account_id)throw new Error('Rekening sumber wajib dipilih.');
  const accounts=rows_(ss.getSheetByName('ACCOUNTS')),source=accounts.find(a=>String(a.id)===String(r.account_id)&&a.scope===r.scope&&String(a.active)!=='false');if(!source)throw new Error('Rekening sumber tidak ditemukan.');
  if(r.type==='TRANSFER'){const dest=accounts.find(a=>String(a.id)===String(r.to_account_id)&&a.scope===r.scope&&String(a.active)!=='false');if(!dest)throw new Error('Rekening tujuan tidak valid.');if(String(r.account_id)===String(r.to_account_id))throw new Error('Rekening asal dan tujuan harus berbeda.');r.category='';}
  else if(!r.category)throw new Error('Kategori wajib diisi.');
}
function makeSummary_(d){return {transactions:d.transactions.length,accounts:d.accounts.length,goals:d.goals.length,debts:d.debts.length,assets:d.assets.length};}
function seedCategories_(ss){const sh=ss.getSheetByName('CATEGORIES');if(sh.getLastRow()>1)return;const cats=[];['PERSONAL'].forEach(scope=>{[['INCOME','Gaji / Pendapatan'],['INCOME','Pendapatan Lain'],['INCOME','Penjualan'],['INCOME','Modal Masuk'],['EXPENSE','Makanan'],['EXPENSE','Transportasi'],['EXPENSE','Tagihan'],['EXPENSE','Belanja'],['EXPENSE','Kesehatan'],['EXPENSE','Pendidikan'],['EXPENSE','Operasional'],['EXPENSE','Marketing'],['EXPENSE','Sewa'],['EXPENSE','Gaji Karyawan'],['EXPENSE','Pajak'],['EXPENSE','Lain-lain']].forEach(c=>cats.push([Utilities.getUuid(),scope,c[0],c[1],true]));});sh.getRange(2,1,cats.length,cats[0].length).setValues(cats);}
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
