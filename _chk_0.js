
// ================================================================
//  游戏逻辑 — 完整保留，仅 UI 样式焕新
//  包含：10模式×3难度 · 慢升级 · 手柄 · 灵敏度 · 全部玩法
// ================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const W=600, H=800;

// ---------- DOM ----------
const livesSpan=document.getElementById('livesDisplay');
const scoreSpan=document.getElementById('scoreDisplay');
const waveSpan=document.getElementById('waveDisplay');
const stageSpan=document.getElementById('stageDisplay');
const levelSpan=document.getElementById('levelDisplay');
const expFill=document.getElementById('expFill');
const killStat=document.getElementById('killStat');
const timerDisplay=document.getElementById('timerDisplay');
const upgradePanel=document.getElementById('upgradePanel');
const upgradeGrid=document.getElementById('upgradeGrid');
const gameoverPanel=document.getElementById('gameoverPanel');
const finalScore=document.getElementById('finalScore');
const finalWave=document.getElementById('finalWave');
const finalStage=document.getElementById('finalStage');
const finalKills=document.getElementById('finalKills');
const finalCombo=document.getElementById('finalCombo');
const finalMode=document.getElementById('finalMode');
const restartBtn=document.getElementById('restartBtn');
const backMenuBtn=document.getElementById('backMenuBtn');
const modePanel=document.getElementById('modePanel');
const modeGrid=document.getElementById('modeGrid');
const vehicleRow=document.getElementById('vehicleRow');
const vehicleGrid=document.getElementById('vehicleGrid');
const ammoRow=document.getElementById('ammoRow');
const ammoGrid=document.getElementById('ammoGrid');
const ammoTitle=document.getElementById('ammoTitle');
const ammoNote=document.getElementById('ammoNote');
const onlineRow=document.getElementById('onlineRow');
const onlineStatus=document.getElementById('onlineStatus');
const roomCode=document.getElementById('roomCode');
const createRoomBtn=document.getElementById('createRoomBtn');
const joinRoomBtn=document.getElementById('joinRoomBtn');
const leaveRoomBtn=document.getElementById('leaveRoomBtn');
const onlineLine=document.getElementById('onlineLine');
const relayUrl=document.getElementById('relayUrl');
const weaponInfo=document.getElementById('weaponInfo');
const diffRow=document.getElementById('diffRow');
const startBtn=document.getElementById('startBtn');
const exitBtn=document.getElementById('exitBtn');
const gameSensitivity=document.getElementById('gameSensitivity');
const gameSensVal=document.getElementById('gameSensVal');
const menuSensitivity=document.getElementById('menuSensitivity');
const menuSensVal=document.getElementById('menuSensVal');
const gamepadStatus=document.getElementById('gamepadStatus');
const menuGamepadStatus=document.getElementById('menuGamepadStatus');

// ---------- 灵敏度 ----------
let sensitivity = 0.18;
function updateSensitivity(val){
    const v = parseInt(val) / 100;
    sensitivity = Math.max(0.02, Math.min(0.50, v));
    gameSensVal.textContent = sensitivity.toFixed(2);
    menuSensVal.textContent = sensitivity.toFixed(2);
}
gameSensitivity.addEventListener('input', function(){ updateSensitivity(this.value); });
menuSensitivity.addEventListener('input', function(){ updateSensitivity(this.value); gameSensitivity.value = this.value; });
updateSensitivity(gameSensitivity.value);

// ---------- 音效 ----------
let audioCtx=null;
function initAudio(){ if(!audioCtx){ try{ audioCtx=new(window.AudioContext||window.webkitAudioContext)(); }catch(_){} } }
let _sndT={}; function _sndOk(k,ms){ const t=Date.now(); if(t-(_sndT[k]||0)<ms) return false; _sndT[k]=t; return true; }
function playShoot(){ if(!audioCtx||!_sndOk('shoot',45))return; try{ const o=audioCtx.createOscillator(),g=audioCtx.createGain(); o.connect(g);g.connect(audioCtx.destination); o.type='square'; o.frequency.setValueAtTime(900,audioCtx.currentTime); o.frequency.exponentialRampToValueAtTime(300,audioCtx.currentTime+0.04); g.gain.setValueAtTime(0.04,audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.04); o.start(); o.stop(audioCtx.currentTime+0.04); }catch(_){} }
function playHit(){ if(!audioCtx||!_sndOk('hit',40))return; try{ const o=audioCtx.createOscillator(),g=audioCtx.createGain(); o.connect(g);g.connect(audioCtx.destination); o.type='sine'; o.frequency.setValueAtTime(600,audioCtx.currentTime); o.frequency.exponentialRampToValueAtTime(150,audioCtx.currentTime+0.06); g.gain.setValueAtTime(0.05,audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.06); o.start(); o.stop(audioCtx.currentTime+0.06); }catch(_){} }
function playExplode(p=1){ if(!audioCtx||!_sndOk('exp',60))return; try{ const o=audioCtx.createOscillator(),g=audioCtx.createGain(); o.connect(g);g.connect(audioCtx.destination); o.type='sawtooth'; o.frequency.setValueAtTime(250*p,audioCtx.currentTime); o.frequency.exponentialRampToValueAtTime(40*p,audioCtx.currentTime+0.2); g.gain.setValueAtTime(0.07,audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.2); o.start(); o.stop(audioCtx.currentTime+0.2); }catch(_){} }
function playLevelUp(){ if(!audioCtx)return; try{ const o=audioCtx.createOscillator(),g=audioCtx.createGain(); o.connect(g);g.connect(audioCtx.destination); o.type='sine'; o.frequency.setValueAtTime(523,audioCtx.currentTime); o.frequency.setValueAtTime(659,audioCtx.currentTime+0.08); o.frequency.setValueAtTime(784,audioCtx.currentTime+0.16); g.gain.setValueAtTime(0.05,audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001,audioCtx.currentTime+0.25); o.start(); o.stop(audioCtx.currentTime+0.25); }catch(_){} }

// ---------- 游戏状态 ----------
const STATE={PLAYING:0, UPGRADING:1, GAMEOVER:2, MENU:3};
let gameState=STATE.MENU;
let frame=0, score=0, lives=3, wave=0, stage=0, kills=0, maxCombo=0, comboCount=0, difficulty=1, screenShake=0, gameTime=0;
let timerMax=0, timerCurrent=0, timerActive=false;
let modeIndex=0, diffIndex=0;
let coreHP=100, coreMaxHP=100, coreActive=false;
let darkMode=false, chaosMode=false;

// ---------- 联机对战状态（Supabase Realtime 公共频道广播，无数据库依赖） ----------
const RT_URL='wss://zkkqdeqylpkkjdajzsms.supabase.co/realtime/v1/websocket?apikey=sb_publishable_Ev7jUpBHaXoPCxeEzGcSpw_vk6Jfx42&vsn=1.0.0';
let online={ role:null, code:'', ws:null, ref:0, topic:'', server:'', joined:false, id:Math.random().toString(36).slice(2,8), playing:false, started:false, peer:null, hostInfo:null, input:null, view:null, seq:0, sentEnd:false, endHandled:false, guestDash:false, lastInputAt:0, lastStateAt:0, pSlow:0 };

const player={
x:W/2,y:H-80,w:30,h:36,speed:4.5,shootCooldown:0,shootInterval:8,invincible:0,
damage:1,bulletSpeed:8,bulletSize:4,extraBullets:0,shieldHP:0,maxShieldHP:0,
skillCooldown:0,skillMaxCooldown:500,skillActive:false,skillTimer:0,skillType:'slow',
rapidFire:false,rapidTimer:0,weaponTier:0,nukeCooldown:0,vx:0,vy:0,duelDashCd:0,
};

let bullets=[], enemyBullets=[], enemies=[], particles=[], floatingTexts=[], powerups=[], stars=[], boss=null, bossActive=false;
let fx=[], nukeFx=[], strikePlanes=[], strikeBombs=[], allies=[], friendlyShots=[], bossHelper=null, redArmyTimer=300, flashAlpha=0;
let aiWing=null, duelAI=null, duel=null; // AI 系统：僚机 / 人机对决
let peerBullets=[]; // 联机：客机 → 房主的客机子弹镜像（房主渲染用）
let _lastPeerSeq=-1; // 客机子弹镜像去重序号
let onlineRenderBullets={pb:[],eb:[],seq:-1}; // 联机客机端：本地推进的子弹渲染镜像（20Hz 快照 → 60fps 平滑）
let taunt={speaker:'',text:'',t:0,life:1}, tauntCd=0, tauntVoiceOn=true;
try{ const tv=document.getElementById('tauntVoice'); if(tv){ tauntVoiceOn=tv.checked!==false; tv.addEventListener('change',()=>{ tauntVoiceOn=!!tv.checked; if(!tauntVoiceOn){ if(window.speechSynthesis) window.speechSynthesis.cancel(); } }); } }catch(e){}
let totalKills=0, level=1, exp=0, expToNext=250;

// ---------- 手柄 ----------
let gamepadConnected = false;
let gamepadIndex = -1;
let gamepadButtonPressed = { a:false };
function updateGamepadStatus(connected){
    gamepadConnected = connected;
    const cls = connected ? 'on' : 'off';
    const txt = connected ? '🎮 ✔' : '🎮 ✕';
    gamepadStatus.textContent = txt;
    gamepadStatus.className = 'gamepad-badge ' + cls;
    menuGamepadStatus.textContent = connected ? '🎮 已连接' : '🎮 —';
    menuGamepadStatus.className = 'gp-status' + (connected ? ' on' : '');
}
window.addEventListener('gamepadconnected', (e) => { gamepadIndex = e.gamepad.index; updateGamepadStatus(true); });
window.addEventListener('gamepaddisconnected', (e) => { if(e.gamepad.index===gamepadIndex){ gamepadIndex=-1; updateGamepadStatus(false); } });
function getGamepad(){
    if(gamepadIndex<0) return null;
    const gp = navigator.getGamepads ? navigator.getGamepads()[gamepadIndex] : null;
    if(!gp || !gp.connected){ updateGamepadStatus(false); gamepadIndex=-1; return null; }
    return gp;
}

function minModeIsPlane(){ return MODES[modeIndex] && (MODES[modeIndex].id==='plane' || MODES[modeIndex].id==='planeBoss' || MODES[modeIndex].id==='planeDuel' || MODES[modeIndex].id==='planeOnline'); }
function isDuelMode(){ return !!(MODES[modeIndex] && MODES[modeIndex].id==='planeDuel'); }
function isOnlineMode(){ return !!(MODES[modeIndex] && MODES[modeIndex].id==='planeOnline'); }

// ---------- 模式 ----------
const MODES = [
{ id:'classic', name:'经典生存', icon:'✦', desc:'平衡成长，稳扎稳打' },
{ id:'endless', name:'无尽杀戮', icon:'⚔', desc:'无限波次，越战越勇' },
{ id:'timed', name:'限时挑战', icon:'⏱', desc:'60秒极限得分' },
{ id:'defend', name:'守护核心', icon:'◈', desc:'保护中央核心' },
{ id:'bullethell', name:'弹幕地狱', icon:'☄', desc:'密集弹幕，极限闪避' },
{ id:'speedster', name:'极速追击', icon:'↯', desc:'敌人高速，反应至上' },
{ id:'bossrush', name:'Boss Rush', icon:'👑', desc:'连续Boss战' },
{ id:'powerup', name:'道具狂欢', icon:'🎁', desc:'道具翻倍，快速成长' },
{ id:'dark', name:'暗影突袭', icon:'☽', desc:'视野受限，步步为营' },
{ id:'chaos', name:'混沌风暴', icon:'🌀', desc:'一切随机，混乱之治' },
{ id:'plane', name:'飞机经典', icon:'✈', desc:'经典生存 · 自选子弹 · 🤖 AI 僚机护航' },
{ id:'planeBoss', name:'飞机Boss', icon:'👑', desc:'Boss 连战 · 🤖 AI 接管蒋介石：预判走位 / 闪现 / 弹幕协同' },
{ id:'planeDuel', name:'AI 对战', icon:'🤖', desc:'人机 1v1 · 反应 16ms 的 AI 对手（可自选座驾/子弹）' },
{ id:'planeOnline', name:'联机对战', icon:'🌐', desc:'联机 1v1 · 创建房间/输入 4 位房间码，与好友实时对战' },
];
const DIFFICULTIES = [
{ name:'简单', multiplier:0.6 },
{ name:'普通', multiplier:1.0 },
{ name:'困难', multiplier:1.6 },
{ name:'地狱', multiplier:2.2 },
];
// ---------- AI 难度等级（随难度按钮 简单/普通/困难/地狱 切换） ----------
const AI_LEVELS = [
{ name:'新兵', speed:1.9, fireCd:24, lead:4,  dashCd:240, dodgeWin:40, hp:140, dmg:6,  ringCd:150, ringN:6,  triple:5, bulletSpd:2.8 },
{ name:'老兵', speed:2.8, fireCd:15, lead:10, dashCd:150, dodgeWin:52, hp:200, dmg:9,  ringCd:120, ringN:8,  triple:4, bulletSpd:3.2 },
{ name:'王牌', speed:3.6, fireCd:11, lead:14, dashCd:100, dodgeWin:64, hp:260, dmg:12, ringCd:96,  ringN:10, triple:3, bulletSpd:3.6 },
{ name:'恶魔', speed:4.4, fireCd:8,  lead:17, dashCd:70,  dodgeWin:74, hp:320, dmg:15, ringCd:78,  ringN:12, triple:2, bulletSpd:4.0 },
];
function aiLevelIdx(){ return Math.min(AI_LEVELS.length-1, Math.max(0, diffIndex)); }
function aiCfg(){ return AI_LEVELS[aiLevelIdx()]; }

// ---------- 飞机模式：可选座驾 ----------
// 每个角色特点不同：
//  zero  零式战斗机：均衡型，射速快，升级后双管齐射
//  nine  九号电摩　：火力型，单发伤害高，射速更快，升级后穿透
//  trump 特朗普　　：不持枪，自动召唤飞机投弹轰炸敌人（空格仍可发射胖子核弹）
//  pro   和平精英大手子：手持「没国大子弹」，口径大、伤害×2.6、穿透，射速慢
const VEHICLES = [
 { id:'zero', name:'日本零式战斗机', short:'零式', img:'assets/plane/zero.png', desc:'均衡型 · 射速快，升级后双管齐射', kind:'gun', speed:4.9 },
 { id:'nine', name:'九号电摩', short:'九号电摩', img:'assets/plane/ninebot.png', desc:'火力型 · 伤害随升级提升并穿透，射速更快', kind:'gun', speed:4.4 },
 { id:'trump', name:'特朗普', short:'特朗普', img:'assets/plane/trump.png', desc:'不持枪 · 自动召唤飞机投弹轰炸敌人', kind:'summon', speed:4.2 },
 { id:'pro', name:'和平精英大手子', short:'大手子', img:'assets/plane/pro.png', desc:'手持没国大子弹 · 大口径、高伤害、穿透、慢射速', kind:'gun', speed:4.1 },
];
let vehicleIndex = 0;
function currentVehicle(){ return VEHICLES[vehicleIndex] || VEHICLES[0]; }
// ---------- 飞机模式：子弹选择（TNT / 火焰弹 / 雪球；胖子核弹为空格大招） ----------
const AMMOS = [
 { id:'tnt', name:'TNT 子弹', icon:'', img:'assets/plane/tnt.png', desc:'命中后小范围爆炸' },
 { id:'flame', name:'火焰弹', icon:'🔥', img:'', desc:'点燃怪物，灼烧 3 秒' },
 { id:'snow', name:'雪球', icon:'❄', img:'', desc:'只击退不伤害，换有伤害的子弹才能击杀' },
];
let ammoIndex = 0;
function currentAmmo(){ return AMMOS[ammoIndex] || AMMOS[0]; }
const NUKE = { name:'胖子核弹', cooldown:720 };
const SPRITES = {};
[['zero','assets/plane/zero.png'],['nine','assets/plane/ninebot.png'],['soldier','assets/plane/soldier.png'],['bomb','assets/plane/bomb.png'],['thug','assets/plane/thug.png'],['ball','assets/plane/ball.png'],['cue','assets/plane/cue.png'],['final','assets/plane/final.png'],['tnt','assets/plane/tnt.png'],['chiang','assets/plane/chiang.png'],['hirohito','assets/plane/hirohito.png'],['tank','assets/plane/tank.png'],['trump','assets/plane/trump.png'],['pro','assets/plane/pro.png'],['nuke','assets/plane/nuke.png'],['explosion','assets/plane/explosion.png'],['redarmy','assets/plane/redarmy.png'],['jet','assets/plane/jet.png']]
 .forEach(([k,src])=>{ const im = new Image(); im.src = src; SPRITES[k] = im; });
function planeWeaponInfo(){
 const v = currentVehicle();
 if(v.kind==='summon'){ return '特朗普 · 召唤飞机×'+(1+(player.weaponTier>=1?1:0)); }
 const a = currentAmmo();
 if(v.id==='pro'){ return '大手子 · 没国' + a.name + (player.weaponTier>=1?' · 双管':''); }
 let s = v.short + ' · ' + a.name;
 if(player.weaponTier>=1) s += (player.weaponTier>=2 ? ' · 三向' : ' · 双管');
 return s;
}
function planeMaxTier(){ return currentVehicle().kind==='summon' ? 1 : 2; }

function getModeConfig(modeIdx, diffIdx){
const diff=DIFFICULTIES[diffIdx].multiplier;
const mode=MODES[modeIdx];
const base={ enemySpeed:1.2*diff, enemySpawn:40/diff, enemyHP:1, enemyCount:6, bulletSpeed:1, dropRate:0.12, coreHP:100 };
switch(mode.id){
case 'classic': return { ...base, enemySpawn:35/diff, enemyCount:5+Math.floor(diff*2) };
case 'endless': return { ...base, enemySpawn:25/diff, enemyCount:8+Math.floor(diff*3), enemySpeed:1.4*diff };
case 'timed': return { ...base, enemySpawn:30/diff, enemyCount:6+Math.floor(diff*2), timer:60 };
case 'defend': return { ...base, enemySpawn:28/diff, enemyCount:4+Math.floor(diff*2), coreHP:80+20*(1/diff), enemySpeed:1.0*diff };
case 'bullethell': return { ...base, enemySpawn:20/diff, enemyCount:5+Math.floor(diff*2), bulletSpeed:1.6*diff, enemySpeed:0.8*diff };
case 'speedster': return { ...base, enemySpawn:30/diff, enemyCount:6+Math.floor(diff*2), enemySpeed:2.2*diff };
case 'bossrush': return { ...base, enemySpawn:0, enemyCount:0, bossOnly:true };
case 'powerup': return { ...base, enemySpawn:35/diff, enemyCount:5+Math.floor(diff*2), dropRate:0.30 };
case 'dark': return { ...base, enemySpawn:30/diff, enemyCount:6+Math.floor(diff*2), dark:true };
case 'chaos': return { ...base, enemySpawn:25/diff, enemyCount:6+Math.floor(diff*2), chaos:true };
case 'plane': return { ...base, enemySpawn:32/diff, enemyCount:5+Math.floor(diff*2) };
case 'planeBoss': return { ...base, enemySpawn:0, enemyCount:0, bossOnly:true };
case 'planeDuel': return { ...base, enemySpawn:1e9, enemyCount:0, aiDuel:true };
case 'planeOnline': return { ...base, enemySpawn:1e9, enemyCount:0, onlineDuel:true };
default: return base;
}
}

function rand(a,b){ return Math.random()*(b-a)+a; }
function randInt(a,b){ return Math.floor(rand(a,b+1)); }
function dist(a,b){ return Math.hypot(a.x-b.x, a.y-b.y); }
function clamp(v,min,max){ return Math.max(min, Math.min(max, v)); }

function initStars(){ stars=[]; for(let i=0;i<100;i++){ stars.push({x:Math.random()*W,y:Math.random()*H,size:Math.random()*1.8+0.4,speed:Math.random()*0.5+0.2,brightness:Math.random()*0.6+0.3,twinkle:Math.random()*Math.PI*2}); } }
initStars();

function emitExplosion(x,y,color,count=14,speed=5){
const r=parseInt(color.slice(1,3),16)||255,g=parseInt(color.slice(3,5),16)||200,b=parseInt(color.slice(5,7),16)||100;
for(let i=0;i<count;i++){ const a=rand(0,Math.PI*2), sp=rand(1,speed), sz=rand(2,6); particles.push({x:x+rand(-4,4),y:y+rand(-4,4),vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-rand(0,1.5),life:1,decay:rand(0.012,0.035),size:sz,r:clamp(r+rand(-30,30),0,255),g:clamp(g+rand(-30,30),0,255),b:clamp(b+rand(-30,30),0,255),gravity:0.04}); }
for(let i=0;i<4;i++){ const a=rand(0,Math.PI*2), sp=rand(0.5,2); particles.push({x:x+rand(-2,2),y:y+rand(-2,2),vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-rand(0,0.5),life:1,decay:rand(0.02,0.05),size:rand(1,2.5),r:255,g:255,b:255,gravity:0.01}); }
}
function emitFloatingText(x,y,text,color='#fff',size=22){ floatingTexts.push({x,y,text,color,size,life:1,vy:-1.8,decay:0.018}); }

