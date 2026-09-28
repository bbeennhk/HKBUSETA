const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '..');
function harness(saved = '{}') {
  const elements = new Map(), timers = new Map();
  let timerId = 0;
  const get = id => {
    if (!elements.has(id)) elements.set(id, {
      value: id === 'refreshSeconds' ? '30' : id === 'themeSelect' ? 'light' : '', innerHTML: '', textContent: '',
      classList: {add(){}, remove(){}}, setAttribute(){}, addEventListener(type, fn){this[type]=fn;},
      querySelector(){return null;}, querySelectorAll(selector){
        if (id !== 'stationList' || selector !== '.station-box') return [];
        return [...this.innerHTML.matchAll(/<div class="station-box" data-index="(\d+)">([\s\S]*?)(?=<div class="station-box"|$)/g)].map(([,index,body]) => ({
          dataset: {index}, querySelector(selector) {
            const value = selector === '.company-input' ? (body.includes('value="CTB" selected') ? 'CTB' : 'KMB') : body.match(new RegExp('class="'+selector.slice(1)+'"[^>]*value="([^"]*)"'))?.[1] || '';
            return {value};
          }
        }));
      }
    });
    return elements.get(id);
  };
  const context = vm.createContext({console, Intl, Date, URLSearchParams, AbortController,
    setTimeout(fn,delay){const id=++timerId;timers.set(id,{fn,delay});return id;}, clearTimeout(id){timers.delete(id);}, setInterval(){},
    alert(){}, location:{search:''}, localStorage:{getItem:()=>saved,setItem(key,value){saved=value;}},
    document:{getElementById:get,documentElement:{setAttribute(){}},addEventListener(){},title:''},
    fetch:async()=>({ok:true,json:async()=>({data:[]})})});
  const files = [...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g)].map(m=>m[1]);
  for (const file of files) { const code=fs.readFileSync(path.join(root,file),'utf8');new vm.Script(code);if(!file.endsWith('app.js')) vm.runInContext(code,context); }
  return {context,get,timers,run:code=>vm.runInContext(code,context)};
}
(async()=>{
  const h=harness();
  h.run('loadSettings()');
  h.run('applySettingsData({stations:[{company:"KMB",id:"A",name:"Original"}],refreshSeconds:30,theme:"light"})');
  h.run('openSettings();stationSettings=[{company:"CTB",id:"B",name:"Draft"}];renderStationSettings();els.themeSelect.value="dark";els.refreshSeconds.value="15";');
  assert.equal(h.run('getStops()[0].id'),'A');
  h.run('closeSettings()');
  assert.equal(h.run('stationSettings[0].id'),'A');
  assert.equal(h.get('themeSelect').value,'light');
  assert.equal(h.get('refreshSeconds').value,'30');
  h.run('stationSettings=[createEmptyStation(),{company:"KMB",id:"A",name:"Original"}];renderStationSettings();updateStationSettingsFromForm()');
  assert.equal(h.run('stationSettings.length'),2);
  assert.equal(h.run('stationSettings[1].id'),'A');
  assert.throws(()=>h.run('applySettingsData({stations:[null]})'));
  assert.equal(h.run('activeSettings.stations[0].id'),'A');
  console.log('PASS settings: draft isolation, cancel rollback, stable row indices, malformed import');
  h.context.fetch=async()=>{throw Error('offline');};
  await h.run('fetchEta()');
  assert.equal(h.run('etaStatus'),'error');
  assert(h.get('stationsWrap').innerHTML.includes('稍後自動重試'));
  assert([...h.timers.values()].some(t=>t.delay===30000));
  h.run('renderAllStops()');
  assert.equal(h.run('etaStatus'),'error');
  h.run('activeSettings.stations.push({company:"CTB",id:"B",name:"Second"})');
  h.context.fetch=async url=>{if(url.includes('CTB'))throw Error('offline');return {ok:true,json:async()=>({data:[{route:'1',eta:new Date(Date.now()+120000).toISOString()}]})};};
  await h.run('fetchEta()');
  assert(h.get('stationsWrap').innerHTML.includes('route-dot'));
  assert(h.get('stationsWrap').innerHTML.includes('稍後自動重試'));
  let resolveOld;
  h.context.fetch=()=>new Promise(resolve=>{resolveOld=resolve;});
  h.run('activeSettings.stations=activeSettings.stations.slice(0,1)');
  const old=h.run('fetchEta()');
  h.context.fetch=async()=>({ok:true,json:async()=>({data:[{route:'NEW',eta:new Date(Date.now()+120000).toISOString()}]})});
  await h.run('fetchEta()');
  resolveOld({ok:true,json:async()=>({data:[{route:'OLD'}]})});await old;
  assert.equal(h.run('stopData["KMB:A"][0].route'),'NEW');
  h.run('activeSettings.stations=[]');await h.run('fetchEta()');
  assert.equal(h.run('etaStatus'),'idle');assert.equal(h.run('nextRefreshAt'),0);
  assert.equal(h.run('groupByRoute([{route:"1",eta:new Date(Date.now()-120000).toISOString()}]).length'),0);
  console.log('PASS ETA: failure retry, partial failure, stale request protection, no-station reset, expired arrivals');
  for(const saved of ['null','{"stations":[null],"theme":"invalid"}','{"refreshSeconds":15}']){const x=harness(saved);x.run('loadSettings()');assert.equal(x.get('themeSelect').value,'light');}
  console.log('PASS startup: invalid saved settings and legacy numeric refresh');
  const w=harness();
  w.context.fetch=async url=>({ok:true,json:async()=>url.includes('rhrread')?{temperature:{data:[{place:'香港天文台',value:30}]},icon:[50]}:{weatherForecast:Array.from({length:9},(_,i)=>({forecastDate:'209901'+String(i+1).padStart(2,'0'),week:'星期一',ForecastIcon:50,forecastMintemp:{value:25},forecastMaxtemp:{value:30}}))}});
  await w.run('fetchWeather()');
  assert.equal((w.get('weatherDays').innerHTML.match(/role="listitem"/g)||[]).length,6);
  assert(w.get('weatherToday').innerHTML.includes('30°C'));
  const previous=w.get('weatherDays').innerHTML;
  w.context.fetch=async()=>{throw Error('offline')};await w.run('fetchWeather()');
  assert.equal(w.get('weatherDays').innerHTML,previous);assert.equal(w.get('weatherRetry').hidden,false);
  console.log('PASS weather: today plus six days and offline retry');
})().catch(error=>{console.error(error);process.exitCode=1;});
