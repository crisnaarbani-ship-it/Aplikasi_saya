var h1="https://", h2="mt1.google", h3=".com/vt/lyrs=";
var URL_HYB = h1 + h2 + h3 + "y&x={x}&y={y}&z={z}";
var URL_STR = h1 + h2 + h3 + "m&x={x}&y={y}&z={z}";

var db=localStorage.getItem('db')||'',cid=localStorage.getItem('cid')||'unit_01',md=localStorage.getItem('md')||'hybrid',hip=localStorage.getItem('hip')||'192.168.43.1',ph=localStorage.getItem('ph')||'',ql=localStorage.getItem('ql')||'med';
var fol=1,trl=1,sat=0,la=-2.5,ln=112.5,myLa=0,myLn=0,ok=0,map=null,mk=null,poly=null,sL=null,stL=null,idb=null;

document.getElementById('iDb').value=db;document.getElementById('iId').value=cid;document.getElementById('vId').innerText=cid;document.getElementById('iMd').value=md;document.getElementById('iIp').value=hip;document.getElementById('iPh').value=ph;document.getElementById('iQl').value=ql;

function tP(id){var el=document.getElementById(id),v=el.style.display==='block';document.getElementById('pTools').style.display='none';document.getElementById('pSet').style.display='none';el.style.display=v?'none':'block';}
function tFol(){fol=!fol;document.getElementById('bF').classList.toggle('act',fol);if(fol&&ok&&map)map.setView([la,ln],17);}
function tTrl(){trl=!trl;document.getElementById('bT').classList.toggle('act',trl);if(poly&&map){trl?poly.addTo(map):map.removeLayer(poly);}}
function hapusRute(){if(poly)poly.setLatLngs([]);}
function swL(){sat=!sat;if(map&&sL&&stL){sat?(map.removeLayer(sL),stL.addTo(map)):(map.removeLayer(stL),sL.addTo(map));}}
function simpanSet(){
  ql=document.getElementById('iQl').value;db=document.getElementById('iDb').value.trim().replace(/\/$/,'');cid=document.getElementById('iId').value.trim()||'unit_01';md=document.getElementById('iMd').value;hip=document.getElementById('iIp').value.trim();ph=document.getElementById('iPh').value.trim();
  localStorage.setItem('ql',ql);localStorage.setItem('db',db);localStorage.setItem('cid',cid);localStorage.setItem('md',md);localStorage.setItem('hip',hip);localStorage.setItem('ph',ph);
  document.getElementById('vId').innerText=cid;buildLayers();hapusRute();tP('pSet');if(window.AndroidApp)AndroidApp.saveCfg(cid,md,hip,ph);
}
function kirimSms(){if(!ph){alert('Isi No HP Client di Setting dulu');return;}if(window.AndroidApp)AndroidApp.reqSms(ph);}
function bukaGmaps(){if(!ok){alert('Belum ada data koordinat');return;}if(window.AndroidApp)AndroidApp.gmaps(la,ln);}
function onSmsLoc(a,b,s,bt){updUI({lat:a,lng:b,speed:s,bat:bt,time:Date.now()},'SMS');}
function getQlCfg(q){if(q==='low')return{sc:'&scale=1',zMin:11,zMax:14,maxZ:16,ret:false};if(q==='hd')return{sc:'&scale=2',zMin:13,zMax:18,maxZ:20,ret:true};if(q==='uhd')return{sc:'&scale=2',zMin:14,zMax:19,maxZ:22,ret:true};return{sc:'&scale=1',zMin:12,zMax:16,maxZ:18,ret:false};}

try{var reqDB=indexedDB.open('MapTilesDB',1);reqDB.onupgradeneeded=e=>e.target.result.createObjectStore('tiles');reqDB.onsuccess=e=>{idb=e.target.result;};}catch(e){}
function getTileDB(u){return new Promise(res=>{if(!idb)return res(null);try{var tx=idb.transaction('tiles','readonly');var r=tx.objectStore('tiles').get(u);r.onsuccess=()=>res(r.result||null);r.onerror=()=>res(null);}catch(e){res(null);}});}
function putTileDB(u,b){if(!idb)return;try{var tx=idb.transaction('tiles','readwrite');tx.objectStore('tiles').put(b,u);}catch(e){}}

function buildLayers(){
  if(!map||typeof L==='undefined')return;
  if(sL&&map.hasLayer(sL))map.removeLayer(sL);
  if(stL&&map.hasLayer(stL))map.removeLayer(stL);
  var c=getQlCfg(ql);
  var OffTile=L.TileLayer.extend({createTile:function(coords,done){var img=document.createElement('img'),u=this.getTileUrl(coords);getTileDB(u).then(blob=>{if(blob){img.src=URL.createObjectURL(blob);done(null,img);}else{fetch(u).then(r=>r.blob()).then(b=>{putTileDB(u,b);img.src=URL.createObjectURL(b);done(null,img);}).catch(()=>{img.src=u;done(null,img);});}});return img;}});
  sL=new OffTile(URL_HYB+c.sc,{maxZoom:c.maxZ,maxNativeZoom:20,detectRetina:c.ret});
  stL=new OffTile(URL_STR+c.sc,{maxZoom:c.maxZ,maxNativeZoom:20,detectRetina:c.ret});
  (sat?stL:sL).addTo(map);
}