function spawnEnemy(isElite=false, cfg){
const mode=MODES[modeIndex].id;
const diff=DIFFICULTIES[diffIndex].multiplier;
const types=['normal','fast','heavy','shooter'];
if(mode==='bullethell') types.push('shooter','shooter');
if(mode==='speedster') types.push('fast','fast');
let type=types[randInt(0,types.length-1)];
if(isElite) type='elite';
let size,speed,color,hp,scoreVal,shootRate;
switch(type){
case 'normal': size=rand(22,30); speed=rand(1.0,2.0); color='#ff6b6b'; hp=1; scoreVal=10; shootRate=0; break;
case 'fast': size=rand(16,22); speed=rand(2.5,4.0); color='#feca57'; hp=1; scoreVal=15; shootRate=0; break;
case 'heavy': size=rand(36,48); speed=rand(0.7,1.3); color='#a29bfe'; hp=randInt(2,4); scoreVal=25; shootRate=0; break;
case 'shooter': size=rand(26,34); speed=rand(0.8,1.6); color='#ff9ff3'; hp=1; scoreVal=20; shootRate=40+randInt(0,30); break;
case 'elite': size=rand(40,56); speed=rand(0.7,1.4); color='#e056a0'; hp=randInt(4,8); scoreVal=50; shootRate=30+randInt(0,20); break;
}
if(mode==='speedster'){ speed*=1.8; size*=0.85; }
if(mode==='bullethell'){ shootRate=Math.max(20, (shootRate||40)*0.6); }
if(mode==='defend'){ hp*=1.2; }
const enemy={ type,x:rand(size/2,W-size/2), y:-size, w:size,h:size,speed:speed*(0.8+0.4*diff), color,hp,maxHp:hp,score:scoreVal, shootRate, shootTimer:randInt(0,shootRate), wobble:rand(0,Math.PI*2), wobbleSpeed:rand(0.01,0.04), wobbleAmp:type==='fast'?rand(0.5,2.0):rand(0,0.8), isElite:isElite||false, };
enemies.push(enemy);
}

function spawnBoss(cfg){
const diff=DIFFICULTIES[diffIndex].multiplier;
const isPlaneBoss = MODES[modeIndex].id==='planeBoss';
if(isPlaneBoss){
  // 飞机Boss：蒋介石坐镇，会召唤天皇辅助 / 日本鬼子小兵 / 坦克，时不时有红军援军来帮玩家
  const size=112;
  const hpBase=Math.floor(70+diff*35+wave*25+aiLevelIdx()*10);
  boss={ x:W/2,y:-size,w:size,h:size*1.12,speed:0.6+diff*0.15, hp:hpBase,maxHp:hpBase,color:'#c0392b', shootTimer:0,shootInterval:Math.max(20,35-diff*3), moveTimer:0,targetX:W/2, score:300+Math.floor(diff*120), entered:false, phase:1, enrageThreshold:0.4, kind:'chiang', name:'蒋介石', minionTimer:150, hiroTimer:240, tankTimer:300, burn:0, knockV:0, ai:true, dashCd:0, invuln:0, dashFx:0, burstTimer:110, aiT:0 };
  bossActive=true; bossHelper=null;
  emitFloatingText(W/2,90,'⚠️ 蒋介石 BOSS 来袭!','#ff7675',34);
  emitFloatingText(W/2,132,'🤖 AI('+aiCfg().name+')已接管：预判走位 · 闪现 · 弹幕协同 · 天皇/坦克/小兵助阵','#74b9ff',18);
  showTaunt('🤖 蒋介石','spawn',{force:true,life:170});
  playExplode(0.3);
  return;
}
const size=70;
const hpBase=12+Math.floor(diff*8)+Math.floor(wave*2);
boss={ x:W/2,y:-size,w:size,h:size,speed:0.6+diff*0.15, hp:hpBase,maxHp:hpBase,color:'#e17055', shootTimer:0,shootInterval:Math.max(20,35-diff*3), moveTimer:0,targetX:W/2, score:150+Math.floor(diff*40), entered:false, phase:1, enrageThreshold:0.4, kind:'orb', name:'BOSS', burn:0, knockV:0 };
bossActive=true;
emitFloatingText(W/2,100,'⚠️ BOSS 来袭!','#ff7675',34);
playExplode(0.3);
}

function spawnPowerup(x,y,cfg){
const rate=cfg?.dropRate||0.12;
if(Math.random()<rate){
const types=['shield','rapid','bomb'];
const type=types[randInt(0,2)];
const colors={shield:'#00d2d3',rapid:'#f9ca24',bomb:'#ff6b6b'};
const symbols={shield:'🛡️',rapid:'⚡',bomb:'💣'};
powerups.push({x,y,type,radius:14,speed:1.5,color:colors[type],symbol:symbols[type],life:400});
}
}

let currentCfg=null;
function resetGame(cfg){
gameState=STATE.PLAYING;
frame=0; score=0; lives=3; wave=0; stage=0; kills=0; maxCombo=0; comboCount=0; screenShake=0; gameTime=0;
totalKills=0; level=1; exp=0; expToNext=250;
bullets=[]; enemyBullets=[]; enemies=[]; particles=[]; floatingTexts=[]; powerups=[]; boss=null; bossActive=false;
fx=[]; nukeFx=[]; strikePlanes=[]; strikeBombs=[]; allies=[]; friendlyShots=[]; bossHelper=null; redArmyTimer=300; flashAlpha=0;
coreHP=cfg?.coreHP||100; coreMaxHP=coreHP; coreActive=(MODES[modeIndex].id==='defend');
timerMax=cfg?.timer||0; timerCurrent=timerMax; timerActive=timerMax>0;
darkMode=cfg?.dark||false; chaosMode=cfg?.chaos||false;
player.x=W/2; player.y=H-80; player.invincible=60; player.shootCooldown=0;
player.damage=1; player.bulletSpeed=8; player.bulletSize=4; player.extraBullets=0;
player.shieldHP=0; player.maxShieldHP=0; player.skillCooldown=0; player.skillActive=false; player.skillTimer=0;
player.skillType='slow'; player.rapidFire=false; player.rapidTimer=0; player.shootInterval=8; player.speed=minModeIsPlane()?currentVehicle().speed:4.5; player.weaponTier=0; player.nukeCooldown=0; player.vx=0; player.vy=0; player.duelDashCd=0;
aiWing=null; duelAI=null; duel=null; taunt={speaker:'',text:'',t:0,life:1}; tauntCd=0;
if(MODES[modeIndex].id==='plane'){ aiWing=makeWingman(); aiWing.x=clamp(player.x-70,44,W-44); aiWing.y=clamp(player.y-40,60,H-40); showTaunt('🤖 僚机','wing',{force:true,life:150,cd:120}); }
else if(MODES[modeIndex].id==='planeDuel'){ duelReset(); }
else if(MODES[modeIndex].id==='planeOnline'){ onlineResetMatch(); }
currentCfg=cfg;
try{ const gh=document.querySelector?document.querySelector('#gameoverPanel h1'):null; if(gh) gh.textContent='✦ 坠毁'; }catch(e){}
updateUI(); updateExpBar(); upgradePanel.style.display='none'; gameoverPanel.classList.remove('show');
}

const _uiCache={};
function _setText(el,key,val){ if(el && _uiCache[key]!==val){ _uiCache[key]=val; el.textContent=val; } }
function updateUI(){
_setText(livesSpan,'lives',lives);
_setText(scoreSpan,'score',score);
_setText(waveSpan,'wave',wave);
_setText(stageSpan,'stage',stage);
_setText(levelSpan,'level',level);
_setText(killStat,'kill',kills);
if(weaponInfo){
  let w='';
  if(minModeIsPlane() && gameState!==STATE.MENU){
    if(isDuelMode() || isOnlineMode()){
      const dk = (duel&&duel.dashCd>0) ? ('⚡'+Math.ceil(duel.dashCd/60)+'s') : '⚡就绪(空格)';
      w = isOnlineMode() ? (planeWeaponInfo() + ' · 联机['+(online.role==='guest'?'客机':'房主')+'] · ' + dk) : (planeWeaponInfo() + ' · 人机对决['+aiCfg().name+'] · ' + dk);
    } else {
      const nk = player.nukeCooldown>0 ? ('☢'+Math.ceil(player.nukeCooldown/60)+'s') : '☢就绪(空格)';
      w = planeWeaponInfo() + ' · ' + nk;
    }
  }
  _setText(weaponInfo,'weapon',w);
}
let td=''; if(timerActive){ td='⏱ '+Math.ceil(timerCurrent/60)+'s'; }
_setText(timerDisplay,'timer',td);
}
function updateExpBar(){ const w=Math.min(100,(exp/expToNext)*100).toFixed(2)+'%'; if(_uiCache.expw!==w){ _uiCache.expw=w; expFill.style.width=w; } }

const upgradeDefs=[
{id:'damage',name:'⚔ 攻击',desc:'+0.5伤害',icon:'⚔',apply:()=>{ player.damage+=0.5; }},
{id:'speed',name:'↯ 移速',desc:'+0.6速度',icon:'↯',apply:()=>{ player.speed+=0.6; }},
{id:'fireRate',name:'🔥 射速',desc:'间隔-0.5',icon:'🔥',apply:()=>{ player.shootInterval=Math.max(3,player.shootInterval-0.5); }},
{id:'bulletSpeed',name:'✦ 弹速',desc:'+1.5',icon:'✦',apply:()=>{ player.bulletSpeed+=1.5; }},
{id:'bulletSize',name:'◈ 弹体',desc:'+2尺寸',icon:'◈',apply:()=>{ player.bulletSize+=2; }},
{id:'extraBullet',name:'☄ 分裂',desc:'+1额外弹',icon:'☄',apply:()=>{ player.extraBullets+=1; }},
{id:'shield',name:'◈ 护盾',desc:'+1护盾层',icon:'◈',apply:()=>{ player.maxShieldHP+=1; player.shieldHP=player.maxShieldHP; }},
{id:'life',name:'♥ 生命',desc:'+1生命上限',icon:'♥',apply:()=>{ lives+=1; updateUI(); }},
{id:'skillSlow',name:'⏱ 时间减速',desc:'主动技能',icon:'⏱',apply:()=>{ player.skillType='slow'; player.skillMaxCooldown=450; }},
{id:'skillShield',name:'◈ 护盾技能',desc:'主动技能',icon:'◈',apply:()=>{ player.skillType='shield'; player.skillMaxCooldown=550; }},
];
function showUpgradePanel(){
gameState=STATE.UPGRADING;
const pool=[...upgradeDefs].filter(d=>!(minModeIsPlane() && (d.id==='skillSlow'||d.id==='skillShield')));
let forcedUpgrade=null;
if(minModeIsPlane() && player.weaponTier < planeMaxTier()){
  const v=currentVehicle();
  const descs = {
    zero:['单发 → 双管齐射','双管齐射 → 三向齐射'],
    nine:['单发 → 双发 + 穿透','双发穿透 → 三向散射 + 穿透+2'],
    pro:['单持没国大子弹 → 双管巨弹','双管巨弹 → 三向巨弹'],
    trump:['召唤飞机×1 → 召唤飞机×2，投弹更猛','召唤飞机×2 → 召唤飞机×3，投弹更猛'],
  };
  const arr=descs[v.id]||descs.zero;
  const d=arr[Math.min(player.weaponTier, arr.length-1)];
  forcedUpgrade={ id:'planeWeapon', name: v.kind==='summon'?'✈ 空军扩编':'✈ 武器升级', icon:'✈', desc:d, apply:()=>{ player.weaponTier++; emitFloatingText(player.x, player.y-50, '✈ '+(v.kind==='summon'?'空军扩编：':'武器升级：')+planeWeaponInfo(), '#ffd166', 26); } };
}
const shuffled=pool.sort(()=>Math.random()-0.5);
let choices=shuffled.slice(0,4);
if(forcedUpgrade) choices=[forcedUpgrade, ...shuffled.slice(0,3)];
upgradeGrid.innerHTML='';
choices.forEach(def=>{
const card=document.createElement('div');
card.className='upgrade-card';
card.innerHTML=`<span class="icon">${def.icon}</span><div class="name">${def.name}</div><div class="desc">${def.desc}</div>`;
card.addEventListener('click',()=>{ def.apply(); upgradePanel.style.display='none'; gameState=STATE.PLAYING; updateUI(); updateExpBar(); });
upgradeGrid.appendChild(card);
});
upgradePanel.style.display='block';
}

// ---------- 飞机模式武器：子弹选择（TNT / 火焰弹 / 雪球）+ 角色特性 ----------
let trumpSummonNotified=false;
function addFx(x,y,scale=1,life=24){ if(fx.length>=26) fx.shift(); fx.push({x,y,scale,t:0,life,rot:rand(-0.35,0.35)}); }
function emitBurnParticle(x,y){
  particles.push({x,y,vx:rand(-0.5,0.5),vy:rand(-2.2,-0.8),life:1,decay:rand(0.03,0.055),size:rand(2.2,5),r:255,g:randInt(120,190),b:randInt(20,60),gravity:-0.03});
}
function igniteTarget(t,b){
  t.burn=Math.max(t.burn||0, b.burnTime||180);
  if(!t.burnDmg||b.burnDmg>t.burnDmg) t.burnDmg=b.burnDmg;
  if(t.burnTick===undefined||t.burnTick<=0) t.burnTick=30;
}
function makePlaneBullet(ammoId,x,y,dmgMul,sizeMul){
  const base = ammoId==='flame' ? {w:28,h:40,speed:1.05,dmg:0.8}
             : ammoId==='snow' ? {w:32,h:32,speed:1.15,dmg:0}
             : {w:50,h:56,speed:0.95,dmg:1.6};
  const b={ x,y, w:base.w*sizeMul, h:base.h*sizeMul, speed:player.bulletSpeed*base.speed, damage:base.dmg*dmgMul*player.damage, kind:ammoId, ammo:ammoId };
  if(ammoId==='tnt'){ b.aoe=62+(sizeMul>1.4?28:0); b.aoeDmg=b.damage*0.6; b.pierce=0; }
  else if(ammoId==='flame'){ b.burnDmg=0.6*dmgMul*player.damage; b.burnTime=180; b.aoe=0; }
  else { b.damage=0; b.pierce=8; b.aoe=0; b.knock=7.2*sizeMul; }
  return b;
}
function firePlaneWeapon(){
  const v=currentVehicle();
  if(v.kind==='summon') return; // 特朗普不持枪：由 update 中的 summonTrumpPlane() 召唤飞机
  if(bullets.length>140) return; // 性能保护：极端射速下限制同屏子弹数
  const ammo=currentAmmo();
  const up=player.y-player.h/2-8;
  const tier=player.weaponTier;
  const isPro=v.id==='pro', isNine=v.id==='nine';
  let dmgMul=1, sizeMul=1, shots=1, off=22, pierceBonus=0;
  if(v.id==='zero'){ dmgMul=tier>=1?1.25:1; shots=tier>=2?3:(tier>=1?2:1); }
  else if(isNine){ dmgMul=1.15+tier*0.3; pierceBonus=tier; shots=tier>=2?3:(tier>=1?2:1); }
  else if(isPro){ dmgMul=2.6+tier*0.6; sizeMul=1.85; shots=tier>=2?3:(tier>=1?2:1); off=24; pierceBonus=1; }
  for(let s=0;s<shots;s++){
    const dx = shots===1?0 : (shots===2?(s===0?-off:off):(s===0?-off:(s===1?off:0)));
    const b=makePlaneBullet(ammo.id, player.x+dx, up, dmgMul, sizeMul);
    if(ammo.id!=='tnt' && pierceBonus>0) b.pierce=(b.pierce||0)+pierceBonus;
    if(ammo.id==='tnt' && v.id==='pro') b.aoe=62+28+tier*8;
    bullets.push(b);
  }
  for(let i=0;i<player.extraBullets;i++){
    const o=(i+1)*24;
    for(const s of [-1,1]){
      const b=makePlaneBullet(ammo.id, player.x+s*o, up, dmgMul*0.8, sizeMul*0.92);
      if(ammo.id!=='tnt' && pierceBonus>0) b.pierce=(b.pierce||0)+pierceBonus;
      bullets.push(b);
    }
  }
  // 30 级：TNT 强化为巨型 TNT（爆炸范围更大）
  if(level>=30 && ammo.id==='tnt'){
    for(let i=0;i<bullets.length;i++){ const b=bullets[i]; if(b.kind==='tnt'){ b.w*=1.15; b.h*=1.15; b.aoe=Math.max(b.aoe,84); } }
  }
  // 枪口焰
  if(ammo.id==='tnt'||ammo.id==='flame'){
    if(Math.random()<0.7) particles.push({x:player.x+rand(-8,8),y:up-6,vx:rand(-0.6,0.6),vy:rand(-1.8,-0.4),life:1,decay:0.07,size:rand(1.6,3.4),r:255,g:170,b:randInt(40,110),gravity:0});
  }
}
// ---------- 特朗普：召唤飞机投弹 ----------
function summonTrumpPlane(){
  if(strikePlanes.length>=16 || strikeBombs.length>=24) return; // 性能保护
  const tier=player.weaponTier;
  const count=1+tier+player.extraBullets;
  for(let k=0;k<count;k++){
    const x=clamp(player.x+(k%2===0?1:-1)*((k+1)>>1)*46, 36, W-36);
    strikePlanes.push({ x, y:H+40+k*26, targetY:rand(140,250), speed:6.2, dropTimer:16+k*9, dropInterval:24, bombs:4+tier*1, phase:'enter', t:0, wiggle:rand(0,6.28) });
  }
  if(!trumpSummonNotified){ emitFloatingText(player.x, player.y-64, '✈ 特朗普：空军出击!', '#f9d78c', 24); trumpSummonNotified=true; }
  playExplode(0.5);
}
// ---------- 红军援军 ----------
function spawnRedArmy(){
  const diff=DIFFICULTIES[diffIndex].multiplier;
  const side=(allies.length%2===0)?-1:1;
  allies.push({ x:W/2+side*rand(110,190), y:H+70, targetY:rand(150,230), t:0, wobble:rand(0,6.28), fireTimer:30, fireInterval:Math.max(14,26-Math.floor(diff*4)), life:680, phase:'enter' });
  emitFloatingText(W/2, 170, '🚩 红军援军抵达!', '#ff6b6b', 28);
  playLevelUp();
}
// ---------- 蒋介石：召唤小兵 / 坦克 / 天皇辅助 ----------
function spawnMinion(kind,x){
  const diff=DIFFICULTIES[diffIndex].multiplier;
  if(kind==='tank'){
    const size=64, hp=Math.floor(6+diff*4+wave*0.5);
    enemies.push({ type:'tank', kind:'tank', x:clamp(x,46,W-46), y:-size, w:size, h:size, speed:0.5+diff*0.08, color:'#8d9440', hp, maxHp:hp, score:60, shootRate:105, shootTimer:60+randInt(0,40), wobble:0, wobbleSpeed:0.01, wobbleAmp:0, isElite:false, knockV:0, burn:0 });
  } else {
    const size=36, hp=Math.floor(2+diff*0.6);
    enemies.push({ type:'jap', kind:'jap', x:clamp(x,30,W-30), y:-size, w:size, h:size, speed:1.25+diff*0.3, color:'#b0a06a', hp, maxHp:hp, score:20, shootRate:95, shootTimer:60+randInt(0,50), wobble:rand(0,6.28), wobbleSpeed:0.03, wobbleAmp:0.9, isElite:false, knockV:0, burn:0 });
  }
}
function spawnHirohito(b){
  const diff=DIFFICULTIES[diffIndex].multiplier;
  const hp=Math.floor(14+diff*8+wave*3);
  const side=b.x<W/2?1:-1;
  bossHelper={ x:clamp(b.x+side*132,76,W-76), y:-110, w:78, h:100, hp, maxHp:hp, shootTimer:80, t:0, burn:0, knockV:0, score:80+Math.floor(diff*30) };
  emitFloatingText(b.x, b.y+150, '👑 天皇 前来助战!', '#ffd166', 26);
  playExplode(0.4);
}

function killEnemy(e){
  const idx=enemies.indexOf(e);
  if(idx>=0) enemies.splice(idx,1);
  score+=e.score; addExp(e.score); kills++; totalKills++; comboCount++;
  if(comboCount>maxCombo) maxCombo=comboCount;
  const bonus=Math.floor(comboCount/5); if(bonus>0) score+=bonus;
  updateUI(); updateExpBar();
  emitExplosion(e.x,e.y,e.color,16,5.5); playExplode(0.6+Math.random()*0.4);
  addFx(e.x,e.y, clamp(e.w/46,0.7,2.2));
  let txt = e.kind==='tank' ? `💥 坦克被炸毁! +${e.score}` : (e.kind==='hiro' ? `☠ 天皇被击溃! +${e.score}` : `+${e.score}`); if(bonus>0) txt+=` 🔥x${bonus+1}`; if(comboCount>=10) txt+=' COMBO!';
  emitFloatingText(e.x,e.y-10,txt,'#f9d78c',comboCount>=10?30:22);
  screenShake=Math.max(screenShake,3);
  spawnPowerup(e.x,e.y,currentCfg);
}

function aoeBlast(x,y,radius,dmg){
  emitExplosion(x,y,'#ffb347',16,7.5); playExplode(0.5); screenShake=Math.max(screenShake,7);
  addFx(x,y,clamp(radius/46,0.8,2.6));
  const list=enemies.slice();
  for(const e of list){
    if(Math.hypot(e.x-x,e.y-y)<=radius+e.w/2){
      e.hp-=dmg;
      if(e.hp<=0){ killEnemy(e); } else { emitExplosion(e.x,e.y,'#ffffff',6,2); }
    }
  }
  if(bossActive&&boss&&Math.hypot(boss.x-x,boss.y-y)<=radius+boss.w/2){ if(bossTakeDamage(dmg)>0) playHit(); }
  if(bossHelper&&Math.hypot(bossHelper.x-x,bossHelper.y-y)<=radius+bossHelper.w/2){ bossHelper.hp-=dmg; if(bossHelper.hp>0) emitExplosion(bossHelper.x,bossHelper.y,'#ffffff',6,2); }
  // 人机对决：范围爆炸同样伤害 AI 对手
  if((isDuelMode()||isOnlineMode()) && duelAI && duel && !duel.over && Math.hypot(duelAI.x-x,duelAI.y-y)<=radius+duelAI.w/2){
    if(duelAI.invuln<=0){
      const dd=dmg*(duel.aiDmgMult||8); duelAI.hp-=dd; duel.hits++; score+=Math.round(dd*2); playHit(); if(!isOnlineMode() && Math.random()<0.25) showTaunt('🤖 AI 对手','duelHitAI');
      if(duelAI.hp<=0) duelEnd(true);
    }
  }
}

