const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const base=path.join(__dirname,'..'), core=fs.readFileSync(path.join(base,'core.js'),'utf8'),app=fs.readFileSync(path.join(base,'app.js'),'utf8');
const storage=new Map();
let now=Date.parse('2026-12-15T08:00:00+09:00');
const old={id:'baseline',date:'2026-12-14',created:now-86400000,odo:48000,fuel:null};
storage.set('mileage-records-v1',JSON.stringify([old]));
function launch(){
  class FakeDate extends Date {constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
  const handlers=new Map(), elements=new Map(), alerts=[];
  function element(id=''){
    const x={id,value:'',checked:false,hidden:false,disabled:false,textContent:'',children:[],
      addEventListener(e,fn){handlers.set(id+':'+e,fn)},
      reset(){for(const n of ['date','odo','fuel','photo'])get(n).value='';get('fuelCheck').checked=false},
      replaceChildren(){this.children=[]},append(...c){this.children.push(...c)},setAttribute(){},click(){this.onclick?.()}};
    return x;
  }
  function get(id){if(!elements.has(id))elements.set(id,element(id));return elements.get(id)}
  const doc={getElementById:get,createElement:()=>element(),querySelectorAll:()=>[],querySelector:()=>element(),addEventListener(){},hidden:false};
  const ctx={document:doc,window:{addEventListener(){},scrollTo(){}},navigator:{},location:{protocol:'https:'},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},Date:FakeDate,crypto:{randomUUID:()=>String(now)},console,alert:m=>alerts.push(m),confirm:()=>true,setInterval(){},setTimeout(){},clearTimeout(){}};
  vm.createContext(ctx);vm.runInContext(core+'\n'+app,ctx);
  return {get,submit:()=>handlers.get('form:submit')({preventDefault(){}}),alerts};
}
let a=launch();
assert.equal(a.get('latest').textContent,'48,000');
a.get('driveStart').click();
assert.equal(a.get('form').hidden,true);
assert.equal(JSON.parse(storage.get('mileage-records-v2')).trip.start,now);
now+=3600000;
a=launch(); // simulate closing and reopening during drive
assert.equal(a.get('driveElapsed').textContent,'01:00:00');
assert.equal(a.get('driveStop').hidden,false);
a.get('driveStop').click();
assert.equal(a.get('form').hidden,false);
assert.equal(a.get('date').value,'2026-12-15');
now+=1800000;
a=launch(); // simulate close and reopen before recording the odometer
assert.equal(a.get('driveElapsed').textContent,'01:00:00');
a.get('odo').value='48251';
a.get('fuelCheck').checked=true;
a.get('fuel').value='30.25';
a.submit();
let state=JSON.parse(storage.get('mileage-records-v2'));
assert.equal(state.trip,null);
assert.equal(state.records.length,2);
assert.equal(state.records[1].driveEnd-state.records[1].driveStart,3600000);
assert.equal(state.records[1].fuel,30.25);
assert.match(a.get('savedResult').textContent,/251 km/);
assert.match(a.get('savedResult').textContent,/01:00:00/);
now+=1000;a.get('driveStart').click();a.get('driveCancel').click();
assert.equal(JSON.parse(storage.get('mileage-records-v2')).trip,null);
assert.equal(a.alerts.length,0);
console.log('PASS: start → reload → stop → reload → save, duration, fuel, distance, cancel');