map=L.map('map',{zoomControl:false}).setView([la,ln],5);
buildLayers();
mk=L.marker([la,ln]).addTo(map);
poly=L.polyline([],{color:'#38bdf8',weight:4}).addTo(map);

var pins=JSON.parse(localStorage.getItem('myPins')||'[]');
function rPins(){pins.forEach((p,i)=>{var m=L.circleMarker([p.lat,p.lng],{radius:6,color:'#f59e0b',fillColor:'#fbbf24',fillOpacity:1}).addTo(map);m.bindTooltip(p.name,{permanent:true,direction:'top',offset:[0,-5]}).openTooltip();m.on('click',()=>{if(confirm('Hapus '+p.name+'?')){pins.splice(i,1);localStorage.setItem('myPins',JSON.stringify(pins));location.reload();}});});}
rPins();
map.on('click',e=>{var nm=prompt('Nama tempat:');if(nm&&nm.trim()){pins.push({lat:e.latlng.lat,lng:e.latlng.lng,name:nm.trim()});localStorage.setItem('myPins',JSON.stringify(pins));rPins();}});

async function unduhPeta(){
  var btn=document.getElementById('bDl'),cfg=getQlCfg(ql),b=map.getBounds(),urls=[],layerUrl=(sat?URL_STR:URL_HYB)+cfg.sc;
  for(var z=cfg.zMin;z<=cfg.zMax;z++){var nw=map.project(b.getNorthWest(),z).divideBy(256).floor(),se=map.project(b.getSouthEast(),z).divideBy(256).floor();for(var x=nw.x;x<=se.x;x++)for(var y=nw.y;y<=se.y;y++)urls.push(layerUrl.replace('{x}',x).replace('{y}',y).replace('{z}',z));}
  if(urls.length>600){alert('Area terlalu luas ('+urls.length+' tile). Zoom in peta dulu!');return;}
  var doneCount=0;for(var u of urls){try{var r=await fetch(u);if(r.ok){var bl=await r.blob();putTileDB(u,bl);}}catch(e){}doneCount++;btn.innerText='⏳ '+ql.toUpperCase()+' '+Math.round((doneCount/urls.length)*100)+'%';}
  btn.innerText='✅ '+ql.toUpperCase()+' Tersimpan';setTimeout(()=>{btn.innerText='📥 Unduh Peta Area Ini';},3000);
}

function updDist(){if(!ok||!myLa)return;var R=6371e3,p1=myLa*Math.PI/180,p2=la*Math.PI/180,dp=(la-myLa)*Math.PI/180,dl=(ln-myLn)*Math.PI/180,x=Math.sin(dp/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2,d=R*2*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));var tx=d>1000?(d/1000).toFixed(2)+' km':Math.round(d)+' m';document.getElementById('hD').innerText=tx;document.getElementById('vDst').innerText=tx;}
function updUI(d,src){la=d.lat;ln=d.lng;if(mk)mk.setLatLng([la,ln]);if(poly)poly.addLatLng([la,ln]);if(map&&(!ok||fol))map.setView([la,ln],ok?map.getZoom():17);ok=1;updDist();var ag=Math.floor((Date.now()-d.time)/1000);document.getElementById('st').innerText=ag<30?'🟢 '+src:'🟡 '+src+' ('+ag+'d)';document.getElementById('vSrc').innerText=src;document.getElementById('hS').innerText=d.speed;document.getElementById('hB').innerText=d.bat;document.getElementById('vLL').innerText=la.toFixed(5)+','+ln.toFixed(5);document.getElementById('vSp').innerText=d.speed+' km/j';document.getElementById('vBt').innerText=d.bat+'%';}
if(navigator.geolocation)navigator.geolocation.watchPosition(p=>{myLa=p.coords.latitude;myLn=p.coords.longitude;updDist();});
setInterval(async()=>{if(md==='sms')return;try{var u=(md==='hotspot')?'http://'+hip+':8080':(db?db+'/devices/'+cid+'.json':'');if(!u)return;var r=await fetch(u);var d=await r.json();if(d&&d.lat)updUI(d,md==='hotspot'?'Hotspot':'Online');}catch(e){if(md==='hybrid'){try{var r2=await fetch('http://'+hip+':8080');var d2=await r2.json();if(d2&&d2.lat)updUI(d2,'Hotspot');}catch(e2){}}},2000);