function addExp(amount){
exp += amount;
expToNext = 250 + level * 120;
while(exp >= expToNext){
exp -= expToNext;
level++;
expToNext = 250 + level * 120;
showUpgradePanel();
playLevelUp();
}
updateExpBar();
}

function activateSkill(){
if(gameState!==STATE.PLAYING)return;
if(player.skillCooldown>0)return;
if(player.skillActive)return;
player.skillActive=true;
player.skillTimer=120;
player.skillCooldown=player.skillMaxCooldown;
if(player.skillType==='slow'){ emitFloatingText(W/2,H/2-40,'⏱ 时间减速','#74b9ff',36); playExplode(0.5); }
else if(player.skillType==='shield'){ player.maxShieldHP+=3; player.shieldHP=player.maxShieldHP; emitFloatingText(W/2,H/2-40,'◈ 护盾爆发','#00d2d3',36); playExplode(0.6); player.skillActive=false; player.skillTimer=0; }
}

// ---------- 胖子核弹：飞机模式空格 / 手柄A键大招 ----------
function fireNuke(){
  if(gameState!==STATE.PLAYING) return false;
  if(!minModeIsPlane()) return false;
  if(player.nukeCooldown>0) return false;
  player.nukeCooldown=NUKE.cooldown;
  const cy = Math.min(H*0.32, player.y-240);
  nukeFx.push({x:W/2, y:cy, t:0, life:84});
  flashAlpha=1;
  // 瞬间清图：全屏小怪 / 日本鬼子 / 坦克 / 天皇 直接消灭
  const list=enemies.slice();
  for(const e of list){ emitExplosion(e.x,e.y,'#ffb347',8,5); addFx(e.x,e.y,0.9); killEnemy(e); }
  if(bossHelper){ emitExplosion(bossHelper.x,bossHelper.y,'#ffd166',24,7); addFx(bossHelper.x,bossHelper.y,2); score+=bossHelper.score; kills++; emitFloatingText(bossHelper.x,bossHelper.y-20,`☢ 天皇 被核爆击退! +${bossHelper.score}`,'#ffd166',24); bossHelper=null; }
  if(bossActive&&boss){ const nd=Math.max(18,Math.round(boss.maxHp*0.4)); boss.hp-=nd; emitExplosion(boss.x,boss.y,'#ffb347',20,7); emitFloatingText(boss.x,boss.y-60,'☢ 胖子核弹 -'+nd,'#ff9f1a',30); }
  enemyBullets=[];
  screenShake=Math.max(screenShake,18);
  playExplode(0.25); playExplode(0.6);
  emitFloatingText(W/2, cy-110, '☢ 胖子核弹 · 清场!', '#ffd166', 40);
  updateUI(); updateExpBar();
  return true;
}
// ================================================================
//  AI 系统（本地前端 AI：每帧决策 ≈16ms 反应）
//  ① 飞机经典：AI 僚机护航   ② 飞机Boss：AI 接管蒋介石   ③ 新玩法「AI 对战」1v1 人机对决
// ================================================================
// ---------- AI 嘲讽系统（文字气泡 + 可选语音播报） ----------
const TAUNTS = {
  spawn:['又见面了，这次我可不会手下留情。','你的套路，AI 已经学会了。','准备好被支配了吗？'],
  dodge:['就这？弹道我看得清清楚楚。','闪现！你打得到我吗？','太慢了，像慢动作。','菜就多练。','预判？我预判了你的预判。'],
  bossHit:['有点意思，但还不够。','刮痧呢？','这一下我记下了。','别得意，只是让让你。'],
  summon:['小的们，上！','天皇，助我一臂之力！','坦克开路，碾碎他！','日本鬼子，给我冲！'],
  enrage:['不装了，我摊牌了！','彻底惹怒我了！','接下来可别哭。'],
  bossDead:['算你狠……下一任会替我报仇的！','我还会回来的！','这次算你赢了。'],
  duelStart:['就你？也配和AI打？','三秒之内解决你。','让AI教教你什么叫反应速度。','准备好被零封了吗？'],
  duelDodge:['打不中，气不气？','这就是AI的反应，学着点。','你连我的影子都摸不到。','就这准头？','闪现！继续刮痧吧。'],
  duelHitAI:['刮痧呢？','有点痛……但还不够。','别得意，只是让让你。','就这伤害？给我挠痒痒呢？'],
  duelHitPlayer:['疼吗？这才刚开始。','血条在哭泣哦～','躲都不会躲？','不错，成功激怒我了——才怪。','你走位像在逛花园。'],
  duelWin:['就这水平也敢挑战AI？回家再练十年吧！','太弱了，我还没热身呢。','GG，下次记得多带点血。','菜，是原罪。'],
  duelLose:['……居然赢了？一定是网络卡了！','哼，算你走运，再来一局！','AI只是让着你而已！','别高兴太早，下把我就认真了。'],
  wing:['僚机就位，你专心躲弹！','导弹已锁定，背后交给我。','这发我帮你挡了！','跟着我的节奏，稳。']
};
function pickTaunt(k){ const a=TAUNTS[k]||[]; return a.length? a[Math.floor(Math.random()*a.length)] : ''; }
function speakTaunt(text){
  try{
    if(!tauntVoiceOn || !window.speechSynthesis || typeof SpeechSynthesisUtterance==='undefined') return;
    const clean = String(text).replace(/[～~]/g,'').replace(/AI/g,'A I').replace(/GG/g,'G G');
    const u = new SpeechSynthesisUtterance(clean); u.lang='zh-CN'; u.rate=1.12; u.pitch=0.78; u.volume=0.95;
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
  }catch(e){}
}
function showTaunt(speaker,keyOrText,opts){
  opts=opts||{};
  if(tauntCd>0 && !opts.force) return false;
  const text = TAUNTS[keyOrText] ? pickTaunt(keyOrText) : keyOrText;
  if(!text) return false;
  taunt={speaker,text,t:opts.life||168,life:opts.life||168};
  tauntCd=opts.cd||150;
  if(opts.voice!==false) speakTaunt(text);
  return true;
}
function bossTakeDamage(d){
  if(!boss||!bossActive) return 0;
  if(boss.invuln>0) return 0;        // AI 闪现无敌帧
  let dd=d; if(bossHelper) dd*=0.7;  // 天皇辅助在场：Boss 减伤 30%
  boss.hp-=dd; return dd;
}
// ---------- ① 飞机经典：AI 僚机 ----------
function makeWingman(){
  const hp=6+aiLevelIdx()*2;
  return { x:clamp(player.x-70,44,W-44), y:clamp(player.y-40,60,H-40), w:52,h:52, hp:hp, maxHp:hp, invuln:60, fireCd:16, burstCd:70, tripleCd:50, down:0, t:0, intercepted:0 };
}
function wingmanHit(d){
  const w=aiWing; if(!w||w.down>0||w.invuln>0) return;
  w.invuln=36; w.hp-=d; playHit(); emitExplosion(w.x,w.y,'#4dd0ff',10,3);
  if(w.hp<=0){ w.hp=0; w.down=420; emitExplosion(w.x,w.y,'#ff6b6b',26,6); playExplode(0.7); emitFloatingText(w.x,w.y-30,'☠ AI 僚机被击落! 7 秒后归队','#4dd0ff',24); }
}
function updateWingman(diff){
  const w=aiWing; if(!w) return;
  const wl=aiLevelIdx(); const wlv=AI_LEVELS[wl];
  w.t++;
  if(w.down>0){
    w.down--;
    if(w.down<=0){ w.hp=w.maxHp; w.x=clamp(player.x-64,44,W-44); w.y=clamp(player.y-44,60,H-40); w.invuln=90; emitFloatingText(w.x,w.y-36,'✈ AI 僚机重返战场!','#4dd0ff',22); }
    return;
  }
  if(w.invuln>0) w.invuln--;
  const px=player.x, py=player.y;
  // 走位：跟随玩家左侧编队，逐帧预测敌弹选择最安全格点
  let bestX=clamp(px-70,40,W-40), bestCost=1e9;
  for(let cx=30; cx<=W-30; cx+=12){
    let cost=Math.abs(cx-clamp(px-70,40,W-40))*0.06;
    for(let i=0;i<enemyBullets.length;i++){
      const b=enemyBullets[i]; const vx=b.vx||0, vy=b.vy||b.speed||2;
      for(let t=2;t<=24;t+=4){ const bx=b.x+vx*t, by=b.y+vy*t; if(by>py-130 && by<py+40){ const dx=Math.abs(cx-bx); if(dx<30) cost+=(30-dx)*2.8; } }
    }
    for(let i=0;i<enemies.length;i++){ const e=enemies[i]; if(e.y>H-340){ const dx=Math.abs(cx-(e.x-22)); const rr=e.w/2+30; if(dx<rr) cost+=(rr-dx)*2.2; } }
    if(bossActive&&boss){ const dx=Math.abs(cx-(boss.x-64)); if(boss.y>py-280&&dx<boss.w*0.55+26) cost+=24; }
    if(cost<bestCost){ bestCost=cost; bestX=cx; }
  }
  const ax=bestX, ay=clamp(py-54, 84, H-60);
  const wsp=5.4+wl*0.55;
  w.x+=clamp(ax-w.x,-wsp,wsp); w.y+=clamp(ay-w.y,-wsp*0.85,wsp*0.85);
  w.x=clamp(w.x,30,W-30); w.y=clamp(w.y,64,H-40);
  // 索敌：优先 Boss，其次天皇/坦克/小兵/普通敌人
  let target=null, bd=1e9;
  if(bossActive&&boss&&boss.entered){ target=boss; bd=0; }
  if(bossHelper){ const d=Math.hypot(bossHelper.x-w.x,bossHelper.y-w.y); if(d<bd){ bd=d; target=bossHelper; } }
  for(let i=0;i<enemies.length;i++){ const e=enemies[i]; const d=Math.abs(e.y-w.y)+Math.abs(e.x-w.x)*0.6; if(d<bd && e.y>-60 && e.y<H+20){ bd=d; target=e; } }
  // 机炮
  w.fireCd--;
  if(w.fireCd<=0){
    w.fireCd=Math.max(5, 10-wl);
    if(target){
      const ang=Math.atan2(target.y-w.y, target.x-w.x); const spd=9.4+wl*0.4;
      friendlyShots.push({ x:w.x, y:w.y-8, vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd, damage:1.1+wl*0.35+player.damage*0.35+level*0.08, life:100, color:'#4dd0ff' });
      if(Math.random()<0.3) playShoot();
    }
  }
  // 追踪小导弹（范围爆炸）
  w.burstCd--;
  if(w.burstCd<=0 && target){
    w.burstCd=Math.max(56, 112-wl*15);
    const ang=Math.atan2(target.y-w.y, target.x-w.x); const spd=6.6+wl*0.35;
    friendlyShots.push({ x:w.x+12, y:w.y, vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd, damage:2.2+wl*0.65+player.damage*0.6+level*0.12, life:140, color:'#ffd166', aoe:54, aoeDmg:1.3+wl*0.25+level*0.05 });
    emitExplosion(w.x+12,w.y,'#ffd166',4,1.6);
  }
  // 点防御：拦截最威胁玩家的一发敌弹
  w.tripleCd--;
  if(w.tripleCd<=0){
    w.tripleCd=Math.max(42, 84-wl*12);
    let bi=-1, bdist=1e9;
    for(let i=0;i<enemyBullets.length;i++){ const b=enemyBullets[i]; const d=Math.hypot(b.x-px,b.y-py); if(d<190 && d<bdist && b.y>w.y-80){ bdist=d; bi=i; } }
    if(bi>=0){ const b=enemyBullets[bi]; emitExplosion(b.x,b.y,'#4dd0ff',6,2); enemyBullets.splice(bi,1); w.intercepted++; if(Math.random()<0.5) showTaunt('🤖 僚机','wing'); }
  }
}
// ---------- ③ 新玩法「AI 对战」：1v1 人机对决 ----------
function duelReset(){
  const diff=DIFFICULTIES[diffIndex].multiplier;
  const lv=aiCfg();
  const hp=Math.round(lv.hp + diff*30);
  duel={ playerHP:100, playerMaxHP:100, dashCd:0, hits:0, over:false, aiDmgMult:8, aiBulletDmg:lv.dmg };
  duelAI={ x:W/2, y:130, w:64, h:64, hp:hp, maxHp:hp, fireCd:Math.min(18,lv.fireCd), ringCd:Math.round(lv.ringCd*0.55), dashCd:0, invuln:0, stun:0, burn:0, burnTick:30, burnDmg:0, dashFx:0, t:0, label:'AI 对手' };
  showTaunt('🤖 AI 对手','duelStart',{force:true,life:175});
}
function duelPlayerDash(){
  if(!isDuelMode()||gameState!==STATE.PLAYING||!duel) return;
  if(duel.dashCd>0||player.invincible>20) return;
  duel.dashCd=150;
  player.invincible=Math.max(player.invincible,30);
  emitExplosion(player.x,player.y,'#4dd0ff',12,3);
  emitFloatingText(player.x,player.y-46,'⚡ 闪避冲刺!','#4dd0ff',22);
  playExplode(0.6);
}
function duelPlayerHit(dmg){
  if(gameState!==STATE.PLAYING||!duel||duel.over) return;
  if(player.invincible>0) return;
  if(player.shieldHP>0){ player.shieldHP--; player.invincible=24; emitExplosion(player.x,player.y,'#00d2d3',12,3); playHit(); updateUI(); return; }
  duel.playerHP=Math.max(0,duel.playerHP-dmg);
  player.invincible=34; screenShake=Math.max(screenShake,8); playHit(); emitExplosion(player.x,player.y,'#ff6b6b',12,3.5);
  if(duel.playerHP<=0) duelEnd(false); else showTaunt('🤖 AI 对手','duelHitPlayer');
}
function duelEnd(win){
  if(!duel||duel.over) return;
  duel.over=true;
  if(win){ score+=1500; if(duelAI){ emitExplosion(duelAI.x,duelAI.y,'#ffd166',30,7); addFx(duelAI.x,duelAI.y,2.2); } playExplode(0.3); emitFloatingText(W/2,H/2-120, isOnlineMode()?'🏆 你击败了对手!':'🏆 你击败了 AI 对手!','#ffeaa7',36); }
  kills=duel.hits; wave=1; if(duel.hits>maxCombo) maxCombo=duel.hits;
  if(isOnlineMode() && online.role==='host' && !online.sentEnd){ online.sentEnd=true; onlineSend({t:'end', hostWon:!!win, score:score, hits:duel.hits}); }
  if(!isOnlineMode()) showTaunt('🤖 AI 对手', win?'duelLose':'duelWin',{force:true,life:230});
  gameOver();
  try{
    const h=document.querySelector?document.querySelector('#gameoverPanel h1'):null; if(h) h.textContent = win?'🏆 胜利！':'✦ 被击败';
    finalScore.textContent=score; finalWave.textContent=1; finalStage.textContent='0'; finalKills.textContent=duel.hits;
    finalCombo.textContent=Math.round(duel.playerHP);
    finalMode.textContent=(isOnlineMode()?'联机对战':'AI 对战')+' · '+currentVehicle().name+' · '+(win?'胜利':'失败');
  }catch(e){}
}
function updateDuel(diff){
  const ai=duelAI; if(!ai||!duel) return;
  if(duel.over) return;
  const lv=aiCfg();
  ai.t++;
  // 灼烧
  if(ai.burn>0){
    ai.burn--;
    if(frame%4===0) emitBurnParticle(ai.x+rand(-22,22), ai.y+rand(-24,20));
    ai.burnTick=(ai.burnTick===undefined?30:ai.burnTick)-1;
    if(ai.burnTick<=0){ ai.burnTick=30; const bd=ai.burnDmg||4; ai.hp-=bd; score+=Math.round(bd*2); emitExplosion(ai.x+rand(-16,16),ai.y+rand(-16,16),'#ff9f1a',4,2); if(ai.hp<=0){ duelEnd(true); return; } }
  }
  // —— 玩家子弹命中 AI（TNT 爆炸 / 火焰灼烧 / 雪球冻结）——
  const mult=duel.aiDmgMult;
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i]; let used=false;
    if(b.ammo==='snow'){
      if(rectCollide(b,ai)){
        if(ai.invuln<=0){ ai.stun=Math.max(ai.stun,30); emitExplosion(b.x,b.y,'#cfefff',8,2.4); playHit(); }
        else emitFloatingText(ai.x,ai.y-46,'MISS','#74b9ff',18);
        used=true;
      }
      if(used) bullets.splice(i,1);
      continue;
    }
    if(rectCollide(b,ai)){
      if(ai.invuln>0){ emitFloatingText(ai.x,ai.y-46,'MISS','#74b9ff',18); used=true; }
      else {
        let dmg=b.damage*mult;
        ai.hp-=dmg; duel.hits++; score+=Math.round(dmg*2); playHit(); emitExplosion(b.x,b.y,'#4dd0ff',6,2.4); if(Math.random()<0.25) showTaunt('🤖 AI 对手','duelHitAI');
        if(b.ammo==='flame'){ ai.burn=180; ai.burnDmg=Math.max(ai.burnDmg||0,b.burnDmg*mult); if(!ai.burnTick||ai.burnTick<=0) ai.burnTick=30; }
        const aoeDmg=b.aoeDmg!==undefined?b.aoeDmg:b.damage*0.6;
        if(b.aoe) aoeBlast(b.x,b.y,b.aoe,aoeDmg);
        used=true;
      }
      if(used) bullets.splice(i,1);
      if(ai.hp<=0){ duelEnd(true); return; }
    }
  }
  if(ai.invuln>0) ai.invuln--;
  if(ai.dashFx>0) ai.dashFx--;
  // —— AI 走位：网格评估（躲玩家子弹 + 保持理想交战距离 + 贴近中上部） ——
  if(ai.stun>0){ ai.stun--; }
  else {
    let bestX=ai.x, bestY=ai.y, bestCost=1e9;
    const yMax=Math.max(112, Math.min(320, player.y-170));
    for(let cy=92; cy<=yMax; cy+=28){
      for(let cx=44; cx<=W-44; cx+=22){
        let cost=Math.hypot(cx-ai.x,cy-ai.y)*0.03;
        for(let i=0;i<bullets.length;i++){
          const b=bullets[i]; const vx=b.vx||0, vy=b.vy||b.speed||8; if(vy<=0) continue;
          for(let t=2;t<=20;t+=2){
            const bx=b.x+vx*t, by=b.y-vy*t;
            if(by>cy-lv.dodgeWin && by<cy+lv.dodgeWin){ const dx=Math.abs(cx-bx); const rr=(b.aoe?b.aoe*0.6:0)+b.w*0.5+ai.w*0.34; if(dx<rr) cost+=(rr-dx)*(b.aoe?4.6:2.8); }
          }
        }
        const align=Math.abs(cx-player.x);
        if(align<52) cost+=(52-align)*0.5;
        const wantDist=140+Math.sin(ai.t*0.02)*40;
        cost+=Math.abs(align-wantDist)*0.06;
        cost+=Math.abs(cy-150)*0.03;
        if(cost<bestCost){ bestCost=cost; bestX=cx; bestY=cy; }
      }
    }
    // 当前点威胁
    let danger=0;
    for(let i=0;i<bullets.length;i++){ const b=bullets[i]; const vx=b.vx||0, vy=b.vy||b.speed||8; if(vy<=0) continue; const t=(b.y-ai.y)/vy; if(t<0||t>20) continue; const bx=b.x+vx*t; const rr=(b.aoe?b.aoe*0.6:0)+b.w*0.5+ai.w*0.34; if(Math.abs(ai.x-bx)<rr) danger+=rr-Math.abs(ai.x-bx)+8; }
    if(danger>9 && ai.dashCd<=0){
      ai.x=clamp(bestX,ai.w/2,W-ai.w/2); ai.y=clamp(bestY,84,340);
      ai.dashCd=lv.dashCd; ai.invuln=24; ai.dashFx=18;
      emitExplosion(ai.x,ai.y,'#74b9ff',10,3);
      if(!ai.lastDashT||ai.t-ai.lastDashT>180){ ai.lastDashT=ai.t; emitFloatingText(ai.x,ai.y-50,'🤖 AI 闪现!','#74b9ff',20); }
      showTaunt('🤖 AI 对手','duelDodge');
      playExplode(0.6);
    } else {
      const sp=lv.speed;
      ai.x+=clamp(bestX-ai.x,-sp,sp); ai.y+=clamp(bestY-ai.y,-sp*0.8,sp*0.8);
    }
    if(ai.dashCd>0) ai.dashCd--;
    ai.x=clamp(ai.x,ai.w/2,W-ai.w/2); ai.y=clamp(ai.y,84,Math.max(100,player.y-160));
  }
  // —— AI 开火：预判玩家走位；每 4 发一次三连；周期性环形弹雨 ——
  if(ai.stun<=0){
    ai.fireCd--;
    if(ai.fireCd<=0){
      ai.fireCd=Math.max(6,lv.fireCd);
      const lead=lv.lead;
      const tx=player.x+(player.vx||0)*lead, ty=player.y+(player.vy||0)*lead;
      const base=Math.atan2(ty-ai.y, tx-ai.x);
      const spd=lv.bulletSpd+diff*0.15;
      if(ai.t%lv.triple===0){ for(let k=-1;k<=1;k++){ const a=base+k*0.17; enemyBullets.push({x:ai.x,y:ai.y+ai.h*0.3,w:9,h:9,speed:spd,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,duelAI:true}); } }
      else enemyBullets.push({x:ai.x,y:ai.y+ai.h*0.3,w:9,h:9,speed:spd,vx:Math.cos(base)*spd,vy:Math.sin(base)*spd,duelAI:true});
      if(Math.random()<0.35) playShoot();
    }
    ai.ringCd--;
    if(ai.ringCd<=0){
      ai.ringCd=lv.ringCd;
      const n=lv.ringN, spd=2.0+diff*0.25+aiLevelIdx()*0.15;
      for(let k=0;k<n;k++){ const a=(Math.PI*2/n)*k+ai.t*0.05; enemyBullets.push({x:ai.x,y:ai.y,w:8,h:8,speed:spd,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd,duelAI:true}); }
    }
  }
  if(duel.dashCd>0) duel.dashCd--;
}
// ================================================================
//  🌐 联机对战（Supabase Realtime 公共频道广播 · 房主权威模拟）
//  流程：房主「创建房间」→ 4 位房间码 → 好友输入房间码「加入房间」
//        客机发送 join → 房主回 welcome 并开始本地模拟（客机=上方 P2）
//        客机 30Hz 上传输入；房主 20Hz 下发状态快照；客机渲染快照视图
// ================================================================
function onlineSetStatus(txt){ online.status=txt; const el=document.getElementById('onlineStatus'); if(el) el.textContent=txt; }
function onlineGenCode(){ const abc='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c=''; for(let i=0;i<4;i++) c+=abc[Math.floor(Math.random()*abc.length)]; return c; }
function onlineResetMatch(){
  duel={ playerHP:120, playerMaxHP:120, dashCd:0, hits:0, over:false, aiDmgMult:3.5, aiBulletDmg:8 };
  duelAI={ x:W/2, y:140, w:64, h:64, hp:120, maxHp:120, fireCd:0, ringCd:99999, dashCd:0, invuln:0, stun:0, burn:0, burnTick:30, burnDmg:0, dashFx:0, t:0, label:'对手', vi:0, ai:0 };
  online.view=null; online.input={l:false,r:false,u:false,d:false,dash:false,tx:-1}; online.pSlow=0; online.sentEnd=false; online.endHandled=false; online.seq=0; online.lastStateAt=Date.now(); online.lastInputAt=Date.now();
  peerBullets=[];
  _lastPeerSeq=-1;
}
function onlineSend(obj){
  const ws=online.ws; if(!ws||ws.readyState!==1||!online.topic) return false;
  try{ obj.from=online.id; ws.send(JSON.stringify({topic:online.topic, event:'broadcast', payload:{type:'broadcast', event:'msg', payload:obj}, ref:String(++online.ref)})); return true; }catch(e){ return false; }
}
function onlineClose(){ const ws=online.ws; online.ws=null; online.joined=false; try{ if(ws) ws.close(); }catch(e){} }
function onlineConnect(code, role){
  onlineClose();
  online.code=code; online.role=role; online.topic='realtime:survivor-online-'+code; online.ref=0; online.joined=false; online.view=null; online.peer=null; online.hostInfo=null; online.sentEnd=false; online.endHandled=false; online.playing=false; online.started=false;
  peerBullets=[];
  _lastPeerSeq=-1;
  onlineSetStatus(role==='host' ? ('⏳ 正在创建房间 '+code+' …') : ('⏳ 正在连接房间 '+code+' …'));
  try{
    online.server=onlinePickServer()||RT_URL; const ws=new WebSocket(online.server); online.ws=ws;
    ws.onopen=()=>{
      if(online.ws!==ws) return;
      const r=String(++online.ref);
      ws.send(JSON.stringify({topic:online.topic, event:'phx_join', payload:{config:{broadcast:{ack:false,self:false}, presence:{key:''}, private:false}}, ref:r, join_ref:r}));
    };
    ws.onmessage=(ev)=>{
      if(online.ws!==ws) return;
      let m; try{ m=JSON.parse(ev.data); }catch(e){ return; }
      if(m.event==='phx_reply' && m.payload && m.payload.status==='ok'){
        online.joined=true;
        if(role==='host'){ onlineSetStatus('✅ 房间已创建：'+code+' · 等待好友输入房间码加入…'); }
        else { onlineSetStatus('✅ 已连接房间 '+code+' · 等待房主开始…'); onlineSend({t:'join', vi:vehicleIndex, ai:ammoIndex}); }
      } else if(m.event==='broadcast'){
        const p=m.payload&&m.payload.payload; if(p) onlineHandleMessage(p);
      } else if(m.event==='phx_error' || m.event==='phx_close'){
        onlineSetStatus('⚠️ 联机连接中断，请重新创建/加入房间');
      }
    };
    ws.onerror=()=>{ if(online.ws===ws) onlineSetStatus('⚠️ 联机服务器连接失败，请检查网络后重试'); };
    ws.onclose=()=>{ if(online.ws===ws){ online.joined=false; } };
  }catch(e){ onlineSetStatus('⚠️ 当前浏览器不支持联机（WebSocket 不可用）'); }
}
function onlineHandleMessage(p){
  if(!p || p.from===online.id) return;
  if(online.role==='host'){
    if(p.t==='join'){
      if(!isOnlineMode() || online.playing || online.peer){ onlineSend({t:'full'}); return; }
      online.peer={ vi:(p.vi|0), ai:(p.ai|0), id:p.from };
      online.lastInputAt=Date.now();
      onlineSend({t:'welcome', host:{vi:vehicleIndex, ai:ammoIndex, id:online.id, code:online.code}});
      onlineStartHost();
    } else if(p.t==='in'){
      const k=p.k||[];
      if(Array.isArray(p.pb)){ if(p.n!==undefined && p.n!==_lastPeerSeq){ peerBullets=(Array.isArray(p.pb)?p.pb:[]); _lastPeerSeq=(p.n===undefined?_lastPeerSeq:p.n); } }
      if(online.input){ online.input.l=!!k[0]; online.input.r=!!k[1]; online.input.u=!!k[2]; online.input.d=!!k[3]; online.input.tx=(typeof p.tx==='number')?p.tx:-1; if(p.dash) online.input.dash=true; }
      online.lastInputAt=Date.now();
    } else if(p.t==='bye'){
      if(gameState===STATE.PLAYING && duel && !duel.over){ emitFloatingText(W/2,H/2-60,'⚠️ 对手已离开房间，你获胜！','#ffeaa7',28); duelEnd(true); }
      peerBullets=[];
    }
  } else if(online.role==='guest'){
    if(p.t==='full'){ onlineSetStatus('🚫 该房间已满或对局已开始，请换一个房间码或自己创建房间'); onlineClose(); online.role=null; }
    else if(p.t==='welcome'){ online.hostInfo=p.host||{vi:0,ai:0}; if(gameState!==STATE.PLAYING || !online.playing){ onlineStartGuest(); } }
    else if(p.t==='state'){
      online.view=p; online.lastStateAt=Date.now();
      if(duel && p.p1){ duel.dashCd=p.p1.cd||0; duel.playerHP=p.p1.hp; duel.playerMaxHP=p.p1.mhp; }
      online.pSlow=(p.ps)?60:0; // 房主雪球减速状态（房主视角，客机端渲染用）
      if(!online.playing){ online.playing=true; if(gameState!==STATE.PLAYING) gameState=STATE.PLAYING; }
    }
    else if(p.t==='end'){ onlineGuestEnd(!!p.hostWon, p); }
  }
}
function onlinePickServer(){
  if(onlineLine && onlineLine.value==='lan'){
    let u=((relayUrl&&relayUrl.value)||'').trim();
    if(!u && typeof location!=='undefined' && location.protocol==='http:' && location.host) u='ws://'+location.host;
    if(!u) return '';
    if(!/^wss?:\/\//i.test(u)) u='ws://'+u;
    return u;
  }
  return RT_URL;
}
function onlineRelayReady(){
  if(onlineLine && onlineLine.value==='lan' && !onlinePickServer()){
    onlineSetStatus('⚠️ 机房局域网模式：请填写中继地址 ws://房主IP:8765（房主运行 lan_relay.py 后会显示），或直接打开 http://房主IP:8765/ 页面（会自动填）');
    return false;
  }
  return true;
}
function syncOnlineLine(){
  const lan=!!(onlineLine && onlineLine.value==='lan');
  if(relayUrl) relayUrl.style.display=lan?'':'none';
  if(lan && online.role===null) onlineSetStatus('🏠 机房局域网：房主电脑运行 lan_relay.py；所有同学用脚本打印的 http://房主IP:端口/ 打开游戏（不要用 https）；中继地址留空会自动填 ws://当前地址');
  if(!lan && online.role===null) onlineSetStatus('创建房间获得 4 位房间码，好友输入同一房间码即可加入（房主在下方、客机在上方）');
}
function onlineCreate(){
  initAudio();
  if(!onlineRelayReady()) return;
  if(online.ws) onlineLeaveToMenu();
  const code=onlineGenCode();
  if(roomCode) roomCode.value=code;
  gameState=STATE.MENU; upgradePanel.style.display='none'; gameoverPanel.classList.remove('show');
  onlineConnect(code,'host');
}
function onlineJoin(){
  initAudio();
  if(!onlineRelayReady()) return;
  const code=((roomCode&&roomCode.value)||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);
  if(code.length<4){ onlineSetStatus('⚠️ 请输入 4 位房间码（由房主创建后告诉你）'); return; }
  if(online.ws) onlineLeaveToMenu();
  gameState=STATE.MENU; upgradePanel.style.display='none'; gameoverPanel.classList.remove('show');
  onlineConnect(code,'guest');
}
function onlineStartHost(){
  if(gameState===STATE.PLAYING) return;
  const cfg=getModeConfig(modeIndex,diffIndex);
  resetGame(cfg);
  modePanel.classList.add('hidden'); upgradePanel.style.display='none'; gameoverPanel.classList.remove('show');
  if(online.peer){ duelAI.vi=online.peer.vi; duelAI.ai=online.peer.ai; }
  online.playing=true; online.started=true; online.lastInputAt=Date.now(); online.lastStateAt=Date.now();
  onlineGuestResetBulletState();
  gameState=STATE.PLAYING;
  emitFloatingText(W/2,H/2-90,'🌐 联机对战开始！对手已加入房间 '+online.code,'#74b9ff',30);
  onlineSetStatus('🎮 对战中：房间 '+online.code+' · 对手已连接（你在下方）');
  onlineSendState();
}
function onlineStartGuest(){
  resetGame(getModeConfig(modeIndex,diffIndex));
  modePanel.classList.add('hidden'); upgradePanel.style.display='none'; gameoverPanel.classList.remove('show');
  online.playing=true; online.started=true; online.view=null; online.lastStateAt=Date.now(); online.guestDash=false; online.endHandled=false;
  onlineGuestResetBulletState();
  gameState=STATE.PLAYING;
  onlineSetStatus('🎮 对战中：房间 '+online.code+' · 你是客机（上方）· 方向键/WASD 移动，空格冲刺');
}
function updateOnlineGuest(){
  if(!online.playing) return;
  if(frame%2===0){
    const _pb=bullets.slice(-48).map(b=>[Math.round(b.x),Math.round(b.y),Math.round(b.w),Math.round(b.h),b.ammo||b.kind||'tnt']);
    onlineSend({t:'in', n:frame, k:[!!(keys['ArrowLeft']||keys['a']||keys['A']), !!(keys['ArrowRight']||keys['d']||keys['D']), !!(keys['ArrowUp']||keys['w']||keys['W']), !!(keys['ArrowDown']||keys['s']||keys['S'])], dash:!!online.guestDash, tx:(mouseActive?Math.round(targetX):-1), pb:_pb});
    online.guestDash=false;
  }
  // —— 客机端本地推进子弹渲染镜像（快照 20Hz → 渲染 60fps 平滑插值）——
  const _g=online.view;
  if(_g && _g.n!==undefined && _g.n!==onlineRenderBullets.seq){
    onlineRenderBullets.pb=(Array.isArray(_g.pb)?_g.pb:[]).map(c=>({x:c[0],y:c[1],w:c[2]||20,h:c[3]||20,ammo:c[4]||'tnt',vx:0,vy:0}));
    onlineRenderBullets.eb=(Array.isArray(_g.eb)?_g.eb:[]).map(c=>({x:c[0],y:c[1],w:c[2]||20,h:c[3]||20,ammo:c[4]||'tnt',vx:0,vy:0}));
    onlineRenderBullets.seq=_g.n;
    // 按 ammo 类型回填推进速度（快照只带坐标/尺寸/弹种）
    for(const b of onlineRenderBullets.pb){ b.vy=-(b.ammo==='snow'?4.4:(b.ammo==='flame'?5.4:5.2)); }
    for(const b of onlineRenderBullets.eb){ b.vy=(b.ammo==='snow'?4.4:(b.ammo==='flame'?5.4:5.2)); }
  }
  for(let i=onlineRenderBullets.pb.length-1;i>=0;i--){ const b=onlineRenderBullets.pb[i]; b.x+=b.vx; b.y+=b.vy; if(b.y<-30||b.x<-40||b.x>W+40) onlineRenderBullets.pb.splice(i,1); }
  for(let i=onlineRenderBullets.eb.length-1;i>=0;i--){ const b=onlineRenderBullets.eb[i]; b.x+=b.vx; b.y+=b.vy; if(b.y>H+30||b.x<-40||b.x>W+40) onlineRenderBullets.eb.splice(i,1); }
  // —— 客机端本地视觉反馈：房主子弹（g.pb）命中客机玩家（自己，上方）——
  // 仅本地特效/音效，不扣血、不判负；权威血量与胜负由房主快照 p2.hp 和 end 消息驱动
  if(duelAI && duel && !duel.over){
    if(_g && _g.pb){
      for(const c of _g.pb){
        if(!Array.isArray(c)||c.length<4) continue;
        const bb={x:c[0],y:c[1],w:c[2]||20,h:c[3]||20};
        if(!rectCollide(bb,{x:duelAI.x,y:duelAI.y,w:duelAI.w,h:duelAI.h})) continue;
        const am=c[4]||'tnt';
        if(am==='snow'){ if(online.pSlow<=0) playHit(); }
        else if(am==='tnt'){ aoeBlast(c[0],c[1],26,5); }
        else if(am==='flame'){ igniteTarget(duelAI,{x:c[0],y:c[1],burnTime:60,burnDmg:0}); }
        else { playHit(); emitExplosion(c[0],c[1],'#4dd0ff',6,2.4); }
        break;
      }
    }
  }
  if(online.playing && online.lastStateAt && Date.now()-online.lastStateAt>8000 && !online.endHandled){
    onlineGuestEnd(false,{hostWon:false, reason:'timeout', score:score, hits:0});
    return;
  }
  if(frame%6===0) updateUI();
}
 function onlineGuestResetBulletState(){
   if(onlineRenderBullets.seq!==-1){ onlineRenderBullets.pb=[]; onlineRenderBullets.eb=[]; onlineRenderBullets.seq=-1; }
 }
function onlineSendState(){
  const ws=online.ws; if(!ws||ws.readyState!==1||online.role!=='host') return;
  const ai=duelAI; if(!ai||!duel) return;
  const pb=bullets.slice(-36).map(b=>[Math.round(b.x),Math.round(b.y),Math.round(b.w),Math.round(b.h),b.ammo||b.kind||'tnt']);
  const eb=enemyBullets.slice(-90).map(b=>[Math.round(b.x),Math.round(b.y),Math.round(b.w),Math.round(b.h),b.ammo||'tnt']);
  onlineSend({t:'state', n:online.seq++, f:frame,
    p1:{x:Math.round(player.x),y:Math.round(player.y),hp:Math.round(duel.playerHP),mhp:duel.playerMaxHP,inv:player.invincible>0?1:0,cd:duel.dashCd},
    p2:{x:Math.round(ai.x),y:Math.round(ai.y),hp:Math.round(ai.hp*10)/10,mhp:ai.maxHp,inv:ai.invuln>0?1:0,stun:ai.stun>0?1:0,df:ai.dashFx||0,cd:ai.dashCd||0},
    pb, eb, ps:online.pSlow>0?1:0});
}
function onlineGuestEnd(hostWon, info){
  if(online.endHandled) return; online.endHandled=true; online.playing=false;
  score=(info&&typeof info.score==='number')?info.score:0;
  kills=(info&&info.hits)||0; wave=1; maxCombo=kills;
  gameOver();
  try{
    const h=document.querySelector?document.querySelector('#gameoverPanel h1'):null; if(h) h.textContent=hostWon?'✦ 被击败':'🏆 胜利！';
    finalScore.textContent=score; finalWave.textContent=1; finalStage.textContent='0'; finalKills.textContent=kills; finalCombo.textContent='—';
    finalMode.textContent='联机对战 · '+currentVehicle().name+' · '+(hostWon?'失败':'胜利')+((info&&info.reason==='timeout')?'（房主掉线）':'');
  }catch(e){}
}
function onlineLeaveToMenu(){
  if(online.ws){ try{ onlineSend({t:'bye'}); }catch(e){} try{ const w=online.ws; setTimeout(()=>{ try{ if(w) w.close(); }catch(e){} },80); }catch(e){} }
  online.ws=null; online.joined=false;
  online.role=null; online.code=''; online.playing=false; online.started=false; online.peer=null; online.hostInfo=null; online.view=null; online.input=null; online.sentEnd=false; online.endHandled=false; online.pSlow=0;
  peerBullets=[];
  _lastPeerSeq=-1;
  duel=null; duelAI=null;
  onlineGuestResetBulletState();
  if(roomCode) roomCode.value='';
  gameoverPanel.classList.remove('show'); modePanel.classList.remove('hidden'); gameState=STATE.MENU;
  onlineSetStatus('创建房间获得 4 位房间码，好友输入同一房间码即可加入（房主在下方、客机在上方）');
  renderModes();
}
function restartCurrent(){
  if(isOnlineMode() && (online.role==='host' || online.role==='guest' || online.ws || gameState===STATE.GAMEOVER)){ onlineLeaveToMenu(); }
  else resetGame(currentCfg);
}
function updateOnlineHost(diff){
  const ai=duelAI; if(!ai||!duel) return;
  if(duel.over) return;
  if(online.pSlow>0) online.pSlow--;
  ai.t++;
  // —— 客机子弹镜像：推进 + 命中房主 ——
  for(let i=peerBullets.length-1;i>=0;i--){
    const c=peerBullets[i]; if(!Array.isArray(c)) continue;
    c[1]+=2.8; // 客机在上方，子弹向下飞
    if(c[1]>H+40||c[0]<-40||c[0]>W+40){ peerBullets.splice(i,1); continue; }
    const bb={x:c[0],y:c[1],w:c[2]||20,h:c[3]||20};
    if(c[4]==='snow'){
      if(rectCollide(bb,player)){ peerBullets.splice(i,1); online.pSlow=60; playHit(); continue; }
    } else {
      const dmg=(c[4]==='flame')?4:(c[4]==='tnt'?5:3.5);
      if(rectCollide(bb,player)){
        peerBullets.splice(i,1);
        if(c[4]==='tnt') aoeBlast(c[0],c[1],26,dmg);
        else if(c[4]==='flame') igniteTarget(player,{x:c[0],y:c[1],burnTime:180,burnDmg:2.5});
        duelPlayerHit(dmg);
        continue;
      }
    }
  }
  // —— 玩家子弹命中客机（复用对决武器规则：TNT 爆炸 / 火焰灼烧 / 雪球冻结）——
  const mult=duel.aiDmgMult;
  for(let i=bullets.length-1;i>=0;i--){
    const b=bullets[i]; let used=false;
    if(b.ammo==='snow'){
      if(rectCollide(b,ai)){ if(ai.invuln<=0){ ai.stun=Math.max(ai.stun,30); emitExplosion(b.x,b.y,'#cfefff',8,2.4); playHit(); } used=true; }
      if(used) bullets.splice(i,1);
      continue;
    }
    if(rectCollide(b,ai)){
      if(ai.invuln>0){ used=true; }
      else {
        const dmg=b.damage*mult;
        ai.hp-=dmg; duel.hits++; score+=Math.round(dmg*2); playHit(); emitExplosion(b.x,b.y,'#4dd0ff',6,2.4);
        if(b.ammo==='flame'){ ai.burn=180; ai.burnDmg=Math.max(ai.burnDmg||0,b.burnDmg*mult); if(!ai.burnTick||ai.burnTick<=0) ai.burnTick=30; }
        const aoeDmg=b.aoeDmg!==undefined?b.aoeDmg:b.damage*0.6;
        if(b.aoe) aoeBlast(b.x,b.y,b.aoe,aoeDmg);
        used=true;
      }
      if(used) bullets.splice(i,1);
      if(ai.hp<=0){ duelEnd(true); return; }
    }
  }
  // 客机灼烧
  if(ai.burn>0){
    ai.burn--;
    if(frame%4===0) emitBurnParticle(ai.x+rand(-22,22), ai.y+rand(-24,20));
    ai.burnTick=(ai.burnTick===undefined?30:ai.burnTick)-1;
    if(ai.burnTick<=0){ ai.burnTick=30; const bd=ai.burnDmg||4; ai.hp-=bd; score+=Math.round(bd*2); emitExplosion(ai.x+rand(-16,16),ai.y+rand(-16,16),'#ff9f1a',4,2); if(ai.hp<=0){ duelEnd(true); return; } }
  }
  if(ai.invuln>0) ai.invuln--;
  if(ai.dashFx>0) ai.dashFx--;
  // —— 客机移动（来自联机输入，房主权威模拟） ——
  const inp=online.input||{};
  if(ai.stun>0){ ai.stun--; inp.dash=false; }
  else {
    const sp=4.2;
    let mx=(inp.r?1:0)-(inp.l?1:0), my=(inp.d?1:0)-(inp.u?1:0);
    if(typeof inp.tx==='number' && inp.tx>=0){ const dxp=inp.tx-ai.x; mx = dxp>6?1:(dxp<-6?-1:0); }
    if(mx&&my){ const l=Math.hypot(mx,my); ai.x+=mx/l*sp; ai.y+=my/l*sp*0.8; } else { ai.x+=mx*sp; ai.y+=my*sp*0.8; }
    if(inp.dash && ai.dashCd<=0){ ai.dashCd=150; ai.invuln=24; ai.dashFx=18; emitExplosion(ai.x,ai.y,'#74b9ff',10,3); playExplode(0.6); }
    inp.dash=false;
  }
  ai.x=clamp(ai.x,ai.w/2,W-ai.w/2); ai.y=clamp(ai.y,84,Math.max(100,player.y-160));
  if(ai.dashCd>0) ai.dashCd--;
  // —— 客机开火（使用客机自选座驾/弹种，向下发射）——
  if(ai.stun<=0){
    ai.fireCd--;
    if(ai.fireCd<=0){
      const pv=VEHICLES[ai.vi]||VEHICLES[0]; const pa=AMMOS[ai.ai]||AMMOS[0];
      const pro=pv.id==='pro', nine=pv.id==='nine';
      ai.fireCd=Math.max(4, (pro?15:(nine?6:8)) - Math.floor(diff*0.5));
      const speedBase=pa.id==='snow'?4.2:(pa.id==='flame'?5.2:5.0);
      const count=(pro||nine)?2:1;
      for(let k=0;k<count;k++){
        const ox=count===1?0:(k===0?-13:13);
        let dmg=0;
        if(pa.id==='tnt') dmg=(pro?11:(nine?8:7));
        else if(pa.id==='flame') dmg=(pro?8:(nine?6:5));
        enemyBullets.push({x:ai.x+ox, y:ai.y+ai.h*0.32, w:pa.id==='snow'?20:(pa.id==='flame'?16:22), h:pa.id==='snow'?20:(pa.id==='flame'?24:22), speed:speedBase, vx:0, vy:speedBase, dmg:dmg, ammo:pa.id, duelAI:true});
      }
      if(Math.random()<0.3) playShoot();
    }
  }
  // —— 下发快照（20Hz）——
  if(frame%3===0) onlineSendState();
  // —— 对手掉线检测（8 秒无输入/心跳）——
  if(online.lastInputAt && Date.now()-online.lastInputAt>8000){
    emitFloatingText(W/2,H/2-60,'⚠️ 对手掉线，你获胜！','#ffeaa7',28);
    duelEnd(true);
    return;
  }
}
function drawOnlineGuest(){
  const g=online.view;
  ctx.save();
  const grad0=ctx.createLinearGradient(0,0,0,H); grad0.addColorStop(0,'#0e0b1a'); grad0.addColorStop(0.5,'#130f22'); grad0.addColorStop(1,'#0b0815'); ctx.fillStyle=grad0; ctx.fillRect(0,0,W,H);
  for(const star of stars){ ctx.globalAlpha=star.brightness*(0.7+0.3*Math.sin(star.twinkle)); ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(star.x,(star.y+frame*0.6)%H,star.size,0,Math.PI*2); ctx.fill(); } ctx.globalAlpha=1;
  if(!g){
    ctx.fillStyle='rgba(255,255,255,0.75)'; ctx.font='20px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(online.playing?'等待房主状态…':('等待房主欢迎…'),W/2,H/2);
    if(online.code){ ctx.fillStyle='rgba(180,220,255,0.55)'; ctx.font='14px Arial'; ctx.fillText('房间 '+online.code,W/2,H/2+36); }
    ctx.restore(); return;
  }
  // 房主子弹（向上）
  for(const b of onlineRenderBullets.pb){
    const x=b.x,y=b.y,w=b.w||20,h=b.h||20,k=b.ammo||'tnt';
    if(k==='tnt'){ const im=SPRITES.tnt; if(im&&im.complete&&im.naturalWidth) ctx.drawImage(im,x-w/2,y-h/2,w,h); else { ctx.fillStyle='#ff7b4a'; ctx.fillRect(x-w/2,y-h/2,w,h); } }
    else if(k==='flame'){ const gg=ctx.createRadialGradient(x,y,1,x,y,Math.max(w,h)*0.75); gg.addColorStop(0,'rgba(255,255,220,1)'); gg.addColorStop(0.45,'rgba(255,160,50,0.92)'); gg.addColorStop(1,'rgba(255,60,0,0)'); ctx.fillStyle=gg; ctx.beginPath(); ctx.arc(x,y,Math.max(w,h)*0.62,0,Math.PI*2); ctx.fill(); }
    else { ctx.fillStyle='#dff2ff'; ctx.beginPath(); ctx.arc(x,y,w/2,0,Math.PI*2); ctx.fill(); }
  }
  // 客机子弹（向下）
  for(const b of onlineRenderBullets.eb){
    const x=b.x,y=b.y,w=b.w||20,am=b.ammo||'tnt';
    ctx.fillStyle = am==='flame' ? '#ff9f43' : (am==='snow' ? '#cfefff' : '#ff6b6b');
    ctx.beginPath(); ctx.arc(x,y,Math.max(4,w/2),0,Math.PI*2); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(x-1,y-1,Math.max(1.5,w/6),0,Math.PI*2); ctx.fill();
  }
  const h1=g.p1, p2=g.p2;
  // 房主（下方，红圈，正常朝向朝上）
  const hv=VEHICLES[online.hostInfo?online.hostInfo.vi:0]||VEHICLES[0];
  const him=SPRITES[hv.id]||SPRITES.zero; const hth=hv.id==='pro'?88:(hv.id==='zero'?86:82);
  ctx.save(); ctx.translate(h1.x,h1.y); ctx.strokeStyle='rgba(255,90,80,0.8)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,0,46,0,Math.PI*2); ctx.stroke();
  if(him&&him.complete&&him.naturalWidth){ const tw=hth*him.naturalWidth/him.naturalHeight; ctx.drawImage(him,-tw/2,-hth/2,tw,hth); } else { ctx.fillStyle='#ff7675'; ctx.beginPath(); ctx.moveTo(0,-28); ctx.lineTo(-20,20); ctx.lineTo(20,20); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle='rgba(255,200,190,0.9)'; ctx.font='12px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('🌐 房主对手',h1.x,h1.y+60);
  // 自己（客机，上方，青圈，旋转180°朝下）
  const mv=VEHICLES[vehicleIndex]||VEHICLES[0]; const mim=SPRITES[mv.id]||SPRITES.zero; const mth=mv.id==='pro'?84:(mv.id==='zero'?82:(mv.id==='nine'?80:74));
  ctx.save(); ctx.translate(p2.x,p2.y);
  if(p2.inv>0 && Math.floor(frame/3)%2===0) ctx.globalAlpha=0.45; else if(p2.stun>0) ctx.globalAlpha=0.8;
  if(p2.df>0){ ctx.strokeStyle='rgba(116,185,255,0.7)'; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(0,0,48+p2.df,0,Math.PI*2); ctx.stroke(); }
  ctx.strokeStyle='rgba(77,208,255,0.9)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,0,42,0,Math.PI*2); ctx.stroke();
  if(mim&&mim.complete&&mim.naturalWidth){ const tw=mth*mim.naturalWidth/mim.naturalHeight; ctx.save(); ctx.rotate(Math.PI); ctx.drawImage(mim,-tw/2,-mth/2,tw,mth); ctx.restore(); } else { ctx.fillStyle='#4dd0ff'; ctx.beginPath(); ctx.moveTo(0,26); ctx.lineTo(-20,-18); ctx.lineTo(20,-18); ctx.closePath(); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha=1;
  ctx.fillStyle='rgba(180,235,255,0.9)'; ctx.font='12px Arial'; ctx.fillText('🌐 你（客机）',p2.x,p2.y+60);
  // 顶部：自己（客机）血条；底部：房主血条
  const bw=280,hb=12,bx=W/2-bw/2,by=24;
  ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.fillRect(bx,by,bw,hb); ctx.fillStyle='#4dd0ff'; ctx.fillRect(bx,by,bw*Math.max(0,Math.min(1,p2.hp/p2.mhp)),hb);
  ctx.fillStyle='#d6f6ff'; ctx.font='bold 13px Arial'; ctx.fillText('🌐 你（客机）  '+Math.round(p2.hp)+' / '+p2.mhp, W/2, by-8);
  const py2=H-30;
  ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.fillRect(bx,py2,bw,hb); ctx.fillStyle='#ff6b6b'; ctx.fillRect(bx,py2,bw*Math.max(0,Math.min(1,h1.hp/h1.mhp)),hb);
  ctx.fillStyle='#ffd9d0'; ctx.font='bold 13px Arial'; ctx.fillText('🌐 房主对手  '+Math.round(h1.hp)+' / '+h1.mhp, W/2, py2-9);
  ctx.fillStyle='rgba(255,255,255,0.55)'; ctx.font='12px Arial'; ctx.fillText('⚡冲刺 '+(h1.cd>0?Math.ceil(h1.cd/60)+'s':'就绪（空格）')+'   ·   房间 '+online.code, W/2, H-52);
  ctx.restore();
}
// —— 联机按钮绑定 ——
try{
  if(createRoomBtn) createRoomBtn.addEventListener('click',()=>onlineCreate());
  if(joinRoomBtn) joinRoomBtn.addEventListener('click',()=>onlineJoin());
  if(leaveRoomBtn) leaveRoomBtn.addEventListener('click',()=>onlineLeaveToMenu());
  if(roomCode) roomCode.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); onlineJoin(); } });
  if(onlineLine) onlineLine.addEventListener('change', syncOnlineLine);
  window.addEventListener('beforeunload',()=>{ try{ if(online.ws){ onlineSend({t:'bye'}); online.ws.close(); } }catch(e){} });
}catch(e){}
try{ syncOnlineLine(); }catch(e){}
// ---------- 飞机模式扩展逻辑：爆炸特效 / 特朗普召唤机 / 空地炸弹 / 红军援军 / 天皇辅助 ----------
function updatePlaneExtras(){
  const diff=DIFFICULTIES[diffIndex].multiplier;
  const mode=MODES[modeIndex].id;
  if(flashAlpha>0){ flashAlpha*=0.86; if(flashAlpha<0.02) flashAlpha=0; }
  for(let i=fx.length-1;i>=0;i--){ const f=fx[i]; f.t++; if(f.t>=f.life) fx.splice(i,1); }
  for(let i=nukeFx.length-1;i>=0;i--){ const n=nukeFx[i]; n.t++; if(n.t>=n.life) nukeFx.splice(i,1); }
  // —— 特朗普召唤的飞机 ——
  for(let i=strikePlanes.length-1;i>=0;i--){
    const p=strikePlanes[i]; p.t++;
    if(p.phase==='enter'){
      p.y-=p.speed; p.x+=Math.sin(p.t*0.08+p.wiggle)*0.8;
      if(p.y<=p.targetY) p.phase='attack';
    } else if(p.phase==='attack'){
      let tgt=null, bd=1e9;
      if(bossActive&&boss){ tgt=boss; bd=0; }
      if(!tgt && (isDuelMode()||isOnlineMode()) && duelAI){ tgt=duelAI; bd=0; }
      if(!tgt){ for(const e of enemies){ const d=Math.hypot(e.x-p.x,e.y-(p.y+40)); if(d<bd){bd=d; tgt=e;} } }
      let tx=p.x, ty=p.targetY;
      if(tgt){ tx=clamp(tgt.x,36,W-36); ty=clamp(tgt.y-110,110,p.targetY+50); }
      p.x+=clamp(tx-p.x,-2.6,2.6); p.y+=clamp(ty-p.y,-2.2,2.2);
      p.dropTimer--;
      if(p.dropTimer<=0 && p.bombs>0){
        p.bombs--; p.dropTimer=p.dropInterval;
        const tg=tgt||null;
        strikeBombs.push({ x:p.x, y:p.y+18, w:20, h:32, speed:5.6, tx:tx, ty: tg?tg.y:Math.min(H-20,p.y+180), target:tg, damage:(1.9+player.weaponTier*0.5)*player.damage, radius:70+player.weaponTier*12, t:0 });
      }
      if(p.bombs<=0 && p.dropTimer<=0) p.phase='leave';
      if(p.t>620) p.phase='leave';
    } else { p.y-=p.speed*1.3; }
    if(p.y<-100 || p.y>H+200) strikePlanes.splice(i,1);
  }
  // —— 飞机投下的炸弹 ——
  for(let i=strikeBombs.length-1;i>=0;i--){
    const b=strikeBombs[i]; b.t++;
    if(b.target){
      const t=b.target;
      const alive = (t===boss&&bossActive) || (t===bossHelper&&bossHelper) || enemies.includes(t) || (t===duelAI && (isDuelMode()||isOnlineMode()) && !!duelAI);
      if(alive){ b.tx=t.x; b.ty=t.y; } else b.target=null;
    }
    const dx=b.tx-b.x, dy=b.ty-b.y, d=Math.hypot(dx,dy);
    if(d<8 || b.y>H+30 || b.t>260){ aoeBlast(b.x,b.y,b.radius,b.damage); strikeBombs.splice(i,1); continue; }
    b.x+=dx/d*b.speed; b.y+=dy/d*b.speed;
    if(Math.random()<0.5) particles.push({x:b.x+rand(-3,3),y:b.y-10,vx:rand(-0.3,0.3),vy:rand(-0.8,-0.2),life:1,decay:0.08,size:rand(1.5,3),r:255,g:180,b:80,gravity:0});
  }
  // —— 天皇辅助 ——
  if(bossHelper){
    const h=bossHelper; const slowB=(player.skillActive&&player.skillType==='slow')?0.4:1;
    h.t++;
    if(h.y<118) h.y+=1.7; else h.y=118+Math.sin(h.t*0.03)*18;
    h.x+=Math.sin(h.t*0.02)*1.1;
    h.x=clamp(h.x,h.w/2,W-h.w/2);
    if(h.y>=100){
      h.shootTimer-=slowB;
      if(h.shootTimer<=0){
        h.shootTimer=Math.max(48,85-diff*8);
        for(let k=-1;k<=1;k++){ const angle=Math.atan2(player.y-h.y,player.x-h.x)+k*0.3; const spd=1.9+diff*0.3; enemyBullets.push({x:h.x,y:h.y+h.h*0.3,w:8,h:8,speed:spd,vx:Math.cos(angle)*spd,vy:Math.sin(angle)*spd}); }
      }
    }
    if(h.burn>0){ h.burn--; if(frame%5===0) emitBurnParticle(h.x+rand(-22,22),h.y+rand(-30,20)); h.burnTick=(h.burnTick===undefined?30:h.burnTick)-1; if(h.burnTick<=0){ h.burnTick=30; h.hp-=h.burnDmg||0.5; emitExplosion(h.x+rand(-15,15),h.y+rand(-15,15),'#ff9f1a',4,2); } }
    if(h.hp<=0){
      emitExplosion(h.x,h.y,'#ffd166',24,7); addFx(h.x,h.y,1.8);
      score+=h.score; kills++; comboCount++; if(comboCount>maxCombo) maxCombo=comboCount;
      emitFloatingText(h.x,h.y-20,`💥 天皇 被击退! +${h.score}`,'#ffd166',26);
      playExplode(0.5); spawnPowerup(h.x,h.y,currentCfg); updateUI(); updateExpBar();
      bossHelper=null;
    }
  }
  // —— 红军援军 ——
  redArmyTimer--;
  if(mode==='planeBoss' && bossActive && boss && boss.entered && redArmyTimer<=0 && allies.length<2){
    redArmyTimer=Math.max(380,620-Math.floor(diff*60));
    spawnRedArmy();
  }
  for(let i=allies.length-1;i>=0;i--){
    const a=allies[i]; a.t++;
    if(a.phase==='enter'){
      a.y-=4.6; a.x+=Math.sin(a.t*0.04)*0.7;
      if(a.y<=a.targetY) a.phase='fight';
    } else if(a.phase==='fight'){
      a.life--;
      const tgt=(bossActive&&boss)?boss:(bossHelper||enemies.find(e=>e.kind==='tank')||enemies.find(e=>e.kind==='jap')||enemies[0]||null);
      if(tgt){ a.x+=clamp(tgt.x-a.x,-1.3,1.3); }
      a.y=a.targetY+Math.sin(a.t*0.06+a.wobble)*4;
      a.fireTimer--;
      if(a.fireTimer<=0){
        a.fireTimer=a.fireInterval;
        let target=null;
        if(bossActive&&boss) target=boss; else if(bossHelper) target=bossHelper; else if(enemies.length) target=enemies[randInt(0,enemies.length-1)];
        if(target){
          const ang=Math.atan2(target.y-a.y,target.x-a.x); const spd=7.6+diff;
          friendlyShots.push({x:a.x+12,y:a.y-8,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,damage:1.7+diff*0.5+wave*0.2,life:140});
          playShoot();
        }
      }
      if(a.life<=0) a.phase='leave';
    } else { a.y-=4.8; }
    if(a.y<-100) allies.splice(i,1);
  }
  // —— 红军子弹 ——
  for(let i=friendlyShots.length-1;i>=0;i--){
    const s=friendlyShots[i]; s.x+=s.vx; s.y+=s.vy; s.life--;
    if(s.life<=0||s.x<-20||s.x>W+20||s.y<-20||s.y>H+20){ friendlyShots.splice(i,1); continue; }
    const box={x:s.x,y:s.y,w:8,h:8}; let hit=false; const col=s.color||'#ff6b6b';
    for(let j=enemies.length-1;j>=0;j--){ const e=enemies[j]; if(rectCollide(box,e)){ e.hp-=s.damage; emitExplosion(s.x,s.y,col,5,2); if(e.hp<=0) killEnemy(e); if(s.aoe) aoeBlast(s.x,s.y,s.aoe,s.aoeDmg||s.damage*0.5); hit=true; break; } }
    if(!hit && bossActive && boss && rectCollide(box,boss)){ bossTakeDamage(s.damage); emitExplosion(s.x,s.y,col,6,2.4); playHit(); if(s.aoe) aoeBlast(s.x,s.y,s.aoe,s.aoeDmg||s.damage*0.5); hit=true; }
    if(!hit && bossHelper && rectCollide(box,bossHelper)){ bossHelper.hp-=s.damage; emitExplosion(s.x,s.y,col,6,2.4); if(s.aoe) aoeBlast(s.x,s.y,s.aoe,s.aoeDmg||s.damage*0.5); hit=true; }
    if(hit) friendlyShots.splice(i,1);
  }
}

