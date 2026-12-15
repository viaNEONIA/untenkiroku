'use strict';
const $=id=>document.getElementById(id), KEY='mileage-records-v2', LEGACY_KEY='mileage-records-v1';
const {dateOf,weekday,okRecord,decode,ascending,delta,duration,timeText,localTime,daily,csv}=Core;
const dateNow=()=>dateOf(Date.now());
let records=[],trip=null,storageError=false;
try{let raw=localStorage.getItem(KEY);if(raw!==null){({records,trip}=decode(JSON.parse(raw)))}else{let old=localStorage.getItem(LEGACY_KEY);if(old!==null)({records,trip}=decode(JSON.parse(old)))}}catch(e){storageError=true}
let editing=null,source=null,selection=null,drag=null,ocrBusy=false,worker=null,photoGeneration=0;
const sorted=()=>[...records].sort(ascending);
const format=n=>n.toLocaleString('ja-JP',{maximumFractionDigits:1});
const distanceText=n=>n===null?'算出不可':format(n)+' km';
function persist(next,nextTrip=trip,recover=false){
  if(storageError&&!recover){alert('保存済みデータを読み込めません。出力画面から有効なバックアップを復元してください。');return false}
  try{localStorage.setItem(KEY,JSON.stringify({schema:2,records:next,trip:nextTrip}));records=next;trip=nextTrip;storageError=false;return true}catch(e){alert('端末への保存に失敗しました。空き容量や保存設定を確認してください。');return false}
}
function syncDrive(){
  const running=trip&&trip.end===null, pending=trip&&trip.end!==null;
  $('driveState').textContent=running?'計測中':pending?'記録待ち':'待機中';
  $('driveElapsed').textContent=trip?timeText(duration(trip.start,Math.max(trip.start,trip.end??Date.now()))):'00:00:00';
  $('driveDetails').textContent=trip?(running?'開始 '+localTime(trip.start)+'（アプリを閉じても計測継続）':'開始 '+localTime(trip.start)+' ／ 終了 '+localTime(trip.end)):'出発前に運転開始を押してください。';
  $('driveStart').hidden=!!trip||editing!==null;
  $('driveStart').disabled=storageError||ocrBusy;
  $('driveStop').hidden=!running;
  $('driveCancel').hidden=!trip;
  $('form').hidden=!!running;
  let old=records.find(r=>r.id===editing);
  const start=old?old.driveStart:pending?trip.start:null,end=old?old.driveEnd:pending?trip.end:null;
  $('recordDriveTime').hidden=start==null;
  $('recordDriveTime').textContent=start==null?'':'運転時間 '+timeText(duration(start,end));
}
$('driveStart').onclick=()=>{
  if(trip||editing!==null||ocrBusy)return;
  if(($('odo').value!==''||$('fuelCheck').checked)&&!confirm('未保存の入力を消去して運転を開始しますか？'))return;
  if(persist(records,{start:Date.now(),end:null})){resetForm();$('savedResult').hidden=true;syncDrive();toast('運転を開始しました')}
};
$('driveStop').onclick=()=>{
  if(!trip||trip.end!==null)return;const now=Date.now();
  if(now<trip.start){alert('端末の時刻が開始時刻より前です。端末の時刻を確認してください。');return}
  if(persist(records,{start:trip.start,end:now})){resetForm();syncDrive();toast('運転終了。距離計を記録してください。')}
};
$('driveCancel').onclick=()=>{if(!trip||!confirm('今回の運転時間の計測を取り消しますか？ 保存済みの記録は残ります。'))return;if(persist(records,null)){resetForm();syncDrive();toast('計測を取り消しました')}};
setInterval(syncDrive,1000);
window.addEventListener('pageshow',syncDrive);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncDrive()});
let toastTimer;function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2600)}
function page(p){for(const name of ['record','history','export']){$(name+'Page').hidden=name!==p;document.querySelector('[data-page='+name+']').setAttribute('aria-current',name===p?'page':'false')}if(p==='history')renderHistory();window.scrollTo(0,0)}
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>page(b.dataset.page)));
function refresh(){const list=sorted(),r=list.at(-1),prev=list.at(-2);$('latest').textContent=r?format(r.odo):'—';$('latestDate').textContent=r?r.date+'（'+weekday(r.date)+'）':'記録なし';$('latestDistance').textContent=r&&prev?distanceText(delta(r.odo,prev.odo)):'—';renderHistory();checkWarning();syncDrive()}
function resetForm(){editing=null;photoGeneration++;$('form').reset();$('date').value=trip?.end!=null?dateOf(trip.end):dateNow();$('formTitle').textContent=trip?.end!=null?'運転終了後の記録':'距離を記録';$('save').textContent='記録する';$('cancel').hidden=true;$('fuelArea').hidden=true;$('fuel').required=false;$('preview').hidden=true;$('ocrStatus').textContent='';source=selection=drag=null;checkWarning();syncDrive()}
function fuelToggle(){$('fuelArea').hidden=!$('fuelCheck').checked;$('fuel').required=$('fuelCheck').checked}
$('fuelCheck').addEventListener('change',fuelToggle);
function adjacent(date,created,id){
  const list=sorted().filter(r=>r.id!==id), before=r=>r.date<date||(r.date===date&&r.created<=created);
  return {prev:list.filter(before).at(-1),next:list.find(r=>!before(r))};
}
function checkWarning(){
  const val=$('odo').value===''?null:Number($('odo').value),date=$('date').value;
  const created=records.find(r=>r.id===editing)?.created??trip?.end??Date.now();
  const {prev,next}=adjacent(date,created,editing);let message='';
  if(val!==null&&prev&&val<prev.odo)message='直前の記録より距離計が小さくなっています。';
  if(val!==null&&next&&val>next.odo)message='後日の記録より距離計が大きくなっています。';
  $('warning').textContent=message;$('warning').hidden=!message;
  $('distancePreview').hidden=val===null||!Number.isFinite(val);
  $('distancePreview').textContent=prev?'前回からの走行距離：'+distanceText(delta(val,prev.odo))+'（比較 '+prev.date+'）':'初回記録のため走行距離は次回から算出します。';
}
for(const id of ['date','odo'])$(id).addEventListener('input',checkWarning);
$('form').addEventListener('submit',e=>{
  e.preventDefault();if(trip&&trip.end===null)return;checkWarning();
  if(!$('warning').hidden&&!confirm($('warning').textContent+' このまま保存しますか？'))return;
  let existing=records.find(r=>r.id===editing), pending=!existing&&trip?.end!=null?trip:null;
  let r={id:existing?.id||crypto.randomUUID?.()||Date.now()+'-'+Math.random(),date:$('date').value,created:existing?.created??pending?.end??Date.now(),odo:Number($('odo').value),fuel:$('fuelCheck').checked?Number($('fuel').value):null,driveStart:existing?.driveStart??pending?.start??null,driveEnd:existing?.driveEnd??pending?.end??null};
  if($('odo').value===''||!okRecord(r)){alert('日付・距離計・給油量を確認してください。');return}
  const {prev}=adjacent(r.date,r.created,r.id);
  if(persist([...records.filter(x=>x.id!==r.id),r],pending?null:trip)){
    const day=daily(records).find(d=>d.date===r.date);
    $('savedResult').textContent='保存しました。\n前回からの走行距離：'+(prev?distanceText(delta(r.odo,prev.odo)):'初回のため算出不可')+'\n日次走行距離：'+distanceText(day.distance)+(day.comparisonDate?'（比較 '+day.comparisonDate+'）':'')+(r.driveStart!==null?'\n運転時間：'+timeText(duration(r.driveStart,r.driveEnd)):'');
    $('savedResult').hidden=false;resetForm();refresh();toast('記録を保存しました');
  }
});
$('cancel').onclick=()=>resetForm();
function edit(r){
  if(trip){toast('運転の記録または取り消しを先に行ってください');return}
  resetForm();$('savedResult').hidden=true;editing=r.id;$('date').value=r.date;$('odo').value=r.odo;$('fuelCheck').checked=r.fuel!==null;$('fuel').value=r.fuel??'';fuelToggle();$('formTitle').textContent='記録を編集';$('save').textContent='変更を保存';$('cancel').hidden=false;checkWarning();syncDrive();page('record');
}
function renderHistory(){
  const all=sorted(), list=[...all].reverse().filter(r=>!$('month').value||r.date.startsWith($('month').value)), days=new Map(daily(records).map(d=>[d.date,d]));
  const previous=new Map(all.map((r,i)=>[r.id,i?all[i-1]:null]));
  $('count').textContent=list.length+' 件';$('history').replaceChildren();let day='';
  for(const r of list){
    if(r.date!==day){day=r.date;const d=document.createElement('h2');d.className='day';const sum=days.get(day);d.textContent=day+'（'+weekday(day)+'）';const sub=document.createElement('div');sub.className='muted';sub.textContent='日次走行：'+distanceText(sum.distance)+(sum.comparisonDate?'（比較 '+sum.comparisonDate+'）':'')+' ／ 運転：'+(sum.seconds===null?'未計測':timeText(sum.seconds));$('history').append(d,sub)}
    const item=document.createElement('div');item.className='entry';const info=document.createElement('div'),value=document.createElement('strong');
    value.textContent=format(r.odo)+' km';const sub=document.createElement('small');sub.textContent=(r.fuel===null?'給油なし':'給油 '+r.fuel.toFixed(2)+' L')+' ／ 走行 '+distanceText(delta(r.odo,previous.get(r.id)?.odo));
    const t=document.createElement('small');t.textContent=r.driveStart==null?'運転時間：未計測':'運転 '+timeText(duration(r.driveStart,r.driveEnd))+'（'+localTime(r.driveStart)+'〜'+localTime(r.driveEnd)+'）';
    info.append(value,sub,t);const eb=document.createElement('button');eb.textContent='編集';eb.onclick=()=>edit(r);const db=document.createElement('button');db.textContent='削除';db.className='delete';db.onclick=()=>{if(trip){toast('運転の記録または取り消しを先に行ってください');return}if(confirm(r.date+' '+format(r.odo)+' km の記録を削除しますか？')&&persist(records.filter(x=>x.id!==r.id))){$('savedResult').hidden=true;resetForm();refresh();toast('削除しました')}};
    item.append(info,eb,db);$('history').append(item)
  }
  if(!list.length){const p=document.createElement('p');p.className='muted';p.textContent='対象期間の記録はありません。';$('history').append(p)}
}
$('month').onchange=renderHistory;$('all').onclick=()=>{$('month').value='';renderHistory()};
function saveFile(text,name,mime){let u=URL.createObjectURL(new Blob([text],{type:mime}));let a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),15000)}
$('csv').onclick=()=>{
  let from=$('start').value,to=$('end').value;
  if(from&&to&&from>to){$('exportStatus').textContent='開始日と終了日を確認してください。';return}
  const {rows,text}=csv(records,from,to);if(!rows.length){$('exportStatus').textContent='対象期間に記録がありません。';return}
  saveFile(text,'走行記録_'+(from||rows[0].date)+'_'+(to||rows.at(-1).date)+'.csv','text/csv;charset=utf-8');$('exportStatus').textContent=rows.length+' 日分を出力しました。';
};
$('backup').onclick=()=>{if(storageError){alert('既存データに問題があるためバックアップできません。');return}saveFile(JSON.stringify({schema:2,records,trip},null,2),'走行メモ_'+dateNow()+'.json','application/json');$('exportStatus').textContent='バックアップを出力しました。'};
$('restore').onclick=()=>$('backupFile').click();
$('backupFile').onchange=async e=>{let file=e.target.files[0];e.target.value='';if(!file)return;try{
  let d=decode(JSON.parse(await file.text()));if(!confirm('現在の全記録・計測状態を '+d.records.length+' 件のバックアップに置き換えますか？'))return;
  if(persist(d.records,d.trip,true)){$('savedResult').hidden=true;resetForm();refresh();$('exportStatus').textContent='バックアップを復元しました。'}
}catch(err){$('exportStatus').textContent='復元できませんでした。ファイル形式を確認してください。'}};
$('camera').onclick=()=>$('photo').click();
$('photo').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;let gen=++photoGeneration;try{const image=await createImageBitmap(file);if(gen!==photoGeneration){image.close();return}source=document.createElement('canvas');let scale=Math.min(1,1800/Math.max(image.width,image.height));source.width=Math.round(image.width*scale);source.height=Math.round(image.height*scale);source.getContext('2d').drawImage(image,0,0,source.width,source.height);image.close();selection=null;$('preview').hidden=false;draw();await recognize(gen)}catch(err){if(gen===photoGeneration)$('ocrStatus').textContent='写真を開けませんでした。距離計を手動入力してください。'}};
const canvas=$('canvas');function draw(){if(!source)return;canvas.width=source.width;canvas.height=source.height;let ctx=canvas.getContext('2d');ctx.drawImage(source,0,0);if(selection){ctx.strokeStyle='#4ff5b0';ctx.lineWidth=Math.max(3,canvas.width/180);ctx.strokeRect(selection.x,selection.y,selection.w,selection.h)}}
function point(e){let b=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width,(e.clientX-b.left)*canvas.width/b.width)),y:Math.max(0,Math.min(canvas.height,(e.clientY-b.top)*canvas.height/b.height))}}
canvas.onpointerdown=e=>{if(!source)return;drag=point(e);canvas.setPointerCapture(e.pointerId);selection=null;draw()};
canvas.onpointermove=e=>{if(!drag)return;let p=point(e);selection={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)};draw()};
canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;if(selection&&(selection.w<12||selection.h<12)){selection=null;draw()}};
$('retry').onclick=()=>recognize(photoGeneration);
async function recognize(gen){if(!source)return;if(ocrBusy){$('ocrStatus').textContent='読み取り実行中です。完了後に再読み取りしてください。';return}ocrBusy=true;$('retry').disabled=true;$('camera').disabled=true;$('save').disabled=true;$('ocrStatus').textContent='読み取り準備中…';try{let crop=document.createElement('canvas'),s=selection||{x:0,y:0,w:source.width,h:source.height};let scale=Math.min(3,Math.max(1,800/s.w));crop.width=Math.round(s.w*scale);crop.height=Math.round(s.h*scale);crop.getContext('2d').drawImage(source,s.x,s.y,s.w,s.h,0,0,crop.width,crop.height);let base=new URL('./ocr/',location.href).href;if(!worker){worker=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.js',langPath:base,workerBlobURL:false,logger:m=>{if(gen===photoGeneration&&m.status==='recognizing text')$('ocrStatus').textContent='読み取り中 '+Math.round(m.progress*100)+'%'}})}await worker.setParameters({tessedit_char_whitelist:'0123456789.,',tessedit_pageseg_mode:selection?'7':'11'});let {data}=await worker.recognize(crop);if(gen!==photoGeneration)return;let candidates=[...new Set((data.text.match(/\d[\d,]*(?:\.\d)?/g)||[]).map(x=>Number(x.replaceAll(',',''))).filter(x=>Number.isFinite(x)&&x>=0&&x<=99999999.9))].sort((a,b)=>String(b).length-String(a).length);if(candidates.length){$('odo').value=candidates[0];$('ocrStatus').textContent='読み取り候補：'+candidates.join(' / ')+' km。距離計と照合してから保存してください。';checkWarning()}else{$('ocrStatus').textContent='数値を認識できません。数字を囲んで再読み取りするか、手動入力してください。'}}catch(err){console.error(err);if(gen===photoGeneration)$('ocrStatus').textContent='OCRを実行できません。手動入力してください。';if(worker){try{await worker.terminate()}catch{}worker=null}}finally{ocrBusy=false;$('retry').disabled=false;$('camera').disabled=false;$('save').disabled=false}}
let deferred;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('install').hidden=false});$('install').onclick=async()=>{if(deferred){await deferred.prompt();deferred=null;$('install').hidden=true}};window.addEventListener('appinstalled',()=>{$('install').hidden=true});
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(console.warn);
window.addEventListener('storage',e=>{if(e.key!==KEY)return;try{const state=decode(JSON.parse(e.newValue));records=state.records;trip=state.trip;storageError=false;$('savedResult').hidden=true;resetForm();refresh();toast('別の画面の記録を反映しました')}catch{storageError=true;syncDrive()}});
resetForm();refresh();if(storageError)alert('保存済みデータを読み込めませんでした。バックアップから復元してください。');
