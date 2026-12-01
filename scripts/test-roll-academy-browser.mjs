import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const origin = process.env.ROLL_ACADEMY_ORIGIN ?? 'http://127.0.0.1:5174';
fs.mkdirSync('.cache/roll-academy-v2-qa/screenshots', { recursive: true });
const port = process.env.ROLL_ACADEMY_CDP_PORT ?? fs.readFileSync('.cache/roll-academy-v2-qa/chrome-active/DevToolsActivePort', 'utf8').split(/\r?\n/)[0];
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once:true });
  socket.addEventListener('error', reject, { once:true });
});
const pending = new Map();
let nextId = 0;
let issues = [];
socket.addEventListener('message', event => {
  const response = JSON.parse(event.data);
  if (response.id && pending.has(response.id)) {
    const { resolve, reject } = pending.get(response.id);
    pending.delete(response.id);
    if (response.error) reject(new Error(response.error.message));
    else resolve(response.result);
  }
  const p = response.params;
  if (response.method === 'Runtime.exceptionThrown') issues.push(p.exceptionDetails.exception?.description?.split('\n')[0] ?? p.exceptionDetails.text);
  if (response.method === 'Runtime.consoleAPICalled' && p.type === 'error') issues.push(p.args.map(a => a.value ?? a.description).join(' ').slice(0, 200));
  if (response.method === 'Network.responseReceived' && p.response.url.startsWith(origin) && p.response.status >= 400) issues.push(p.response.status + ' ' + p.response.url);
});
const cdp = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
const expr = async (expression, userGesture = false) => {
  const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
};
async function wait(expression, timeout = 15000) {
  for (const deadline = Date.now() + timeout; Date.now() < deadline;) {
    try {
      if (await expr('Boolean(' + expression + ')')) return;
    } catch (error) {
      if (!/context.*(destroyed|find)|cannot find.*context/i.test(error.message)) throw error;
    }
    await delay(75);
  }
  throw new Error('Timeout waiting for ' + expression);
}
const doc = selector => `document.querySelector(${JSON.stringify(selector)})`;
const text = (selector, label) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(el => el.textContent.trim().startsWith(${JSON.stringify(label)}))`;
const screen = selector => `document.documentElement?.classList.contains("app-ready") && ${doc(selector)}`;
async function goto(path, selector = '.ra-page h1') {
  issues = [];
  const nav = await cdp('Page.navigate', { url: origin + path });
  if (nav.errorText) throw new Error(nav.errorText);
  await wait(screen(selector));
}
async function click(target) {
  await wait(target);
  await expr(target + '.click()');
}
async function key(code, label = code.replace(/^Key/, '').toLowerCase()) {
  const windowsVirtualKeyCode = label.toUpperCase().charCodeAt(0);
  await cdp('Input.dispatchKeyEvent', { type:'keyDown', key:label, code, windowsVirtualKeyCode });
  await cdp('Input.dispatchKeyEvent', { type:'keyUp', key:label, code, windowsVirtualKeyCode });
}
async function touch(target) {
  const center = await expr(`(() => { const el = ${target}; el.scrollIntoView({ block:'center' }); const r = el.getBoundingClientRect(); return { x:r.x+r.width/2, y:r.y+r.height/2 }; })()`);
  await cdp('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[center] });
  await cdp('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
}
async function mouse(target) {
  await wait(target);
  const center = await expr(`(() => { const el = ${target}; el.scrollIntoView({ block:'nearest' }); const r = el.getBoundingClientRect(); return { x:r.x+r.width/2, y:r.y+r.height/2 }; })()`);
  await cdp('Input.dispatchMouseEvent', { type:'mousePressed', button:'left', clickCount:1, ...center });
  await cdp('Input.dispatchMouseEvent', { type:'mouseReleased', button:'left', clickCount:1, ...center });
}
async function viewport(width, height, mobile) {
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile });
}
const report = () => wait(doc('.ra-report'));
const screenshot = async path => fs.writeFileSync(path, Buffer.from((await cdp('Page.captureScreenshot', { format:'png' })).data, 'base64'));
await Promise.all(['Page.enable','Runtime.enable','Network.enable'].map(method => cdp(method)));
let failed = 0;
async function check(name, run) {
  try {
    const result = await run();
    assert.deepEqual(issues, []);
    console.log('PASS', name, JSON.stringify(result));
  } catch (error) {
    failed++;
    console.error('FAIL', name, error.message, JSON.stringify(issues.slice(0, 8)));
  }
}

const shell = doc('[data-academy-shell]');
const startBtn = text('.rcm-foot button:not(:disabled)','Bắt đầu');
const full = '.ra2-top-actions button:first-child';
const menu = label => text('.ra2-menu-buttons button',label);
const piece = (zone,index) => doc('[data-slot='+zone+'-'+index+']');
const buy = index => doc('[data-shop-buy="'+index+'"]');
const activeV2 = () => wait(shell);
const ready = () => wait(shell+'.dataset.fullscreen==="true"');
const occupied = zone => expr('document.querySelectorAll("[data-slot^='+zone+'][data-occupied=true]").length');
const goldV2 = () => expr('Number('+doc('[data-academy-gold]')+'.textContent)');
const image = (label,width) => screenshot('.cache/roll-academy-v2-qa/screenshots/v2-'+label+'-'+width+'.png');
const move = (point, buttons=0) => cdp('Input.dispatchMouseEvent',{type:'mouseMoved',buttons,...point});
const center = selector => expr('(()=>{const r=('+selector+').getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
const press = point => cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...point});
const release = point => cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...point});
const hit = (from,to) => async () => {
  const source=await center(from);
  const dest=await center(to);
  await move(source);
  await press(source);
  await move(dest,1);
  await release(dest);
  await delay(115);
};
// A challenge tile opens its setup modal; the fields and Start live in it
const openSetup = async (id='rolldown') => { await click(doc('[data-challenge="'+id+'"]')); await wait(doc('.rcm[data-open="true"]')); };
const field = label => text('.ra-field',label)+'.querySelector("input")';
const change = (target, value) => expr('(()=>{const el='+target+';const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;set.call(el,'+JSON.stringify(String(value))+');el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return el.value})()');
const time = () => expr(doc('[data-academy-timer]')+'.textContent');
const reportPool = async () => {
  await report();
  await click(text('.ra-pool-details button','Xem toàn bộ bể'));
  const result=await expr('[...document.querySelectorAll(".ra-full-pool tbody tr")].map(r=>[...r.querySelectorAll("td")].map(c=>+c.textContent))');
  assert.equal(result.length,62);
  assert.ok(result.every(([total,...counts])=>counts.reduce((a,b)=>a+b,0)===total && counts.every(n=>n>=0)));
};
const geometry = () => expr('(()=>{const shp=document.querySelector(".ra2-shell").getBoundingClientRect(),measure=(e)=>{const r=e.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}, slots=[...document.querySelectorAll("[data-drop-slot]")], first=slots[0].getBoundingClientRect(); return {size:[innerWidth,innerHeight],count:slots.length, centers:slots.every(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("[data-drop-slot]")===e}), clipped:document.elementFromPoint(first.left+2,first.top+2)?.closest("[data-drop-slot]")!==slots[0], fit:[...slots,...document.querySelectorAll(".ra2-tray button,.ra2-dock,.ra2-top")].every(measure), overflow:[...slots,...document.querySelectorAll(".ra2-tray button,.ra2-dock,.ra2-top")].filter(e=>!measure(e)).slice(0,4).map(e=>{const r=e.getBoundingClientRect();return [String(e.className).slice(0,32),Math.round(r.x),Math.round(r.y),Math.round(r.right),Math.round(r.bottom)]}), noScroll:Math.abs(shp.width-innerWidth)<6 && Math.abs(shp.height-innerHeight)<6 && getComputedStyle(document.body).overflow==="hidden"};})()');
const offers = () => expr('[...document.querySelectorAll(".ra2-offer")].map(e=>e.textContent)');
const positions = () => expr('[...document.querySelectorAll(".ra2-offer")].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})');
const nextBuy = () => expr('[...document.querySelectorAll("[data-shop-buy]")].find(e=>e.dataset.unaffordable==="false")?.dataset.shopBuy');
const seedFixture = async (seed,copies) => {
  await goto('/roll-academy?raUnits=DA_Ahri19&raLevel=8');
  await openSetup();
  await change(field('Vàng khởi đầu'),60);
  await change(field('Seed'),seed);
  if (copies) await change(field('Bản Ahri đang có'),copies);
  assert.equal(await expr(field('Vàng khởi đầu')+'.value'),'60');
  assert.equal(await expr(field('Seed')+'.value'),seed);
};
const reloadGame = async (seed='v2-timed',copies=0) => {
  await seedFixture(seed,copies);
  await mouse(startBtn);
  await activeV2();
};
const sample = async () => {
  await expr('window.ra2Frames=[];window.ra2Perf=true;{let last;const save=t=>{if(last)ra2Frames.push(t-last);last=t;if(ra2Perf)requestAnimationFrame(save)};requestAnimationFrame(save)};true');
  for(let i=0;i<9;i++){ await key('KeyD'); await delay(90); }
  await delay(1450);
  const frames=await expr('window.ra2Perf=false;ra2Frames');
  const sorted=frames.toSorted((a,b)=>a-b);
  const mean=frames.reduce((a,b)=>a+b,0)/frames.length;
  return {sample:frames.length,fps:+(1000/mean).toFixed(1),p50:+sorted[Math.floor(sorted.length*.5)].toFixed(1),p95:+sorted[Math.floor(sorted.length*.95)].toFixed(1),max:+sorted.at(-1).toFixed(1)};
};

try {
  await cdp('Page.bringToFront');
  const {windowId} = await cdp('Browser.getWindowForTarget');
  if (await expr('Boolean(document.fullscreenElement)')) await expr('document.exitFullscreen()');
  await cdp('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
  await cdp('Browser.setWindowBounds',{windowId,bounds:{windowState:'maximized'}});
  console.log('Browser',await cdp('Browser.getVersion'));
  for (const [width,height] of [[1920,1080],[1366,768]]) {
    await check('gameplay / '+width,async () => {
      await viewport(width,height,false);
      await seedFixture('v2-timed',0);
      await image('setup',width);
      await mouse(startBtn);
      await activeV2();
      await ready();
      assert.equal(await expr('document.fullscreenElement===document.querySelector("[data-academy-shell]")'),true);
      assert.equal(await goldV2(),60);
      assert.equal(await expr('document.querySelectorAll("[data-shop-buy]").length'),5);
      assert.equal(await expr('document.querySelectorAll(".ra2-rival").length'),8);
      assert.equal(await expr('document.getElementById("root").inert'),true);
      await image('fullscreen-shop',width);
      const first=await geometry();
      assert.ok(first.centers&&first.clipped&&first.fit&&first.noScroll&&first.count===37,JSON.stringify(first));
      const before=await positions();
      const firstShop=await offers();
      await key('KeyD'); await key('KeyD'); await key('KeyD');
      await wait(doc('[data-academy-gold]')+'.textContent==="54"');
      assert.deepEqual(await positions(),before);
      assert.notDeepEqual(await offers(),firstShop);
      await key('KeyF');
      await wait(doc('[data-academy-gold]')+'.textContent==="50"');
      assert.match(await expr(doc('.ra2-xp')+'.textContent'),/XP 4\//);
      await click(buy(0)); await click(buy(1)); await click(buy(2));
      assert.ok(await occupied('bench')>=2);
      assert.equal(await expr('document.querySelectorAll(".ra2-offer[data-purchased=true]").length'),3);
      const source=await center(piece('bench',0));
      const dest=await center(piece('board',8));
      await move(source); await press(source); await move(dest,1);
      await wait(doc('.ra2-ghost'));
      assert.equal(await expr(piece('board',8)+'.dataset.hoverDrop'), 'true');
      assert.equal(await expr(piece('board',8)+'.dataset.valid'), 'true');
      await image('drag-valid-highlight',width);
      await release(dest); await delay(125);
      assert.equal(await occupied('board'),1);
      assert.ok(!(await expr('!!document.querySelector(".ra2-ghost")')));
      await hit(piece('bench',1),piece('board',9))();
      await image('field',width);
      const beforeSwap=await expr(piece('board',8)+'.textContent');
      await hit(piece('board',8),piece('bench',0))();
      assert.equal(await expr(piece('bench',0)+'.textContent'),beforeSwap);
      await hit(piece('board',9),piece('bench',0))();
      assert.equal(await expr(piece('board',9)+'.textContent'),beforeSwap);
      const beforeInvalid=await occupied('bench');
      const balance=await goldV2();
      await hit(piece('bench',0),doc('.ra2-stage'))();
      assert.equal(await occupied('bench'),beforeInvalid);
      assert.equal(await goldV2(),balance);
      await move(await center(piece('board',9))); await key('KeyW'); await delay(125);
      assert.equal(await occupied('board'),0);
      await move(await center(piece('bench',0))); await key('KeyW'); await delay(125);
      assert.equal(await occupied('board'),1);
      await move(await center(piece('board',0))); await key('KeyE'); await delay(125);
      assert.equal(await occupied('board'),0);
      const sellIndex=await expr('[...document.querySelectorAll("[data-slot^=bench][data-occupied=true]")][0]?.dataset.slot.slice(6)');
      const afterKey=await goldV2();
      await hit(piece('bench',sellIndex),doc('[data-drop-sell]'))();
      assert.ok(await goldV2()>afterKey);
      const own=await occupied('bench');
      const beforeScoutTime=await time();
      await click(doc('[data-academy-scout="0"]'));
      assert.equal(await expr('document.querySelectorAll("[data-drop-slot]").length'),0);
      assert.equal(await expr(doc('[data-academy-refresh]')+'.disabled'),true);
      assert.ok(await occupied('board')>0);
      await image('scouting',width); await delay(1130);
      assert.notEqual(await time(),beforeScoutTime);
      await click(doc('[data-academy-own]'));
      assert.equal(await occupied('bench'),own);
      const balanceBeforeExit=await goldV2();
      const shopBeforeExit=await offers();
      await mouse(doc(full));
      await wait('!document.fullscreenElement');
      assert.equal(await goldV2(),balanceBeforeExit);
      assert.deepEqual(await offers(),shopBeforeExit);
      await key('Escape','Escape');
      await wait(doc('.ra2-menu'));
      assert.equal(await expr('document.querySelectorAll(".ra2-learning-pool").length'),0);
      const beforeMenu=await time();
      await click(doc('.ra2-menu [data-academy-settings-open]'));
      await wait(doc('[data-academy-settings]'));
      await image('settings',width);
      await key('Escape','Escape');
      await wait('!document.querySelector("[data-academy-settings]")');
      assert.ok(await expr('Boolean(document.querySelector(".ra2-menu"))'),'Esc closes only the sheet, not the round menu');
      await delay(1130);
      assert.notEqual(await time(),beforeMenu);
      await key('KeyD');
      assert.equal(await goldV2(),balanceBeforeExit);
      await click(menu('Tiếp tục'));
      await mouse(doc(full)); await ready();
      assert.equal(await goldV2(),balanceBeforeExit);
      assert.deepEqual(await offers(),shopBeforeExit);
      const timing=width===1920 ? await sample() : null;
      await click(doc('.ra2-top-actions button:last-child'));
      await click(menu('Kết thúc và xem báo cáo'));
      await report();
      await image('report',width);
      await reportPool();
      return { fullscreen:true, restartless:true, geometry:first, fps:timing, poolRows:62 };
    });
  }
  await check('scaling / seven desktop profiles, 200% DPR and touch',async () => {
    await reloadGame();
    await delay(900); // the shop deals its cards in over ~0.5s; geometry is measured at rest
    const results=[];
    for(const [w,h,dpr,mobile] of [[1920,1080,1,false],[2560,1440,2,false],[1366,768,1,false],[1600,900,1,false],[1280,720,1,false],[1680,1050,1.25,false],[2560,1080,1,false],[390,844,2,true]]) {
      await cdp('Emulation.setDeviceMetricsOverride',{ width:w,height:h,deviceScaleFactor:dpr,mobile });
      await cdp('Emulation.setTouchEmulationEnabled',{enabled:mobile});
      await delay(140);
      const result=await geometry();
      assert.ok(result.fit&&result.count===37&&result.centers&&result.clipped&&result.noScroll,JSON.stringify(result));
      if(mobile) {
        await touch(buy(0));
        assert.ok(await occupied('bench')>0);
        await image('touch',w);
      }
      results.push({w,h,dpr});
    }
    await viewport(1093,614,false);
    await delay(120);
    const zoomEquivalent = await geometry();
    assert.ok(zoomEquivalent.fit && zoomEquivalent.centers && zoomEquivalent.noScroll, JSON.stringify(zoomEquivalent));
    return {results, zoomEquivalent:zoomEquivalent.size};
  });
  for (const width of [1920,1366]) {
    await check('sell after rapid 2/3-star combines / '+width,async () => {
      await viewport(width,width===1920?1080:768,false);
      for (const [copies,stars,seed,index] of [[2,2,'v2-fixture-30',1],[8,3,'v2-fixture-80',4]]) {
        await reloadGame(seed,copies);
        await ready();
        const spot=await expr('[...document.querySelectorAll("[data-slot^=board][data-occupied=true]")].find(e=>e.textContent.includes("Ahri")).dataset.slot');
        const tile=doc('[data-slot='+spot+']');
        const originPoint=await center(tile);
        const endPoint=await center(piece('bench',8));
        await move(originPoint); await press(originPoint); await move(endPoint,1);
        await wait(doc('.ra2-ghost'));
        assert.match(await expr(buy(index)+'.textContent'),/Ahri/);
        await click(buy(index));
        await wait(doc('[data-cue=star'+stars+']'));
        await image('upgrade-'+stars+'star',width);
        await release(endPoint); await delay(120);
        assert.equal(await expr(tile+'.querySelector(".ra2-piece").dataset.stars'),String(stars));
        assert.equal(await expr(piece('bench',8)+'.dataset.occupied'),'false');
        await hit(tile,doc('[data-drop-sell]'))();
        assert.equal(await occupied('board'),0);
        assert.equal(await occupied('bench'),0);
      }
      return true;
    });
  }
  for (const width of [1920,1366]) {
    await check('bench capacity and all nine drop targets / '+width,async () => {
      await viewport(width,width===1920?1080:768,false);
      await seedFixture('v2-bench',0);
      await change(field('Vàng khởi đầu'),120);
      await mouse(startBtn); await activeV2(); await ready();
      await click(buy(0));
      for(let i=0;i<8;i++) {
        await hit(piece('bench',i),piece('bench',i+1))();
        assert.equal(await expr(piece('bench',i+1)+'.dataset.occupied'),'true');
      }
      await hit(piece('bench',8),piece('bench',0))();
      let iterations=0;
      while ((await occupied('bench'))<9 && iterations++<26) {
        const index=await nextBuy();
        if(index===undefined) await key('KeyD');
        else await click(buy(index));
      }
      assert.equal(await occupied('bench'),9);
      await image('full-bench',width);
      for(let i=0;i<15;i++) {
        const index=await nextBuy();
        if(index===undefined) await key('KeyD');
        else await click(buy(index));
        if(await expr(doc('.ra2-alert')+'.textContent.includes("Hàng chờ")')) return {iterations};
      }
      assert.fail('The fixture did not encounter a full-bench rejection.');
    });
  }
  await check('reduced motion, free pause, settings, native fullscreen fallback',async () => {
    await viewport(1366,768,false);
    await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await goto('/roll-academy?raUnits=DA_Ahri19&raLevel=8');
    await openSetup();
    await expr('Element.prototype.requestFullscreen=()=>Promise.reject(new DOMException("Blocked fixture","NotAllowedError"))');
    await click(text('.ra-field','Lobby')+'.querySelector("button")');
    await click(text('[role=option]','Luyện tự do'));
    await mouse(startBtn); await activeV2();
    assert.equal(await expr('!!document.fullscreenElement'),false);
    const fit=await geometry(); assert.ok(fit.fit&&fit.noScroll);
    assert.equal(await time(),'∞');
    await key('KeyD');
    assert.equal(await expr('getComputedStyle(document.querySelector(".ra2-cue")).display'),'none');
    await key('Escape','Escape'); await wait(doc('.ra2-menu'));
    assert.match(await expr(doc('.ra2-menu')+'.textContent'),/tạm dừng.*toàn bộ tab/);
    await click(doc('.ra2-learning-pool summary'));
    assert.equal(await expr('document.querySelectorAll(".ra2-learning-pool[open] li").length'),1);
    const pausedGold=await goldV2();
    await key('KeyD'); await delay(300);
    assert.equal(await goldV2(),pausedGold);
    await click(menu('Tiếp tục')); await key('KeyD');
    assert.equal(await goldV2(),pausedGold-2);
    await key('Escape','Escape'); await wait(doc('.ra2-menu'));
    await click(menu('Thoát bài')); await wait(doc('.ra-setup'));
    await cdp('Emulation.setEmulatedMedia',{features:[]});
    return true;
  });
  await check('real Web Audio start, volume controls, mute; seeded restart', async () => {
    await viewport(1366,768,false);
    await seedFixture('v2-audio',0);
    await expr(`(() => {
      window.audioVoices = 0;
      window.audioState = '';
      const create = AudioContext.prototype.createOscillator;
      AudioContext.prototype.createOscillator = function () {
        const oscillator = create.call(this);
        const start = oscillator.start.bind(oscillator);
        oscillator.start = (...args) => { window.audioVoices++; window.audioState = this.state; start(...args); };
        return oscillator;
      };
    })()`);
    await click(doc('[data-academy-settings-open]'));
    await wait(doc('[data-academy-settings]'));
    await click(doc('[data-settings-tab="sound"]'));
    await mouse(doc('[data-settings-switch="sound"]'));
    await change(doc('[data-settings-range="master"]'),.45);
    await change(doc('[data-settings-range="sfx"]'),.55);
    await click(doc('[data-settings-close]'));
    await wait('!document.querySelector("[data-academy-settings]")');
    await mouse(startBtn); await activeV2(); await ready();
    const original = await offers();
    await delay(120);
    await key('KeyD');
    await wait('window.audioVoices>=2 && window.audioState==="running"');
    const volumeSettings = await expr(`JSON.parse(localStorage.getItem('metatft:roll-academy:settings:v2'))`);
    assert.equal(volumeSettings.masterVolume,.45);
    assert.equal(volumeSettings.sfxVolume,.55);
    await click(doc('.ra2-top-actions button:last-child'));
    await click(doc('.ra2-menu [data-academy-settings-open]'));
    await wait(doc('[data-academy-settings]'));
    await click(doc('[data-settings-tab="sound"]'));
    await mouse(doc('[data-settings-switch="sound"]'));
    await click(doc('[data-settings-close]'));
    await wait('!document.querySelector("[data-academy-settings]")');
    await click(menu('Bắt đầu lại'));
    await wait('!document.querySelector(".ra2-menu")');
    assert.equal(await goldV2(),60);
    assert.deepEqual(await offers(),original);
    const voices = await expr('window.audioVoices');
    await key('KeyD');
    await delay(210);
    assert.equal(await expr('window.audioVoices'),voices);
    return {voices, mute:true, sameSeed:true};
  });
  for(const [path,selector] of [['/tools','h1'],['/team-builder','main'],['/database','main'],['/en/roll-academy','.ra-page h1']]) {
    await check('regression '+path,async()=>{await goto(path,selector);return await expr('document.title')});
  }
} finally { socket.close(); }
if(failed)process.exitCode=1;