function rectCollide(a,b){ const ax=a.x-a.w/2, ay=a.y-a.h/2; const bx=b.x-b.w/2, by=b.y-b.h/2; return ax<bx+b.w && ax+a.w>bx && ay<by+b.h && ay+a.h>by; }
function playerHit(){
if(player.invincible>0)return;
if(player.shieldHP>0){ player.shieldHP--; emitExplosion(player.x,player.y,'#00d2d3',20,3); playHit(); return; }
lives--; screenShake=10; player.invincible=80; comboCount=0; updateUI(); playExplode(0.7); emitExplosion(player.x,player.y,'#ff6b6b',25,4);
if(lives<=0){ gameOver(); }
}
function gameOver(){
gameState=STATE.GAMEOVER;
finalScore.textContent=score;
finalWave.textContent=wave;
finalStage.textContent=stage;
finalKills.textContent=kills;
finalCombo.textContent=maxCombo;
finalMode.textContent=MODES[modeIndex].name+(minModeIsPlane()?' · '+currentVehicle().name:'')+' ('+DIFFICULTIES[diffIndex].name+')';
gameoverPanel.classList.add('show');
// 云端成绩上报（仅在登录且优于历史成绩时写入；失败不影响游戏）
try{
 if(window.Auth && Auth.isReady()){
  Auth.saveRecord('survivor', MODES[modeIndex].id, ['easy','normal','hard','insane'][diffIndex] || 'normal', {score:score, wave:wave, kills:kills, survived_seconds:Math.floor(gameTime/60)}).catch(()=>{});
 }
}catch(e){}
}

