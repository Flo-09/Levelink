const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname,'..');
const read = file=>fs.readFileSync(path.join(root,file),'utf8');

async function install() {
  const scope='https://example.test/Levelink/';
  const handlers={}, entries=new Map(), removed=[];
  let claimed=false;
  const cache={
    addAll:requests=>{
      for(const request of requests){
        assert.ok(request.url.startsWith(scope));
        const file=new URL(request.url).pathname.slice('/Levelink/'.length);
        assert.ok(fs.statSync(path.join(root,file)).size>0,file);
        assert.equal(request.cache,'reload');
        entries.set(request.url,file);
      }
    },
    match:key=>entries.get(key)
  };
  const names=new Set(['other-app','levelink:'+scope+':old']);
  const context=vm.createContext({
    self:{registration:{scope},clients:{claim(){claimed=true;}},addEventListener:(type,fn)=>handlers[type]=fn},
    caches:{async open(name){names.add(name);return cache;},keys:async()=>[...names],delete:name=>removed.push(name)},
    URL,Request,fetch:()=>{throw Error('offline');}
  });
  vm.runInContext(read('sw.js'),context);
  let work;
  handlers.install({waitUntil(p){work=p;}});await work;
  handlers.activate({waitUntil(p){work=p;}});await work;
  const get=(file,mode='navigate',method='GET')=>{
    let answer;
    handlers.fetch({request:{mode,method,url:new URL(file,scope).href},respondWith(p){answer=p;}});
    return answer;
  };
  return {scope,get,entries,claimed,removed};
}

test('the offline cache contains the deployed scripts, styles, icons, illustrations and fonts',async()=>{
  const {entries,scope}=await install();
  const html=read('index.html');
  const files=[...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m=>m[1]);
  const manifest=JSON.parse(read('app.webmanifest'));
  assert.equal(new URL(manifest.start_url,scope).href,scope);
  assert.equal(new URL(manifest.scope,scope).href,scope);
  for(const item of manifest.icons)files.push(item.src);
  for(const file of fs.readdirSync(root).filter(name=>/\.(css|js)$/.test(name)&&name!=='sw.js')){
    for(const entry of read(file).matchAll(/assets\/[a-zA-Z0-9_./-]+/g))files.push(entry[0]);
  }
  for(const file of files)assert.ok(entries.has(new URL(file,scope).href),file);
});
test('offline navigation works under a GitHub Pages subpath, other apps and private data stay out of scope',async()=>{
  const {scope,get,claimed,removed}=await install();
  assert.ok(claimed);
  assert.deepEqual(removed,['levelink:'+scope+':old']);
  assert.equal(await get('./'),'index.html');
  assert.equal(await get('index.html?from=home'),'index.html');
  assert.equal(await get('./?from=home'),'index.html');
  assert.equal(await get('assets/solo.webp','no-cors'),'assets/solo.webp');
  assert.equal(get('../index.html'),undefined);
  assert.equal(get('https://elsewhere.test/index.html'),undefined);
  assert.equal(get('backup.json'),undefined);
  assert.equal(get('index.html','navigate','POST'),undefined);
});
