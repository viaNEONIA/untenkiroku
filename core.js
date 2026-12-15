'use strict';
const Core=(()=>{
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(new Date(d+'T12:00:00'))&&new Date(d+'T12:00:00').getDate()===Number(d.slice(-2));
  const dateOf=t=>{let d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const weekday=d=>'日月火水木金土'[new Date(d+'T12:00:00').getDay()];
  const timestamp=t=>Number.isSafeInteger(t)&&t>0&&t<=8640000000000000;
  const validTrip=t=>t===null||(t&&timestamp(t.start)&&(t.end===null||(timestamp(t.end)&&t.end>=t.start)));
  const okRecord=r=>r&&typeof r.id==='string'&&r.id.length>0&&validDate(r.date)&&timestamp(r.created)&&Number.isFinite(r.odo)&&r.odo>=0&&r.odo<=99999999.9&&Math.abs(r.odo*10-Math.round(r.odo*10))<0.00001&&(r.fuel===null||(Number.isFinite(r.fuel)&&r.fuel>0&&r.fuel<=9999.99&&Math.abs(r.fuel*100-Math.round(r.fuel*100))<0.00001))&&((r.driveStart==null&&r.driveEnd==null)||(timestamp(r.driveStart)&&timestamp(r.driveEnd)&&r.driveEnd>=r.driveStart));
  const normalize=r=>({id:r.id,date:r.date,created:r.created,odo:r.odo,fuel:r.fuel,driveStart:r.driveStart??null,driveEnd:r.driveEnd??null});
  const decode=d=>{
    if(Array.isArray(d))d={schema:1,records:d};
    if(!d||![1,2].includes(d.schema)||!Array.isArray(d.records)||!d.records.every(okRecord)||new Set(d.records.map(r=>r.id)).size!==d.records.length)throw Error('invalid data');
    const trip=d.schema===2?d.trip??null:null;if(!validTrip(trip))throw Error('invalid trip');
    return {records:d.records.map(normalize),trip:trip?{start:trip.start,end:trip.end}:null};
  };
  const ascending=(a,b)=>a.date.localeCompare(b.date)||a.created-b.created||a.id.localeCompare(b.id);
  const delta=(n,prev)=>prev==null||n<prev?null:Math.round((n-prev)*10)/10;
  const duration=(start,end)=>start==null||end==null?null:Math.floor((end-start)/1000);
  const timeText=s=>s==null?'':String(Math.floor(s/3600)).padStart(2,'0')+':'+String(Math.floor(s%3600/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
  const localTime=t=>new Date(t).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  function daily(records){
    const map=new Map();
    for(const r of [...records].sort(ascending)){
      const d=map.get(r.date)||{date:r.date,odo:r.odo,fuel:null,seconds:null,comparisonDate:null,distance:null};
      d.odo=r.odo;if(r.fuel!==null)d.fuel=(d.fuel??0)+Math.round(r.fuel*100);
      const sec=duration(r.driveStart,r.driveEnd);if(sec!==null)d.seconds=(d.seconds??0)+sec;
      map.set(r.date,d);
    }
    let prev=null;
    return [...map.values()].map(d=>{if(prev){d.comparisonDate=prev.date;d.distance=delta(d.odo,prev.odo)}prev=d;return d});
  }
  function csv(records,from='',to=''){
    // Calculate differences before filtering: first exported day can use earlier data.
    const rows=daily(records).filter(r=>(!from||r.date>=from)&&(!to||r.date<=to));
    const text='\uFEFF日付,曜日,距離計数値(km),給油量(L),走行距離(km),運転時間,比較日\r\n'+rows.map(r=>[r.date.replaceAll('-','/'),weekday(r.date),r.odo,r.fuel===null?'':(r.fuel/100).toFixed(2),r.distance??'',timeText(r.seconds),r.comparisonDate?.replaceAll('-','/')??''].join(',')).join('\r\n')+'\r\n';
    return {rows,text};
  }
  return {validDate,dateOf,weekday,validTrip,okRecord,normalize,decode,ascending,delta,duration,timeText,localTime,daily,csv};
})();
if(typeof module!=='undefined')module.exports=Core;