let targetX=W/2, mouseActive=false;
let touchId=null;
function handleMove(cx){ const rect=canvas.getBoundingClientRect(); const scaleX=canvas.width/rect.width; const canvasX=(cx-rect.left)*scaleX; targetX=clamp(canvasX,0,W); mouseActive=true; }
canvas.addEventListener('mousemove',e=>{ e.preventDefault(); initAudio(); handleMove(e.clientX); });
canvas.addEventListener('mouseenter',()=>{ mouseActive=true; });
canvas.addEventListener('mouseleave',()=>{});
canvas.addEventListener('touchstart',e=>{ e.preventDefault(); initAudio(); const t=e.touches[0]; if(t){ touchId=t.identifier; handleMove(t.clientX); } if(gameState===STATE.GAMEOVER){ restartCurrent(); } }, {passive:false});
canvas.addEventListener('touchmove',e=>{ e.preventDefault(); const t=Array.from(e.touches).find(t=>t.identifier===touchId)||e.touches[0]; if(t) handleMove(t.clientX); }, {passive:false});
canvas.addEventListener('touchend',e=>{ e.preventDefault(); touchId=null; }, {passive:false});
canvas.addEventListener('touchcancel',e=>{ e.preventDefault(); touchId=null; }, {passive:false});
canvas.addEventListener('click',e=>{ initAudio(); if(gameState===STATE.GAMEOVER){ restartCurrent(); } });
let keys={};
document.addEventListener('keydown',e=>{
keys[e.key]=true;
if(e.key===' '||e.key==='Space'){ e.preventDefault(); if(e.repeat) return; if(gameState===STATE.PLAYING){ if(isOnlineMode()){ if(online.role==='guest'){ online.guestDash=true; } else if(online.role==='host'){ duelPlayerDash(); } } else if(minModeIsPlane()){ if(isDuelMode()) duelPlayerDash(); else fireNuke(); } else activateSkill(); } else if(gameState===STATE.GAMEOVER){ restartCurrent(); } }
if(keys['ArrowLeft']||keys['ArrowRight']||keys['a']||keys['A']||keys['d']||keys['D']){ mouseActive=false; }
initAudio();
});
document.addEventListener('keyup',e=>{ keys[e.key]=false; });
restartBtn.addEventListener('click',()=>{ restartCurrent(); });
backMenuBtn.addEventListener('click',()=>{ onlineLeaveToMenu(); });
exitBtn.addEventListener('click',()=>{
if(gameState===STATE.PLAYING||gameState===STATE.UPGRADING){
if(confirm('确定退出？进度会丢失。')){
gameState=STATE.MENU;
modePanel.classList.remove('hidden');
upgradePanel.style.display='none';
}
}
});

function renderModes(){
modeGrid.innerHTML='';
MODES.forEach((m,idx)=>{
const card=document.createElement('div');
card.className='mode-card'+(idx===modeIndex?' active':'');
card.innerHTML=`<span class="icon">${m.icon}</span><div class="name">${m.name}</div><div class="desc">${m.desc}</div>`;
card.addEventListener('click',()=>{ modeIndex=idx; renderModes(); });
modeGrid.appendChild(card);
});
vehicleRow.classList.toggle('show', minModeIsPlane());
ammoRow.classList.toggle('show', minModeIsPlane());
onlineRow.classList.toggle('show', isOnlineMode());
if(isOnlineMode()){ try{ gameoverPanel.classList.remove('show'); }catch(e){} try{ syncOnlineLine(); }catch(e){} }
if(minModeIsPlane()){ renderVehicles(); renderAmmos(); }
}
function renderVehicles(){
vehicleGrid.innerHTML='';
VEHICLES.forEach((v,idx)=>{
const card=document.createElement('div');
card.className='vehicle-card'+(idx===vehicleIndex?' active':'');
card.innerHTML=`<img src="${v.img}" alt="${v.name}"><div class="vname">${v.name}</div><div class="vdesc">${v.desc}</div>`;
card.addEventListener('click',()=>{ vehicleIndex=idx; renderVehicles(); renderAmmos(); });
vehicleGrid.appendChild(card);
});
}
function renderAmmos(){
const v=currentVehicle();
const isSummon=v.kind==='summon';
ammoGrid.innerHTML='';
AMMOS.forEach((a,idx)=>{
const card=document.createElement('div');
card.className='ammo-card'+(idx===ammoIndex?' active':'')+(isSummon?' muted':'');
const ico = a.img ? `<img src="${a.img}" alt="${a.name}">` : `<div class="aemoji">${a.icon}</div>`;
card.innerHTML=`${ico}<div class="aname">${a.name}</div><div class="adesc">${a.desc}</div>`;
card.addEventListener('click',()=>{ ammoIndex=idx; renderAmmos(); });
ammoGrid.appendChild(card);
});
ammoTitle.textContent = isSummon ? '✈ 特朗普不持枪 · 自动召唤飞机（子弹不生效）' : '🧨 选择子弹';
ammoNote.textContent = isSummon ? '特朗普没有枪，只会召唤飞机投弹轰炸；空格仍可发射胖子核弹' : ('当前：'+currentAmmo().name+' · '+(currentAmmo().id==='snow'?'雪球无伤害，只击退怪物；想击杀请切换到 TNT 或 火焰弹':'有伤害'));
}
function renderDiff(){
document.querySelectorAll('.diff-btn').forEach(btn=>{
const val=parseInt(btn.dataset.diff);
btn.classList.toggle('active',val===diffIndex);
});
}
diffRow.addEventListener('click',e=>{
const btn=e.target.closest('.diff-btn');
if(btn){ diffIndex=parseInt(btn.dataset.diff); renderDiff(); }
});
startBtn.addEventListener('click',()=>{
initAudio();
if(isOnlineMode()){
  if(!online.role || online.role==='guest'){ onlineSetStatus('联机对战：请先点「创建房间」成为房主，或输入 4 位房间码后点「加入房间」'); return; }
  onlineSetStatus('⏳ 房间 '+online.code+' 已创建，等待好友输入该房间码加入…（好友加入后自动开始，无需点开始战斗）'); return;
}
const cfg=getModeConfig(modeIndex,diffIndex);
resetGame(cfg);
modePanel.classList.add('hidden');
gameState=STATE.PLAYING;
});
renderModes(); renderDiff();

// ---------- 更新 ----------
function update(){
const gp=getGamepad();
let padX=0, padY=0, padA=false;
if(gp){
const axes=gp.axes;
if(axes&&axes.length>=2){ padX=axes[0]||0; padY=axes[1]||0; if(Math.abs(padX)<0.15) padX=0; if(Math.abs(padY)<0.15) padY=0; }
if(gp.buttons&&gp.buttons.length>0){ padA=gp.buttons[0]?.pressed||false; }
}
if(gameState===STATE.GAMEOVER||gameState===STATE.MENU||gameState===STATE.UPGRADING){
if(gameState===STATE.UPGRADING||gameState===STATE.GAMEOVER) updateParticles();
if(gameState===STATE.MENU&&padA&&!gamepadButtonPressed.a){ gamepadButtonPressed.a=true; startBtn.click(); }
if(!padA) gamepadButtonPressed.a=false;
return;
}
frame++; gameTime++;
const cfg=currentCfg||getModeConfig(modeIndex,diffIndex);
const diff=DIFFICULTIES[diffIndex].multiplier;
const mode=MODES[modeIndex].id;
if(mode==='planeOnline' && online.role==='guest'){ updateOnlineGuest(); return; }

if(timerActive){ timerCurrent--; if(timerCurrent<=0){ gameOver(); return; } updateUI(); }
if(coreActive&&coreHP<=0){ gameOver(); return; }

const newStage=Math.floor(wave/5);
if(newStage>stage){
stage=newStage;
const expBonus=30+stage*15;
addExp(expBonus);
score+=20+stage*10;
emitFloatingText(W/2,H/2-80,`✦ 关卡 ${stage} 完成! +${expBonus}经验`,'#f9d78c',34);
playExplode(0.5);
updateUI();
}
const stageBonus=Math.floor(stage*0.8);
const baseDiff=1+stageBonus*0.2;
difficulty=baseDiff*diff;

if(mode!=='planeDuel' && mode!=='planeOnline' && enemies.length===0&&!bossActive){
wave++;
if(mode==='bossrush'||mode==='planeBoss'){ spawnBoss(cfg); } else {
const count=Math.min(15, Math.floor(cfg.enemyCount+wave*0.6));
for(let i=0;i<count;i++){ setTimeout(()=>{ if(gameState===STATE.PLAYING) spawnEnemy(false,cfg); }, i*80); }
if(wave%3===0&&wave>0){ setTimeout(()=>{ if(gameState===STATE.PLAYING) spawnEnemy(true,cfg); }, 200); }
emitFloatingText(W/2,50,`~ 波次 ${wave}`,'rgba(255,220,190,0.3)',22);
}
updateUI();
}

const _px0=player.x, _py0=player.y;
let moveX=0, moveY=0;
if(keys['ArrowLeft']||keys['a']||keys['A']) moveX=-1;
if(keys['ArrowRight']||keys['d']||keys['D']) moveX=1;
if(keys['ArrowUp']||keys['w']||keys['W']) moveY=-1;
if(keys['ArrowDown']||keys['s']||keys['S']) moveY=1;

if(gp&&(Math.abs(padX)>0.05||Math.abs(padY)>0.05)){
moveX=padX; moveY=padY; mouseActive=false;
if(padA&&!gamepadButtonPressed.a){ gamepadButtonPressed.a=true; if(isOnlineMode()){ if(online.role==='guest') online.guestDash=true; else if(online.role==='host') duelPlayerDash(); } else if(minModeIsPlane()){ if(isDuelMode()) duelPlayerDash(); else fireNuke(); } else activateSkill(); }
if(!padA) gamepadButtonPressed.a=false;
} else {
if(moveX===0&&moveY===0&&mouseActive){
const dx=targetX-player.x;
const followSpeed=sensitivity*1.2;
player.x+=dx*followSpeed;
}
}
if(moveX!==0||moveY!==0){
const len=Math.hypot(moveX,moveY);
const normX=moveX/len, normY=moveY/len;
const spd=player.speed*1.2*((online.pSlow>0)?0.55:1);
player.x+=normX*spd;
player.y+=normY*spd;
mouseActive=false;
}
player.x=clamp(player.x,player.w/2,W-player.w/2);
player.y=clamp(player.y,player.h/2+20,H-20);
player.vx=player.x-_px0; player.vy=player.y-_py0;

if(player.skillCooldown>0) player.skillCooldown--;
if(player.nukeCooldown>0) player.nukeCooldown--;
if(player.skillActive){ player.skillTimer--; if(player.skillTimer<=0) player.skillActive=false; }
if(player.rapidFire){ player.rapidTimer--; if(player.rapidTimer<=0){ player.rapidFire=false; player.shootInterval=8; } }

const interval=player.rapidFire?3:player.shootInterval;
if(player.shootCooldown<=0){
if(minModeIsPlane()){
const pv=currentVehicle();
if(pv.kind==='summon'){ summonTrumpPlane(); player.shootCooldown=player.rapidFire?55:105; }
else {
firePlaneWeapon();
let iv=interval; if(pv.id==='nine') iv=Math.max(3,interval-2); else if(pv.id==='pro') iv=interval+6;
player.shootCooldown=Math.max(3, iv-Math.floor(diff*0.1));
}
playShoot();
} else {
bullets.push({x:player.x,y:player.y-player.h/2-6,w:player.bulletSize,h:player.bulletSize*3,speed:player.bulletSpeed,damage:player.damage});
for(let i=0;i<player.extraBullets;i++){ const off=(i+1)*12; bullets.push({x:player.x-off,y:player.y-player.h/2-4,w:player.bulletSize*0.8,h:player.bulletSize*2.5,speed:player.bulletSpeed,damage:player.damage*0.8}); bullets.push({x:player.x+off,y:player.y-player.h/2-4,w:player.bulletSize*0.8,h:player.bulletSize*2.5,speed:player.bulletSpeed,damage:player.damage*0.8}); }
player.shootCooldown=Math.max(3,interval-Math.floor(diff*0.1));
playShoot();
}
} else player.shootCooldown--;

for(let i=bullets.length-1;i>=0;i--){
  const b=bullets[i]; b.y-=(b.vy||b.speed); if(b.vx) b.x+=b.vx;
  if(b.y<-30||b.x<-40||b.x>W+40){ bullets.splice(i,1); continue; }
  // 拖尾粒子：火焰弹 / 雪球
  if(b.ammo==='flame' && Math.random()<0.28) particles.push({x:b.x+rand(-b.w*0.25,b.w*0.25),y:b.y+rand(-4,8),vx:rand(-0.4,0.4),vy:rand(0.6,1.8),life:1,decay:rand(0.04,0.07),size:rand(1.6,3.6),r:255,g:randInt(120,200),b:randInt(20,70),gravity:0.02});
  if(b.ammo==='snow' && Math.random()<0.22) particles.push({x:b.x+rand(-b.w*0.3,b.w*0.3),y:b.y+rand(-b.h*0.3,b.h*0.3),vx:rand(-0.5,0.5),vy:rand(-0.2,0.8),life:1,decay:rand(0.04,0.07),size:rand(1.2,2.8),r:225,g:242,b:255,gravity:0.01});
}
const slow=(player.skillActive&&player.skillType==='slow')?0.4:1.0;
for(let i=enemyBullets.length-1;i>=0;i--){
  const b=enemyBullets[i]; b.x+=(b.vx||0)*slow; b.y+=(b.vy||b.speed)*slow;
  if(b.y>H+20||b.x<-20||b.x>W+20){ enemyBullets.splice(i,1); continue; }
  if(rectCollide({x:player.x,y:player.y,w:player.w*0.6,h:player.h*0.6},{x:b.x,y:b.y,w:b.w,h:b.h})){
    if(mode==='planeDuel' || mode==='planeOnline'){
      if(mode==='planeOnline' && b.ammo==='snow') online.pSlow=60;
      duelPlayerHit(b.dmg!==undefined?b.dmg:(duel?duel.aiBulletDmg:8)); enemyBullets.splice(i,1); if(gameState!==STATE.PLAYING) return;
    }
    else { playerHit(); enemyBullets.splice(i,1); }
    continue;
  }
  if(aiWing && aiWing.down<=0 && aiWing.invuln<=0 && rectCollide({x:aiWing.x,y:aiWing.y,w:aiWing.w*0.55,h:aiWing.h*0.55},{x:b.x,y:b.y,w:b.w,h:b.h})){
    enemyBullets.splice(i,1); wingmanHit(1);
  }
}

const spawnRate=Math.max(6, cfg.enemySpawn - wave*0.2 - stage*0.5);
const enemyLimit=Math.min(40, cfg.enemyCount + wave*1.2 + stage*2);
if(mode!=='bossrush'&&mode!=='planeBoss'&&mode!=='planeDuel'&&mode!=='planeOnline'&&!bossActive&&enemies.length<enemyLimit){
if(frame%Math.floor(spawnRate)===0&&Math.random()<0.4+(wave*0.01)){ spawnEnemy(false,cfg); }
}
for(let i=enemies.length-1;i>=0;i--){
const e=enemies[i];
// 灼烧状态（火焰弹：持续 3 秒 = 180 帧，每 30 帧结算一次灼烧伤害）
if(e.burn>0){
  e.burn--;
  if(frame%5===0) emitBurnParticle(e.x+rand(-e.w*0.35,e.w*0.35), e.y+rand(-e.h*0.3,e.h*0.15));
  e.burnTick=(e.burnTick===undefined?30:e.burnTick)-1;
  if(e.burnTick<=0){ e.burnTick=30; e.hp-=e.burnDmg||0.5; emitExplosion(e.x,e.y,'#ff9f1a',4,2); if(e.hp<=0){ killEnemy(e); continue; } }
}
const slowE=(player.skillActive&&player.skillType==='slow')?0.4:1;
if(e.kind==='tank'){
  if(e.y<270) e.y+=e.speed*slowE;
  e.x+=Math.sin(frame*0.01+e.wobble)*0.15;
} else if(e.kind==='jap'){
  e.y+=e.speed*slowE;
  const dxj=player.x-e.x; e.x+=Math.sign(dxj)*Math.min(Math.abs(dxj),0.8+diff*0.25);
  e.wobble+=e.wobbleSpeed; e.x+=Math.sin(e.wobble)*e.wobbleAmp;
} else {
  e.y+=e.speed*slowE;
  e.wobble+=e.wobbleSpeed;
  e.x+=Math.sin(e.wobble)*e.wobbleAmp;
}
// 雪球击退：向上（远离玩家）的击退速度
if(e.knockV){ e.y+=e.knockV; e.knockV*=0.86; if(Math.abs(e.knockV)<0.2) e.knockV=0; if(e.y<e.h*0.5) e.y=e.h*0.5; }
e.x=clamp(e.x,e.w/2,W-e.w/2);
if(e.y>H+40){ enemies.splice(i,1); continue; }
if(e.type==='shooter'||e.isElite){
const rate=e.isElite?Math.max(15,35-diff*3):e.shootRate;
if(rate>0){
e.shootTimer-=slow;
if(e.shootTimer<=0){
e.shootTimer=rate;
const angle=Math.atan2(player.y-e.y,player.x-e.x);
const spd=1.8+diff*0.4;
const spread=e.isElite?0.4:0.2;
for(let k=-1;k<=1;k++){ const a=angle+k*spread; enemyBullets.push({x:e.x,y:e.y+e.h/2,w:e.isElite?8:6,h:e.isElite?8:6,speed:spd,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd}); }
}
}
}
if(e.kind==='jap'||e.kind==='tank'){
  e.shootTimer-=slow;
  if(e.shootTimer<=0){
    e.shootTimer=e.shootRate;
    const ang=Math.atan2(player.y-e.y,player.x-e.x);
    const spd=e.kind==='tank'?2.7+diff*0.35:2.3+diff*0.3;
    enemyBullets.push({x:e.x,y:e.y+e.h*0.3,w:e.kind==='tank'?11:7,h:e.kind==='tank'?11:7,speed:spd,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd});
  }
}
if(player.invincible<=0){ if(rectCollide(player,e)){ playerHit(); enemies.splice(i,1); continue; } }
if(aiWing && aiWing.down<=0 && rectCollide({x:aiWing.x,y:aiWing.y,w:aiWing.w*0.55,h:aiWing.h*0.55},e)){ if(aiWing.invuln<=0) wingmanHit(1); e.knockV=(e.knockV||0)-4; }
}

if(bossActive&&boss){
const b=boss;
const slowB=(player.skillActive&&player.skillType==='slow')?0.4:1;
if(!b.entered){
  b.y+=1.1;
  if(b.y>=(b.kind==='chiang'?104:80)){ b.y=(b.kind==='chiang'?104:80); b.entered=true; b.shootTimer=40; }
} else {
  if(b.ai){
    // ===== ② AI 接管 Boss（飞机Boss）：逐帧读玩家子弹预测落点 + 闪现 + 预判射击 + 弹幕协同 =====
    b.aiT=(b.aiT||0)+1;
    if(b.dashCd>0) b.dashCd--;
    if(b.invuln>0) b.invuln--;
    if(b.dashFx>0) b.dashFx--;
    const lv=aiCfg(); const lvIdx=aiLevelIdx();
    const enraged = b.hp/b.maxHp < b.enrageThreshold;
    if(enraged && !b.enragedTaunt){ b.enragedTaunt=true; showTaunt('🤖 蒋介石','enrage',{force:true}); }
    // 找最安全落点
    let bestX=b.x, bestCost=1e9;
    for(let cx=b.w/2+8; cx<=W-b.w/2-8; cx+=14){
      let cost=Math.abs(cx-b.x)*0.035;
      for(let i=0;i<bullets.length;i++){
        const pb=bullets[i]; const vx=pb.vx||0, vy=pb.vy||pb.speed||8; if(vy<=0) continue;
        const t=(pb.y-(b.y+40))/vy; if(t<0||t>30) continue;
        const bx=pb.x+vx*t; const dangerR=(pb.aoe?pb.aoe*0.55:0)+pb.w*0.5+12;
        const dxp=Math.abs(cx-bx); if(dxp<dangerR) cost+=(dangerR-dxp)*(pb.aoe?5.2:3.2);
      }
      const aimX=player.x+Math.sin(b.aiT*0.03)*90;
      cost+=Math.abs(cx-aimX)*0.05;
      if(bossHelper) cost+=Math.abs(cx-clamp(bossHelper.x,b.w/2,W-b.w/2))*0.02;
      if(cost<bestCost){ bestCost=cost; bestX=cx; }
    }
    // 当前落点威胁
    let curDanger=0;
    for(let i=0;i<bullets.length;i++){
      const pb=bullets[i]; const vx=pb.vx||0, vy=pb.vy||pb.speed||8; if(vy<=0) continue;
      const t=(pb.y-(b.y+30))/vy; if(t<0||t>26) continue;
      const bx=pb.x+vx*t; const rr=(pb.aoe?pb.aoe*0.55:0)+pb.w*0.5+12;
      if(Math.abs(b.x-bx)<rr) curDanger+=rr-Math.abs(b.x-bx)+6;
    }
    // 闪现（带无敌帧）
    if(curDanger>10 && b.dashCd<=0){
      const fromX=b.x; b.x=bestX; b.dashCd=Math.round(lv.dashCd*(enraged?0.62:1)); b.invuln=22; b.dashFx=20;
      emitExplosion(fromX,b.y,'#74b9ff',8,3); emitExplosion(b.x,b.y,'#ff7675',10,3);
      emitFloatingText(b.x,b.y-70,'⚡ 蒋介石：AI 闪现!','#74b9ff',20);
      showTaunt('🤖 蒋介石','dodge');
      playExplode(0.7);
    } else if(Math.abs(bestX-b.x)>3){
      b.x+=Math.sign(bestX-b.x)*Math.min(Math.abs(bestX-b.x),(0.8+lv.speed*0.2)*(0.85+diff*0.08)*(enraged?1.35:1)*slowB);
    }
    b.x=clamp(b.x,b.w/2,W-b.w/2);
    // 预判玩家走位后扇形射击（狂暴时额外侧射）
    b.shootTimer-=slowB*(enraged?1.25:1);
    if(b.shootTimer<=0){
      b.shootTimer=Math.max(8, 26-diff*2.5-lvIdx*4-(enraged?5:0));
      const pvx=(typeof player.vx==='number'?player.vx:0);
      const aimX=player.x+pvx*12;
      const baseAng=Math.atan2(player.y-b.y,aimX-b.x);
      const count=(enraged?5:(b.aiT%3===0?4:3))+(lvIdx>=2?1:0);
      const spd=2.05+diff*0.32+lvIdx*0.14;
      for(let k=0;k<count;k++){ const angle=baseAng+(k-(count-1)/2)*0.24; enemyBullets.push({x:b.x,y:b.y+b.h/2,w:8,h:8,speed:spd,vx:Math.cos(angle)*spd,vy:Math.sin(angle)*spd}); }
      if(enraged || lvIdx>=2){ for(const sg of (lvIdx>=3?[-1.35,-0.9,0.9,1.35]:[-1,1])){ const a=baseAng+sg*0.9; enemyBullets.push({x:b.x,y:b.y+b.h/2,w:7,h:7,speed:spd*0.9,vx:Math.cos(a)*spd*0.9,vy:Math.sin(a)*spd*0.9}); } }
    }
    // 环形弹幕（AI 节奏大招）
    b.burstTimer=(b.burstTimer===undefined?120:b.burstTimer)-slowB;
    if(b.burstTimer<=0){
      b.burstTimer=Math.max(52, 150-lvIdx*24-(enraged?42:0)-Math.max(0,diff-1)*10);
      const n=(enraged?14:10)+lvIdx*2, spd=1.65+diff*0.2+lvIdx*0.12;
      for(let k=0;k<n;k++){ const a=(Math.PI*2/n)*k+b.aiT*0.03; enemyBullets.push({x:b.x,y:b.y+10,w:8,h:8,speed:spd,vx:Math.cos(a)*spd,vy:Math.sin(a)*spd}); }
      if(Math.random()<0.5) playShoot();
    }
    // 自适应召唤：场上没小兵时更快补兵，天皇倒下后更快重召
    if(enemies.filter(e=>e.kind==='jap').length===0) b.minionTimer=Math.min(b.minionTimer,Math.max(22,52-lvIdx*8));
    if(!bossHelper) b.hiroTimer=Math.min(b.hiroTimer,Math.max(80,165-lvIdx*25));
  } else {
    b.moveTimer++;
    if(b.moveTimer%90===0) b.targetX=rand(70,W-70);
    const dx=b.targetX-b.x;
    b.x+=Math.sign(dx)*0.6*(1+diff*0.1)*slowB;
    b.x=clamp(b.x,b.w/2,W-b.w/2);
    b.shootTimer-=slowB;
    if(b.shootTimer<=0){
      b.shootTimer=Math.max(18,30-diff*2);
      const count=(b.hp/b.maxHp < b.enrageThreshold)?5:3;
      for(let k=0;k<count;k++){ const angle=Math.atan2(player.y-b.y,player.x-b.x)+(k-(count-1)/2)*0.25; const spd=2.0+diff*0.3; enemyBullets.push({x:b.x,y:b.y+b.h/2,w:8,h:8,speed:spd,vx:Math.cos(angle)*spd,vy:Math.sin(angle)*spd}); }
    }
  }
  // 灼烧（火焰弹 3 秒）
  if(b.burn>0){
    b.burn--;
    if(frame%5===0) emitBurnParticle(b.x+rand(-b.w*0.35,b.w*0.35), b.y+rand(-b.h*0.3,b.h*0.2));
    b.burnTick=(b.burnTick===undefined?30:b.burnTick)-1;
    if(b.burnTick<=0){ b.burnTick=30; b.hp-=(b.burnDmg||0.5)*(bossHelper?0.7:1); emitExplosion(b.x+rand(-25,25),b.y+rand(-25,25),'#ff9f1a',5,2); }
  }
  if(b.kind==='chiang'){
    // 召唤「日本鬼子」小兵
    b.minionTimer-=slowB;
    if(b.minionTimer<=0){
      b.minionTimer=Math.max(100,180-diff*25);
      const japCount=enemies.filter(e=>e.kind==='jap').length;
      const n=Math.min(2,6-japCount);
      for(let k=0;k<n;k++) spawnMinion('jap', b.x+(k===0?-1:1)*rand(70,160));
      if(n>0){ emitFloatingText(b.x, b.y+b.h/2+26, '👺 日本鬼子 小兵出击!', '#ffb8b8', 20); showTaunt('🤖 蒋介石','summon'); }
    }
    // 坦克（Boss 方用坦克；玩家用飞机轰炸，TNT/空投为小范围伤害）
    b.tankTimer-=slowB;
    if(b.tankTimer<=0){
      b.tankTimer=Math.max(280,480-diff*40);
      const tanks=enemies.filter(e=>e.kind==='tank').length;
      if(tanks<2){ spawnMinion('tank', rand(80,W-80)); emitFloatingText(W/2, 210, '🛡 坦克出动! 用 TNT 炸弹轰炸它', '#ffd166', 22); showTaunt('🤖 蒋介石','summon'); }
    }
    // 召唤天皇辅助（同一时间最多一位，被击退后隔一段时间再召唤）
    b.hiroTimer-=slowB;
    if(!bossHelper && b.hiroTimer<=0){ b.hiroTimer=Math.max(460,700-diff*40); spawnHirohito(b); showTaunt('🤖 蒋介石','summon'); }
  }
}
if(player.invincible<=0&&b.entered){ if(rectCollide(player,b)) playerHit(); }
if(b.hp<=0){
  const wasPlane=b.kind==='chiang';
  emitExplosion(b.x,b.y,b.color,36,10); addFx(b.x,b.y,3.2);
  score+=b.score; addExp(b.score); kills+=5; comboCount+=5; if(comboCount>maxCombo) maxCombo=comboCount;
  emitFloatingText(b.x,b.y-30, wasPlane?`👑 蒋介石 被击败! +${b.score}`:`👑 BOSS 击败! +${b.score}`,'#ffeaa7',wasPlane?34:36);
  if(wasPlane) showTaunt('🤖 蒋介石','bossDead',{force:true,life:200});
  playExplode(0.3);
  bossActive=false; boss=null; screenShake=15; updateUI(); updateExpBar();
  for(let i=0;i<4;i++) spawnPowerup(b.x+rand(-50,50), b.y+rand(-30,30),cfg);
  enemyBullets=[];
  if(wasPlane){ if(bossHelper){ emitExplosion(bossHelper.x,bossHelper.y,'#ffd166',30,6); bossHelper=null; } allies=[]; }
}
}

for(let i=bullets.length-1;i>=0;i--){
const b=bullets[i]; let used=false;
const bAoeDmg = b.aoeDmg!==undefined ? b.aoeDmg : b.damage*0.6;
// —— 雪球：只击退怪物，不造成任何伤害 ——
if(b.ammo==='snow'){
  for(let j=enemies.length-1;j>=0;j--){
    const e=enemies[j];
    if(b.hitSet && b.hitSet.has(e)) continue;
    if(rectCollide(b,e)){
      const resist = e.kind==='tank' ? 0.25 : (e.kind==='hiro' ? 0.5 : 1);
      e.knockV=(e.knockV||0)-(b.knock||7.2)*resist;
      if(e.kind!=='tank') e.x+=clamp((e.x-b.x)*0.3,-16,16);
      emitExplosion(e.x,e.y,'#cfefff',8,2.4); playHit();
      if(!b.hitSet) b.hitSet=new Set(); b.hitSet.add(e);
      if(b.pierce>0){ b.pierce--; continue; }
      used=true; break;
    }
  }
  if(used) bullets.splice(i,1);
  continue;
}
for(let j=enemies.length-1;j>=0;j--){
const e=enemies[j];
if(b.hitSet && b.hitSet.has(e)) continue;
if(rectCollide(b,e)){
e.hp-=b.damage; playHit();
if(b.ammo==='flame') igniteTarget(e,b);
if(e.hp<=0){ killEnemy(e); } else { emitExplosion(e.x,e.y,'#ffffff',8,2); }
if(b.aoe){ aoeBlast(b.x,b.y,b.aoe,bAoeDmg); used=true; break; }
if(b.pierce>0){ b.pierce--; if(!b.hitSet) b.hitSet=new Set(); b.hitSet.add(e); continue; }
used=true; break;
}
}
if(!used&&bossActive&&boss){
if(rectCollide(b,boss)){
  used=true;
  if(boss.invuln>0){ emitExplosion(b.x,b.y,'#74b9ff',4,2); }
  else {
    boss.hp-=b.damage*(bossHelper?0.7:1); playHit(); emitExplosion(b.x,b.y,'#e17055',8,2);
    if(Math.random()<0.22) showTaunt('🤖 蒋介石','bossHit');
    if(b.ammo==='flame') igniteTarget(boss,b);
    if(b.aoe) aoeBlast(b.x,b.y,b.aoe,bAoeDmg);
  }
}
}
if(!used&&bossHelper&&rectCollide(b,bossHelper)){ bossHelper.hp-=b.damage; used=true; playHit(); emitExplosion(b.x,b.y,'#ffd166',8,2); if(b.ammo==='flame') igniteTarget(bossHelper,b); }
if(used) bullets.splice(i,1);
}
if(mode==='planeDuel'){ updateDuel(diff); if(gameState!==STATE.PLAYING) return; }
else if(mode==='planeOnline' && online.role==='host'){ updateOnlineHost(diff); if(gameState!==STATE.PLAYING) return; }

if(coreActive){
for(const e of enemies){ if(dist(e,{x:W/2,y:H/2})<60){ coreHP-=0.03*diff; if(coreHP<=0){ coreHP=0; gameOver(); return; } } }
if(frame%10===0){ particles.push({x:W/2+rand(-20,20),y:H/2+rand(-20,20),vx:rand(-0.3,0.3),vy:rand(-1,-0.5),life:1,decay:0.02,size:3,r:0,g:210,b:211,gravity:0}); }
}

if(mode==='plane') updateWingman(diff);
updatePlaneExtras();
updateParticles();
for(let i=floatingTexts.length-1;i>=0;i--){ const ft=floatingTexts[i]; ft.y+=ft.vy; ft.life-=ft.decay; if(ft.life<=0) floatingTexts.splice(i,1); }
for(let i=powerups.length-1;i>=0;i--){ const p=powerups[i]; p.y+=p.speed; p.life--; if(p.y>H+20||p.life<=0){ powerups.splice(i,1); continue; } if(Math.hypot(p.x-player.x,p.y-player.y)<p.radius+player.w/2){ if(p.type==='shield'){ player.maxShieldHP=Math.min(6,player.maxShieldHP+1); player.shieldHP=player.maxShieldHP; emitFloatingText(p.x,p.y,'◈ +1护盾','#00d2d3',28); } else if(p.type==='rapid'){ player.rapidFire=true; player.rapidTimer=480; player.shootInterval=3; emitFloatingText(p.x,p.y,'⚡ 速射!','#f9ca24',28); } else if(p.type==='bomb'){ player.skillCooldown=Math.max(0,player.skillCooldown-150); if(minModeIsPlane()){ player.nukeCooldown=Math.max(0,player.nukeCooldown-150); emitFloatingText(p.x,p.y,'💣 核弹冷却-150','#ff6b6b',28); } else { emitFloatingText(p.x,p.y,'💣 冷却-150','#ff6b6b',28); } } playHit(); powerups.splice(i,1); } }
for(const star of stars){ star.y+=star.speed*(0.8+diff*0.03); star.twinkle+=0.02; if(star.y>H){ star.y=0; star.x=Math.random()*W; } }
if(player.invincible>0) player.invincible--;
if(screenShake>0){ screenShake*=0.88; if(screenShake<0.1) screenShake=0; }
updateUI(); updateExpBar();
}

function updateParticles(){
if(taunt.t>0) taunt.t--; if(tauntCd>0) tauntCd--;
for(let i=particles.length-1;i>=0;i--){ const p=particles[i]; p.x+=p.vx; p.y+=p.vy; p.vy+=p.gravity||0; p.vx*=0.99; p.vy*=0.99; p.life-=p.decay; if(p.life<=0) particles.splice(i,1); }
if(particles.length>320) particles.splice(0,particles.length-320);
}

// ---------- 绘制 ----------
let _fgSnow=null,_fgFlame=null;
function _ensureBulletGrads(){
  if(_fgSnow) return;
  _fgSnow=ctx.createRadialGradient(-0.3,-0.3,0.15,0,0,1.15);
  _fgSnow.addColorStop(0,'#ffffff'); _fgSnow.addColorStop(0.55,'#dff2ff'); _fgSnow.addColorStop(1,'#7fbcf5');
  _fgFlame=ctx.createRadialGradient(0,0.12,0.02,0,0,0.92);
  _fgFlame.addColorStop(0,'rgba(255,255,225,1)'); _fgFlame.addColorStop(0.3,'rgba(255,205,70,0.95)'); _fgFlame.addColorStop(0.62,'rgba(255,110,30,0.8)'); _fgFlame.addColorStop(1,'rgba(255,50,0,0)');
}
function draw(){
if(isOnlineMode() && online.role==='guest'){ drawOnlineGuest(); return; }
ctx.save();
if(screenShake>0.5){ const sx=(Math.random()-0.5)*screenShake*1.2; const sy=(Math.random()-0.5)*screenShake*1.2; ctx.translate(sx,sy); }
const grad=ctx.createLinearGradient(0,0,0,H);
grad.addColorStop(0,'#0e0b1a');
grad.addColorStop(0.5,'#130f22');
grad.addColorStop(1,'#0b0815');
ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
if(darkMode){
const grd=ctx.createRadialGradient(player.x,player.y,30,player.x,player.y,220);
grd.addColorStop(0,'rgba(0,0,0,0)');
grd.addColorStop(0.6,'rgba(0,0,0,0.2)');
grd.addColorStop(1,'rgba(0,0,0,0.7)');
ctx.fillStyle=grd; ctx.fillRect(0,0,W,H);
}
if(chaosMode){ ctx.fillStyle=`rgba(${randInt(0,50)},${randInt(0,50)},${randInt(0,50)},0.03)`; ctx.fillRect(0,0,W,H); }
for(const star of stars){ const alpha=star.brightness*(0.7+0.3*Math.sin(star.twinkle)); ctx.globalAlpha=alpha; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(star.x,star.y,star.size,0,Math.PI*2); ctx.fill(); } ctx.globalAlpha=1;
ctx.shadowBlur=0; for(const p of particles){ ctx.globalAlpha=p.life*0.9; const r=p.r||255,g=p.g||200,b=p.b||100; ctx.fillStyle=`rgb(${r|0},${g|0},${b|0})`; ctx.beginPath(); ctx.arc(p.x,p.y,p.size*p.life*0.9+0.5,0,Math.PI*2); ctx.fill(); } ctx.globalAlpha=1;
if(coreActive){
const pct=coreHP/coreMaxHP;
ctx.strokeStyle=`rgba(0,210,211,${0.3+0.2*Math.sin(frame*0.02)})`; ctx.lineWidth=3;
ctx.beginPath(); ctx.arc(W/2,H/2,45,0,Math.PI*2); ctx.stroke();
ctx.fillStyle=`rgba(0,210,211,${0.1+0.05*Math.sin(frame*0.03)})`;
ctx.beginPath(); ctx.arc(W/2,H/2,35,0,Math.PI*2); ctx.fill();
ctx.fillStyle='#fff'; ctx.font='14px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
ctx.fillText('◈ '+Math.floor(pct*100)+'%',W/2,H/2);
ctx.shadowBlur=0;
}
for(const p of powerups){ ctx.fillStyle=p.color+'55'; ctx.beginPath(); ctx.arc(p.x,p.y,p.radius+5,0,Math.PI*2); ctx.fill(); ctx.fillStyle=p.color; ctx.beginPath(); ctx.arc(p.x,p.y,p.radius,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#fff'; ctx.font='18px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(p.symbol,p.x,p.y+1); }
for(const b of enemyBullets){ ctx.fillStyle='rgba(255,90,90,0.28)'; ctx.beginPath(); ctx.arc(b.x,b.y,b.w*0.85,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#ff6b6b'; ctx.beginPath(); ctx.arc(b.x,b.y,b.w/2,0,Math.PI*2); ctx.fill(); } ctx.shadowBlur=0;
for(const b of bullets){
  if(b.ammo==='snow'){
    _ensureBulletGrads();
    const r=b.w/2;
    ctx.save(); ctx.translate(b.x,b.y); ctx.scale(r,r); ctx.fillStyle=_fgSnow; ctx.beginPath(); ctx.arc(0,0,1,0,Math.PI*2); ctx.fill(); ctx.restore();
    ctx.strokeStyle='rgba(255,255,255,0.85)'; ctx.lineWidth=2; ctx.beginPath();
    for(let k=0;k<3;k++){ const a=frame*0.04+k*Math.PI/3; const cs=Math.cos(a)*r*0.62, sn=Math.sin(a)*r*0.62; ctx.moveTo(b.x-cs,b.y-sn); ctx.lineTo(b.x+cs,b.y+sn); }
    ctx.stroke();
  } else if(b.ammo==='flame'){
    _ensureBulletGrads();
    const fl=0.85+0.15*Math.sin(frame*0.6+b.x*0.15);
    const rx=b.w*0.58*(1+0.08*Math.sin(frame*0.5+b.y*0.1));
    ctx.save(); ctx.translate(b.x,b.y); ctx.scale(b.w,b.h); ctx.fillStyle=_fgFlame;
    ctx.beginPath(); ctx.ellipse(0,0,rx/b.w,fl*0.66,0,0,Math.PI*2); ctx.fill();
    ctx.restore();
    ctx.fillStyle='rgba(255,255,235,0.95)'; ctx.beginPath(); ctx.ellipse(b.x,b.y+b.h*0.08,b.w*0.2,b.h*0.3,0,0,Math.PI*2); ctx.fill();
  } else if(b.ammo==='tnt'){
    const im=SPRITES.tnt;
    // 性能：TNT 方块直接 drawImage（不逐发 shadowBlur），仅保留顶点引线火花
    if(im&&im.complete&&im.naturalWidth) ctx.drawImage(im,b.x-b.w/2,b.y-b.h/2,b.w,b.h);
    else { ctx.fillStyle='#ff6b4a'; ctx.beginPath(); ctx.arc(b.x,b.y,b.w/2,0,Math.PI*2); ctx.fill(); }
    const sx=b.x+Math.sin(frame*0.5)*3, sy=b.y-b.h*0.46;
    ctx.fillStyle='rgba(255,230,120,0.95)'; ctx.beginPath(); ctx.arc(sx,sy,Math.max(1.8,b.w*0.08),0,Math.PI*2); ctx.fill();
  } else {
    const im=b.kind?SPRITES[b.kind]:null;
    if(im&&im.complete&&im.naturalWidth){ ctx.save(); if(b.kind==='bomb'){ ctx.shadowColor='rgba(255,140,60,0.55)'; ctx.shadowBlur=14; } else if(b.kind==='ball'){ ctx.shadowColor='rgba(255,255,255,0.3)'; ctx.shadowBlur=8; } else { ctx.shadowColor='rgba(140,200,255,0.35)'; ctx.shadowBlur=8; } ctx.drawImage(im,b.x-b.w/2,b.y-b.h/2,b.w,b.h); ctx.restore(); } else { const gB=ctx.createLinearGradient(b.x,b.y-b.h/2,b.x,b.y+b.h/2); gB.addColorStop(0,'rgba(180,240,255,0)'); gB.addColorStop(0.3,'rgba(100,220,255,0.9)'); gB.addColorStop(0.7,'rgba(100,220,255,0.9)'); gB.addColorStop(1,'rgba(180,240,255,0)'); ctx.fillStyle=gB; ctx.shadowColor='rgba(100,220,255,0.5)'; ctx.shadowBlur=14; ctx.fillRect(b.x-b.w/2,b.y-b.h/2,b.w,b.h); } ctx.shadowBlur=0;
  }
}
if(bossActive&&boss){
  const b=boss; const pct=b.hp/b.maxHp; const isC=b.kind==='chiang';
  if(isC){
    const im=SPRITES.chiang; const bob=Math.sin(frame*0.05)*4; const cy=b.y+bob;
    ctx.save();
    ctx.strokeStyle='rgba(255,90,70,0.35)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(b.x,cy,b.w*0.62,0,Math.PI*2); ctx.stroke();
    if(im&&im.complete&&im.naturalWidth){ const dw=b.w*1.12, dh=dw*im.naturalHeight/im.naturalWidth; ctx.drawImage(im,b.x-dw/2,cy-dh/2,dw,dh); }
    else { ctx.fillStyle=b.color; ctx.beginPath(); ctx.arc(b.x,cy,b.w/2,0,Math.PI*2); ctx.fill(); }
    ctx.restore();
    if(b.burn>0){ ctx.fillStyle='rgba(255,120,30,'+(0.2+0.1*Math.sin(frame*0.4))+')'; ctx.beginPath(); ctx.arc(b.x,cy,b.w*0.58,0,Math.PI*2); ctx.fill(); }
    const barW=170,barH=9,barX=b.x-barW/2,barY=cy-b.h*0.56-28;
    ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.fillRect(barX,barY,barW,barH);
    ctx.fillStyle=pct<0.3?'#ff6b6b':'#c0392b'; ctx.fillRect(barX,barY,barW*Math.max(0,pct),barH);
    ctx.fillStyle='#ffe0d0'; ctx.font='bold 14px Arial'; ctx.textAlign='center'; ctx.fillText('🤖 蒋介石 BOSS · AI('+aiCfg().name+')接管',b.x,barY-10); if(b.dashFx>0){ ctx.strokeStyle='rgba(116,185,255,'+(0.25+0.6*b.dashFx/20)+')'; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(b.x,cy,b.w*0.68,0,Math.PI*2); ctx.stroke(); }
    if(pct<0.4){ ctx.fillStyle='rgba(255,50,50,'+(0.12+0.06*Math.sin(frame*0.2))+')'; ctx.beginPath(); ctx.arc(b.x,cy,b.w*0.64,0,Math.PI*2); ctx.fill(); }
  } else {
    ctx.shadowColor=b.color+'80'; ctx.shadowBlur=40; ctx.fillStyle=b.color; ctx.beginPath(); ctx.arc(b.x,b.y,b.w/2,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(b.x-20,b.y-10,10,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(b.x+20,b.y-10,10,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#e74c3c'; ctx.beginPath(); ctx.arc(b.x-22,b.y-6,5,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(b.x+18,b.y-6,5,0,Math.PI*2); ctx.fill(); const barW=140,barH=8,barX=b.x-barW/2,barY=b.y-b.h/2-24; ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(barX,barY,barW,barH); ctx.fillStyle=pct<0.3?'#ff6b6b':'#e17055'; ctx.fillRect(barX,barY,barW*pct,barH); ctx.fillStyle='rgba(255,255,255,0.6)'; ctx.font='12px Arial'; ctx.textAlign='center'; ctx.fillText('👑 BOSS',b.x,barY-8); if(pct<0.4){ ctx.fillStyle='rgba(255,50,50,0.15)'; ctx.beginPath(); ctx.arc(b.x,b.y,b.w/2+6,0,Math.PI*2); ctx.fill(); } if(b.burn>0){ ctx.fillStyle='rgba(255,120,30,0.2)'; ctx.beginPath(); ctx.arc(b.x,b.y,b.w/2+4,0,Math.PI*2); ctx.fill(); }
  }
  if(bossHelper){
    const h=bossHelper; const im=SPRITES.hirohito; const hp=h.hp/h.maxHp;
    ctx.save();
    if(im&&im.complete&&im.naturalWidth){ const dh=h.h*1.12, dw=dh*im.naturalWidth/im.naturalHeight; ctx.drawImage(im,h.x-dw/2,h.y-dh/2,dw,dh); } else { ctx.fillStyle='#c9a227'; ctx.beginPath(); ctx.arc(h.x,h.y,h.w/2,0,Math.PI*2); ctx.fill(); }
    ctx.restore();
    if(h.burn>0){ ctx.fillStyle='rgba(255,120,30,0.22)'; ctx.beginPath(); ctx.arc(h.x,h.y,h.w*0.55,0,Math.PI*2); ctx.fill(); }
    const hbw=72; ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.fillRect(h.x-hbw/2,h.y-h.h*0.62-12,hbw,6); ctx.fillStyle='#ffd166'; ctx.fillRect(h.x-hbw/2,h.y-h.h*0.62-12,hbw*Math.max(0,hp),6);
    ctx.fillStyle='#ffe9b0'; ctx.font='12px Arial'; ctx.textAlign='center'; ctx.fillText('👑 天皇 · 辅助',h.x,h.y-h.h*0.62-20);
  }
}
for(const e of enemies){
  const isSprite = e.kind==='jap'||e.kind==='tank'||e.kind==='hiro';
  if(isSprite){
    const key = e.kind==='tank' ? 'tank' : (e.kind==='hiro' ? 'hirohito' : 'soldier');
    const im=SPRITES[key];
    ctx.save();
    if(im&&im.complete&&im.naturalWidth){ ctx.drawImage(im,e.x-e.w/2,e.y-e.h/2,e.w,e.h); }
    else { ctx.fillStyle=e.color; ctx.beginPath(); ctx.arc(e.x,e.y,e.w/2,0,Math.PI*2); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = e.kind==='tank' ? '#ffd166' : (e.kind==='hiro' ? '#ffe9b0' : '#ffb8b8');
    ctx.font='11px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(e.kind==='tank'?'🛡 坦克':(e.kind==='hiro'?'天皇':'日本鬼子'), e.x, e.y+e.h/2+14);
  } else {
    ctx.shadowColor=e.color+'60'; ctx.shadowBlur=20; ctx.fillStyle=e.color; ctx.beginPath(); ctx.arc(e.x,e.y,e.w/2,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0; if(e.isElite){ ctx.strokeStyle='#ffeaa7'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(e.x,e.y,e.w/2+4,0,Math.PI*2); ctx.stroke(); } ctx.fillStyle='rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(e.x-e.w*0.15,e.y-e.h*0.15,e.w*0.25,0,Math.PI*2); ctx.fill(); ctx.fillStyle='rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(e.x-e.w*0.25,e.y-e.h*0.1,e.w*0.12,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(e.x+e.w*0.25,e.y-e.h*0.1,e.w*0.12,0,Math.PI*2); ctx.fill(); ctx.fillStyle='rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(e.x-e.w*0.2,e.y-e.h*0.05,e.w*0.06,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(e.x+e.w*0.3,e.y-e.h*0.05,e.w*0.06,0,Math.PI*2); ctx.fill();
  }
  if(e.burn>0){ ctx.fillStyle='rgba(255,110,30,'+(0.22+0.1*Math.sin(frame*0.4+e.x))+')'; ctx.beginPath(); ctx.arc(e.x,e.y,e.w*0.62,0,Math.PI*2); ctx.fill(); }
  if(e.maxHp>1){ const bw=e.w*0.7,bh=4,by=e.y-e.h/2-8; ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(e.x-bw/2,by,bw,bh); ctx.fillStyle=e.burn>0?'#ff9f1a':'#4ecdc4'; ctx.fillRect(e.x-bw/2,by,bw*Math.max(0,e.hp/e.maxHp),bh); }
  if((e.type==='shooter'||e.isElite)&&!isSprite){ ctx.fillStyle='rgba(255,255,255,0.2)'; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.fillText('✦',e.x,e.y+e.h/2+14); }
}
ctx.shadowBlur=0;
if(gameState===STATE.PLAYING||gameState===STATE.GAMEOVER){ const p=player; const show=player.invincible<=0||Math.floor(player.invincible/4)%2===0; if(show){ ctx.save(); ctx.translate(p.x,p.y); const flick=Math.sin(frame*0.3)*0.3+0.7; const gE=ctx.createRadialGradient(0,p.h/2+4,2,0,p.h/2+12,20*flick); gE.addColorStop(0,`rgba(100,200,255,${0.9*flick})`); gE.addColorStop(0.3,`rgba(50,150,255,${0.6*flick})`); gE.addColorStop(1,'rgba(50,100,255,0)'); ctx.fillStyle=gE; ctx.beginPath(); ctx.ellipse(0,p.h/2+6,12*flick,18*flick,0,0,Math.PI*2); ctx.fill(); if(minModeIsPlane() && SPRITES[currentVehicle().id] && SPRITES[currentVehicle().id].complete && SPRITES[currentVehicle().id].naturalWidth){ const pv=currentVehicle(); const img=SPRITES[pv.id]; const iw=img.naturalWidth, ih=img.naturalHeight; const th=pv.id==='zero'?96:(pv.id==='nine'?92:(pv.id==='pro'?104:88)); const tw=th*iw/ih; ctx.drawImage(img,-tw/2,-th/2,tw,th); } else { ctx.shadowColor='rgba(80,200,255,0.5)'; ctx.shadowBlur=30; ctx.fillStyle='#d4c4f0'; ctx.beginPath(); ctx.moveTo(0,-p.h/2); ctx.lineTo(-p.w/2,p.h/2); ctx.lineTo(-p.w/4,p.h/2-6); ctx.lineTo(0,p.h/2-2); ctx.lineTo(p.w/4,p.h/2-6); ctx.lineTo(p.w/2,p.h/2); ctx.closePath(); ctx.fill(); ctx.shadowBlur=10; ctx.fillStyle='rgba(220,210,255,0.3)'; ctx.beginPath(); ctx.ellipse(0,-p.h*0.1,p.w*0.2,p.h*0.2,0,0,Math.PI*2); ctx.fill(); } if(player.shieldHP>0){ ctx.shadowBlur=30; ctx.strokeStyle='rgba(0,210,211,0.6)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,0,p.w*0.8,0,Math.PI*2); ctx.stroke(); ctx.strokeStyle='rgba(0,210,211,0.15)'; ctx.lineWidth=6; ctx.beginPath(); ctx.arc(0,0,p.w*0.9,0,Math.PI*2); ctx.stroke(); ctx.fillStyle='#00d2d3'; ctx.font='12px Arial'; ctx.textAlign='center'; ctx.fillText('◈'+player.shieldHP,0,p.h/2+28); } ctx.shadowBlur=0; ctx.restore(); if(player.invincible>0){ ctx.strokeStyle=`rgba(100,220,255,${0.15+0.1*Math.sin(frame*0.2)})`; ctx.lineWidth=2; ctx.setLineDash([6,8]); ctx.beginPath(); ctx.arc(p.x,p.y,p.w*0.8,0,Math.PI*2); ctx.stroke(); ctx.setLineDash([]); } } }
// —— 飞机模式扩展绘制：爆炸特效 / 核爆蘑菇云 / 红军援军 / 特朗普召唤机 / 空投炸弹 ——
for(const f of fx){
  const im=SPRITES.explosion; const pr=f.t/f.life; const sc=f.scale*(0.55+0.75*pr);
  ctx.save(); ctx.globalAlpha=Math.max(0,1-pr*pr); ctx.translate(f.x,f.y); ctx.rotate(f.rot);
  const dw=132*sc, dh=dw*0.62;
  if(im&&im.complete&&im.naturalWidth){ ctx.drawImage(im,-dw/2,-dh/2,dw,dh); }
  else { const gX=ctx.createRadialGradient(0,0,2,0,0,dw/2); gX.addColorStop(0,'rgba(255,245,200,0.95)'); gX.addColorStop(0.5,'rgba(255,150,40,0.8)'); gX.addColorStop(1,'rgba(255,60,0,0)'); ctx.fillStyle=gX; ctx.beginPath(); ctx.arc(0,0,dw/2,0,Math.PI*2); ctx.fill(); }
  ctx.restore();
}
for(const n of nukeFx){
  const pr=n.t/n.life;
  ctx.save();
  ctx.strokeStyle=`rgba(255,190,90,${Math.max(0,1-pr)})`; ctx.lineWidth=10*(1-pr)+1.5; ctx.beginPath(); ctx.arc(n.x,n.y,40+pr*560,0,Math.PI*2); ctx.stroke();
  const grd=ctx.createRadialGradient(n.x,n.y,10,n.x,n.y,120+pr*180); grd.addColorStop(0,`rgba(255,255,220,${(1-pr)*0.95})`); grd.addColorStop(0.4,`rgba(255,170,60,${(1-pr)*0.75})`); grd.addColorStop(1,'rgba(255,80,0,0)'); ctx.fillStyle=grd; ctx.beginPath(); ctx.arc(n.x,n.y,120+pr*180,0,Math.PI*2); ctx.fill();
  const nim=SPRITES.nuke; if(nim&&nim.complete&&nim.naturalWidth){ const sc=0.7+pr*2.6; const dw=120*sc, dh=dw*nim.naturalHeight/nim.naturalWidth; ctx.globalAlpha=Math.min(1,(1-pr)*1.8); ctx.drawImage(nim,n.x-dw/2,n.y-dh/2-70*pr,dw,dh); }
  ctx.restore();
}
if(flashAlpha>0.02){ ctx.fillStyle=`rgba(255,240,210,${Math.min(0.85,flashAlpha*0.8)})`; ctx.fillRect(0,0,W,H); }
for(const a of allies){
  const im=SPRITES.redarmy; ctx.save(); const blink=a.life<120&&Math.floor(a.life/6)%2===0; if(blink) ctx.globalAlpha=0.45;
  const bob=Math.sin(a.t*0.08+a.wobble)*2;
  if(im&&im.complete&&im.naturalWidth){ const dh=62, dw=dh*im.naturalWidth/im.naturalHeight; ctx.drawImage(im,a.x-dw/2,a.y-dh/2+bob,dw,dh); }
  else { ctx.fillStyle='#5c7a4a'; ctx.fillRect(a.x-14,a.y-24+bob,28,44); ctx.fillStyle='#e8262b'; ctx.fillRect(a.x+6,a.y-38+bob,28,14); }
  ctx.restore();
  ctx.fillStyle='rgba(255,230,200,0.85)'; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.fillText('🚩 红军援军',a.x,a.y+44+bob);
}
for(const s of friendlyShots){ ctx.save(); ctx.fillStyle=s.color||'#ff5e57'; ctx.beginPath(); ctx.arc(s.x,s.y,4.2,0,Math.PI*2); ctx.fill(); ctx.fillStyle='#ffe066'; ctx.beginPath(); ctx.arc(s.x,s.y,1.9,0,Math.PI*2); ctx.fill(); ctx.restore(); }
for(const p of strikePlanes){
  const im=SPRITES.jet; ctx.save();
  if(im&&im.complete&&im.naturalWidth){ ctx.drawImage(im,p.x-32,p.y-32,64,64); }
  else { ctx.fillStyle='#dfe6e9'; ctx.beginPath(); ctx.moveTo(p.x,p.y-24); ctx.lineTo(p.x+20,p.y+18); ctx.lineTo(p.x,p.y+8); ctx.lineTo(p.x-20,p.y+18); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle='rgba(180,230,255,0.8)'; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.fillText('✈ 特朗普空军',p.x,p.y+46);
}
for(const b of strikeBombs){
  const im=SPRITES.bomb; ctx.save();
  if(im&&im.complete&&im.naturalWidth) ctx.drawImage(im,b.x-b.w/2,b.y-b.h/2,b.w,b.h);
  else { ctx.fillStyle='#2d3436'; ctx.beginPath(); ctx.ellipse(b.x,b.y,b.w/2,b.h/2,0,0,Math.PI*2); ctx.fill(); }
  ctx.restore();
}

// —— AI 僚机（飞机经典） ——
if(aiWing && aiWing.down<=0){
  const w=aiWing; const im=SPRITES.jet;
  ctx.save();
  if(w.invuln>0 && Math.floor(frame/4)%2===0) ctx.globalAlpha=0.5;
  ctx.strokeStyle='rgba(77,208,255,0.85)'; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(w.x,w.y,27,0,Math.PI*2); ctx.stroke();
  if(im&&im.complete&&im.naturalWidth){ ctx.drawImage(im,w.x-25,w.y-25,50,50); }
  else { ctx.fillStyle='#4dd0ff'; ctx.beginPath(); ctx.moveTo(w.x,w.y-22); ctx.lineTo(w.x+18,w.y+16); ctx.lineTo(w.x-18,w.y+16); ctx.closePath(); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha=1;
  ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillRect(w.x-22,w.y-40,44,4); ctx.fillStyle='#4dd0ff'; ctx.fillRect(w.x-22,w.y-40,44*Math.max(0,w.hp/w.maxHp),4);
  ctx.fillStyle='rgba(180,235,255,0.9)'; ctx.font='11px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('🤖 AI 僚机·'+aiCfg().name,w.x,w.y+40);
}
// —— AI 对战（1v1 人机对决）绘制 ——
if((isDuelMode() || isOnlineMode()) && duel && duelAI){
  const ai=duelAI; const im=SPRITES.zero; const cy=ai.y+Math.sin(frame*0.06)*3;
  // 客机子弹镜像（房主视角：向下飞的红点）
  if(isOnlineMode() && online.role==='host' && peerBullets.length){
    for(const c of peerBullets){
      if(!Array.isArray(c)) continue;
      ctx.fillStyle='rgba(255,90,90,0.85)';
      ctx.beginPath(); ctx.arc(c[0],c[1],Math.max(4,(c[2]||20)/2),0,Math.PI*2); ctx.fill();
      ctx.fillStyle='rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(c[0]-1,c[1]-1,Math.max(1.5,(c[2]||20)/6),0,Math.PI*2); ctx.fill();
    }
  }
  ctx.save(); ctx.translate(ai.x,cy);
  if(ai.dashFx>0){ ctx.strokeStyle='rgba(116,185,255,'+(0.3+0.6*ai.dashFx/18)+')'; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(0,0,ai.w*0.7+ai.dashFx,0,Math.PI*2); ctx.stroke(); }
  if(ai.invuln>0 && Math.floor(frame/3)%2===0) ctx.globalAlpha=0.45;
  else if(ai.stun>0) ctx.globalAlpha=0.8;
  ctx.strokeStyle='rgba(255,90,80,0.8)'; ctx.lineWidth=3; ctx.beginPath(); ctx.arc(0,0,ai.w*0.58,0,Math.PI*2); ctx.stroke();
  if(im&&im.complete&&im.naturalWidth){ const th=76, tw=th*im.naturalWidth/im.naturalHeight; ctx.save(); ctx.rotate(Math.PI); ctx.drawImage(im,-tw/2,-th/2,tw,th); ctx.restore(); }
  else { ctx.fillStyle='#ff7675'; ctx.beginPath(); ctx.moveTo(0,30); ctx.lineTo(-22,-18); ctx.lineTo(0,-8); ctx.lineTo(22,-18); ctx.closePath(); ctx.fill(); }
  ctx.restore(); ctx.globalAlpha=1;
  if(ai.burn>0){ ctx.fillStyle='rgba(255,110,30,'+(0.24+0.1*Math.sin(frame*0.4))+')'; ctx.beginPath(); ctx.arc(ai.x,cy,ai.w*0.66,0,Math.PI*2); ctx.fill(); }
  ctx.fillStyle='rgba(255,210,200,0.9)'; ctx.font='12px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(ai.stun>0?'❄ 对手冻结中':(isOnlineMode()?('🌐 对手 · 房间 '+online.code):('🤖 '+aiCfg().name+' AI 对手')), ai.x, cy+ai.w*0.58+16);
  // 顶部 AI 血条
  const bw=280, hb=12, bx=W/2-bw/2, by=24;
  ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.fillRect(bx,by,bw,hb);
  ctx.fillStyle='#ff6b6b'; ctx.fillRect(bx,by,bw*Math.max(0,ai.hp/ai.maxHp),hb);
  ctx.fillStyle='#ffd9d0'; ctx.font='bold 13px Arial'; ctx.fillText((isOnlineMode()?('🌐 对手（客机）  '):('🤖 '+aiCfg().name+' AI 对手  '))+Math.max(0,Math.round(ai.hp))+' / '+ai.maxHp, W/2, by-8);
  // 底部玩家血条 + 冲刺冷却
  const pw2=240, ph2=12, px2=W/2-pw2/2, py2=H-30;
  ctx.fillStyle='rgba(0,0,0,0.55)'; ctx.fillRect(px2,py2,pw2,ph2);
  ctx.fillStyle='#4dd0ff'; ctx.fillRect(px2,py2,pw2*Math.max(0,duel.playerHP/duel.playerMaxHP),ph2);
  ctx.fillStyle='#d6f6ff'; ctx.font='bold 13px Arial';
  ctx.fillText('🛡 你的战机  '+Math.round(duel.playerHP)+' / '+duel.playerMaxHP+'   ·   ⚡冲刺 '+(duel.dashCd>0?Math.ceil(duel.dashCd/60)+'s':'就绪'), W/2, py2-9);
}
// —— AI 嘲讽气泡 ——
if(taunt && taunt.t>0){
  const fadeIn=Math.min(1,(taunt.life-taunt.t+1)/8), fadeOut=Math.min(1,taunt.t/20);
  const a=Math.max(0,Math.min(1,fadeIn*fadeOut));
  const txt=taunt.speaker+'：'+taunt.text;
  const col=taunt.speaker.indexOf('蒋介石')>=0 ? '#ff8a80' : (taunt.speaker.indexOf('僚机')>=0 ? '#4dd0ff' : '#74b9ff');
  ctx.save(); ctx.globalAlpha=a; ctx.font='bold 15px "Segoe UI",Arial,sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  const tw=ctx.measureText(txt).width; const bw=Math.min(W-16, tw+30); const by=(isDuelMode()?80:88);
  ctx.fillStyle='rgba(10,8,24,0.86)'; ctx.fillRect(W/2-bw/2, by-17, bw, 34);
  ctx.strokeStyle=col; ctx.lineWidth=1.5; ctx.strokeRect(W/2-bw/2, by-17, bw, 34);
  ctx.fillStyle=col; ctx.fillText(txt, W/2, by);
  ctx.restore(); ctx.globalAlpha=1;
}
for(const ft of floatingTexts){ ctx.globalAlpha=ft.life; ctx.fillStyle=ft.color; ctx.font=`bold ${ft.size}px 'Segoe UI',sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.shadowColor='rgba(0,0,0,0.8)'; ctx.shadowBlur=12; ctx.fillText(ft.text,ft.x,ft.y); } ctx.shadowBlur=0; ctx.globalAlpha=1;
if(gameState===STATE.GAMEOVER){
ctx.fillStyle=`rgba(0,0,0,${0.55+0.1*Math.sin(frame*0.02)})`; ctx.fillRect(0,0,W,H);
ctx.textAlign='center'; ctx.textBaseline='middle';
ctx.shadowColor='rgba(255,50,50,0.4)'; ctx.shadowBlur=40;
ctx.fillStyle='#ff7b8a'; ctx.font='bold 52px "Segoe UI",sans-serif'; ctx.fillText('✦ 坠毁',W/2,H/2-80);
ctx.shadowBlur=0; ctx.fillStyle='rgba(255,235,220,0.8)'; ctx.font='28px "Segoe UI",sans-serif'; ctx.fillText('得分 '+score,W/2,H/2);
ctx.fillStyle='rgba(255,200,160,0.5)'; ctx.font='18px "Segoe UI",sans-serif'; ctx.fillText('等级 '+level+' · 连击 '+maxCombo,W/2,H/2+50);
ctx.fillStyle='rgba(255,220,190,0.2)'; ctx.font='15px "Segoe UI",sans-serif'; ctx.fillText('点击 / 空格 重新开始',W/2,H/2+110);
ctx.shadowBlur=0;
}
if(comboCount>=3&&gameState===STATE.PLAYING){
ctx.textAlign='center'; ctx.textBaseline='bottom';
const alpha=Math.min(1,comboCount/10);
const size=18+Math.min(comboCount,20)*0.5;
ctx.fillStyle=`rgba(249,215,140,${0.5+0.3*Math.sin(frame*0.05)})`;
ctx.font=`bold ${size}px "Segoe UI",sans-serif`;
ctx.shadowColor='rgba(249,215,140,0.2)';
ctx.shadowBlur=20;
ctx.fillText('✦ '+comboCount+' 连击',W/2,H-120);
ctx.shadowBlur=0;
}
ctx.restore();
}

let _lastTs=0, _acc=0, _firstDraw=false;
function gameLoop(ts){
  requestAnimationFrame(gameLoop);
  if(typeof ts!=='number') ts=(typeof performance!=='undefined'?performance.now():Date.now());
  if(!_lastTs){ _lastTs=ts; _acc=0; }
  let dt=ts-_lastTs; _lastTs=ts;
  if(dt>120) dt=120; if(dt<0) dt=0;
  _acc+=dt;
  const STEP=1000/60; let steps=0;
  while(_acc>=STEP && steps<2){ update(); _acc-=STEP; steps++; }
  if(_acc>STEP*3) _acc=0; // 长时间卡顿后不追帧，避免恶性循环
  if(steps>0 || !_firstDraw){ _firstDraw=true; draw(); }
}
resetGame(getModeConfig(0,0));
gameLoop();

function resizeCanvas(){ const wrapper=canvas.parentElement; const maxW=Math.min(window.innerWidth-24,600); const ratio=800/600; let w=maxW; let h=w*ratio; if(h>window.innerHeight-40){ h=window.innerHeight-40; w=h/ratio; } canvas.style.width=w+'px'; canvas.style.height=h+'px'; }
window.addEventListener('resize',resizeCanvas); resizeCanvas();
canvas.setAttribute('tabindex','0'); canvas.focus();
