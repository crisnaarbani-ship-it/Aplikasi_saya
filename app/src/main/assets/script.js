setTimeout(function() {
  var sp = document.getElementById("splash");
  if (sp) { sp.style.opacity = "0"; setTimeout(function() { sp.style.display = "none"; }, 500); }
}, 1200);
var gHost = String.fromCharCode(109,116,49,46,103,111,111,103,108,101,46,99,111,109);
var URL_HYB = "https://" + gHost + "/vt/lyrs=y&x={x}&y={y}&z={z}";
var URL_STR = "https://" + gHost + "/vt/lyrs=m&x={x}&y={y}&z={z}";

var db = localStorage.getItem('db') || '';
var rawIds = localStorage.getItem('cid') || 'unit_01';
var unitList = rawIds.split(',').map(function(s){ return s.trim(); }).filter(Boolean);
var cid = unitList[0] || 'unit_01';
var md = localStorage.getItem('md') || 'hybrid';
var hip = localStorage.getItem('hip') || '192.168.43.1';
var ph = localStorage.getItem('ph') || '';
var ql = localStorage.getItem('ql') || 'med';
var geoRad = parseInt(localStorage.getItem('geoRad') || '200');
var maxSpd = parseInt(localStorage.getItem('maxSpd') || '60');

var fol = 1, trl = 1, sat = 0, geoOn = 0, playing = 0;
var la = -2.5, ln = 112.5, myLa = 0, myLn = 0, ok = 0, myInit = false;
var sL = null, stL = null, idb = null, tempLatLng = null, delPinIdx = -1, geoCircle = null, geoCenter = null;
var unitMarkers = {};

document.getElementById('iDb').value = db;
document.getElementById('iId').value = rawIds;
document.getElementById('iMd').value = md;
document.getElementById('iIp').value = hip;
document.getElementById('iPh').value = ph;
document.getElementById('iQl').value = ql;
document.getElementById('iGeoR').value = geoRad;
document.getElementById('iMaxS').value = maxSpd;

function isiDropdownUnit() {
  var sel = document.getElementById('selUnit');
  sel.innerHTML = '';
  unitList.forEach(function(u) {
    var opt = document.createElement('option');
    opt.value = u; opt.innerText = 'Unit: ' + u;
    if (u === cid) opt.selected = true;
    sel.appendChild(opt);
  });
}
isiDropdownUnit();

function gantiUnitAktif(u) {
  cid = u; ok = 0; poly.setLatLngs([]);
  if (unitMarkers[cid]) map.setView(unitMarkers[cid].getLatLng(), 17);
}

function bunyiAlert() {
  try {
    var ctx = new (window.AudioContext || window.webkitAudioContext)();
    var osc = ctx.createOscillator();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.25);
  } catch(e) {}
}

function tP(id) {
  var el = document.getElementById(id), v = el.style.display === 'block';
  document.getElementById('pTools').style.display = 'none';
  document.getElementById('pSet').style.display = 'none';
  el.style.display = v ? 'none' : 'block';
}
function panelTerbuka() { return document.getElementById('pTools').style.display === 'block' || document.getElementById('pSet').style.display === 'block'; }
function tFol() { fol = !fol; document.getElementById('bF').classList.toggle('act', fol); if (fol && ok) map.setView([la, ln], 17); }
function tTrl() { trl = !trl; document.getElementById('bT').classList.toggle('act', trl); if (trl) poly.addTo(map); else map.removeLayer(poly); }
function hapusRute() { poly.setLatLngs([]); }
function swL() { sat = !sat; if (sat) { map.removeLayer(sL); stL.addTo(map); } else { map.removeLayer(stL); sL.addTo(map); } }

function tGeo() {
  geoOn = !geoOn;
  var btn = document.getElementById('bGeo');
  btn.classList.toggle('act', geoOn);
  if (geoOn) {
    geoCenter = ok ? [la, ln] : (myLa ? [myLa, myLn] : [map.getCenter().lat, map.getCenter().lng]);
    if (geoCircle) map.removeLayer(geoCircle);
    geoCircle = L.circle(geoCenter, {radius: geoRad, color: '#f59e0b', fillColor: '#f59e0b', fillOpacity: 0.12, dashArray: '6,6'}).addTo(map);
    document.getElementById('vGeo').innerText = 'Aktif (' + geoRad + 'm)';
  } else {
    if (geoCircle) map.removeLayer(geoCircle);
    document.getElementById('vGeo').innerText = 'Nonaktif';
    document.getElementById('hud').classList.remove('alert-bar');
  }
}

function simpanSet() {
  ql = document.getElementById('iQl').value;
  db = document.getElementById('iDb').value.trim().replace(/\/$/, '');
  rawIds = document.getElementById('iId').value.trim() || 'unit_01';
  unitList = rawIds.split(',').map(function(s){ return s.trim(); }).filter(Boolean);
  if (unitList.indexOf(cid) === -1) cid = unitList[0];
  geoRad = parseInt(document.getElementById('iGeoR').value) || 200;
  maxSpd = parseInt(document.getElementById('iMaxS').value) || 60;
  md = document.getElementById('iMd').value;
  hip = document.getElementById('iIp').value.trim();
  ph = document.getElementById('iPh').value.trim();
  localStorage.setItem('ql', ql); localStorage.setItem('db', db); localStorage.setItem('cid', rawIds);
  localStorage.setItem('geoRad', geoRad); localStorage.setItem('maxSpd', maxSpd);
  localStorage.setItem('md', md); localStorage.setItem('hip', hip); localStorage.setItem('ph', ph);
  isiDropdownUnit(); buildLayers(); hapusRute(); tP('pSet');
  if (geoOn) { geoOn = 0; tGeo(); }
  if (window.AndroidApp) AndroidApp.saveCfg(cid, md, hip, ph);
}
function kirimSms() { if (ph && window.AndroidApp) AndroidApp.reqSms(ph); else tP('pSet'); }
function bukaGmaps() { if (ok && window.AndroidApp) AndroidApp.gmaps(la, ln); }
function getQlCfg(q) {
  if (q === 'low') return {sc: '&scale=1', zMin: 11, zMax: 14, maxZ: 16, ret: false};
  if (q === 'hd')  return {sc: '&scale=2', zMin: 13, zMax: 17, maxZ: 20, ret: true};
  if (q === 'uhd') return {sc: '&scale=2', zMin: 14, zMax: 18, maxZ: 22, ret: true};
  return {sc: '&scale=1', zMin: 12, zMax: 16, maxZ: 18, ret: false};
}
try {
  var reqDB = indexedDB.open('MapTilesDB', 1);
  reqDB.onupgradeneeded = function(e) { e.target.result.createObjectStore('tiles'); };
  reqDB.onsuccess = function(e) { idb = e.target.result; };
} catch(e) {}
function getTileDB(u) {
  return new Promise(function(res) {
    if (!idb) return res(null);
    try { var r = idb.transaction('tiles', 'readonly').objectStore('tiles').get(u); r.onsuccess = function() { res(r.result || null); }; r.onerror = function() { res(null); }; } catch(e) { res(null); }
  });
}
function putTileDB(u, b) { if (!idb) return; try { idb.transaction('tiles', 'readwrite').objectStore('tiles').put(b, u); } catch(e) {} }

var map = L.map('map', {zoomControl: false, attributionControl: false}).setView([la, ln], 5);

function buildLayers() {
  if (sL && map.hasLayer(sL)) map.removeLayer(sL);
  if (stL && map.hasLayer(stL)) map.removeLayer(stL);
  var c = getQlCfg(ql);
  var OffTile = L.TileLayer.extend({
    createTile: function(coords, done) {
      var img = document.createElement('img'), u = this.getTileUrl(coords);
      getTileDB(u).then(function(blob) {
        if (blob) { img.src = URL.createObjectURL(blob); done(null, img); }
        else { fetch(u).then(function(r) { return r.blob(); }).then(function(b) { putTileDB(u, b); img.src = URL.createObjectURL(b); done(null, img); }).catch(function() { img.src = u; done(null, img); }); }
      });
      return img;
    }
  });
  sL = new OffTile(URL_HYB + c.sc, {maxZoom: c.maxZ, maxNativeZoom: 20, detectRetina: c.ret});
  stL = new OffTile(URL_STR + c.sc, {maxZoom: c.maxZ, maxNativeZoom: 20, detectRetina: c.ret});
  (sat ? stL : sL).addTo(map);
}
buildLayers();

function buatIkonPanah(deg, warna, d.sos === 1) {
  return L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: '<div style="width:28px;height:28px;transform:rotate(' + deg + 'deg);display:flex;align-items:center;justify-content:center;"><svg width="26" height="26" viewBox="0 0 24 24" fill="' + warna + '" stroke="#ffffff" stroke-width="2"><polygon points="12 2 19 21 12 17 5 21 12 2"/></svg></div>'
  });
}

var poly = L.polyline([], {color: '#38bdf8', weight: 4}).addTo(map);
var myIcon = L.divIcon({className: 'pulse-dot', iconSize: [16, 16], iconAnchor: [8, 8]});
var myMk = L.marker([0, 0], {icon: myIcon});
var myAcc = L.circle([0, 0], {radius: 20, color: '#1a73e8', weight: 1, fillOpacity: 0.15});

function setMyPos(lat, lng, acc) {
  myLa = lat; myLn = lng;
  myMk.setLatLng([lat, lng]).addTo(map);
  myAcc.setLatLng([lat, lng]).setRadius(acc || 15).addTo(map);
  if (!myInit && !ok) { map.setView([lat, lng], 16); myInit = true; }
  updDist();
}
function keLokasiSaya() { if (myLa && myLn) { fol = 0; document.getElementById('bF').classList.remove('act'); map.setView([myLa, myLn], 17); tP('pTools'); } }
var pins = JSON.parse(localStorage.getItem('myPins') || '[]');
var pinLayer = L.layerGroup().addTo(map);
function rPins() {
  pinLayer.clearLayers();
  pins.forEach(function(p, i) {
    var m = L.circleMarker([p.lat, p.lng], {radius: 6, color: '#f59e0b', fillColor: '#fbbf24', fillOpacity: 1}).addTo(pinLayer);
    m.bindTooltip(p.name, {permanent: true, direction: 'top', offset: [0, -5]}).openTooltip();
    m.on('click', function(ev) {
      L.DomEvent.stopPropagation(ev); delPinIdx = i; tempLatLng = null;
      document.getElementById('mTitle').innerText = 'Hapus Label "' + p.name + '"?';
      document.getElementById('mInput').style.display = 'none'; document.getElementById('mOkBtn').innerText = 'Hapus';
      document.getElementById('pinModal').style.display = 'flex';
    });
  });
}
rPins();

map.on('click', function(e) {
  if (panelTerbuka()) { document.getElementById('pTools').style.display = 'none'; document.getElementById('pSet').style.display = 'none'; return; }
  tempLatLng = e.latlng; delPinIdx = -1;
  document.getElementById('mTitle').innerText = 'Beri Nama Tempat Ini';
  document.getElementById('mInput').style.display = 'block'; document.getElementById('mInput').value = '';
  document.getElementById('mOkBtn').innerText = 'Simpan'; document.getElementById('pinModal').style.display = 'flex';
});
function tutupModal() { document.getElementById('pinModal').style.display = 'none'; }
function simpanPin() {
  if (delPinIdx >= 0) { pins.splice(delPinIdx, 1); localStorage.setItem('myPins', JSON.stringify(pins)); rPins(); }
  else if (tempLatLng) { var nm = document.getElementById('mInput').value.trim(); if (nm) { pins.push({lat: tempLatLng.lat, lng: tempLatLng.lng, name: nm}); localStorage.setItem('myPins', JSON.stringify(pins)); rPins(); } }
  tutupModal();
}

async function mulaiPlayback() {
  var btn = document.getElementById('bPlay');
  if (playing) { playing = 0; btn.innerText = '▶️ Putar Riwayat'; btn.classList.remove('red'); return; }
  if (!db) { alert('Isi URL Firebase di Setting dulu'); return; }
  btn.innerText = '⏳ Memuat...';
  try {
    var r = await fetch(db + '/history/' + cid + '.json');
    var obj = await r.json();
    if (!obj) { alert('Belum ada riwayat perjalanan tersimpan'); btn.innerText = '▶️ Putar Riwayat'; return; }
    var pts = Object.values(obj).filter(function(x){ return x && x.lat; });
    if (pts.length < 2) { alert('Titik riwayat terlalu sedikit'); btn.innerText = '▶️ Putar Riwayat'; return; }
    playing = 1; fol = 0; hapusRute(); tP('pTools');
    btn.innerText = '⏹️ Stop Putar'; btn.classList.add('red');
    for (var i = 0; i < pts.length; i++) {
      if (!playing) break;
      updUnitMarker(cid, pts[i], 'Playback (' + (i+1) + '/' + pts.length + ')', true);
      map.setView([pts[i].lat, pts[i].lng], 17);
      await new Promise(function(res){ setTimeout(res, 600); });
    }
    playing = 0; btn.innerText = '▶️ Putar Riwayat'; btn.classList.remove('red');
  } catch(e) { btn.innerText = '▶️ Putar Riwayat'; }
}

async function unduhPeta() {
  var btn = document.getElementById('bDl'), cfg = getQlCfg(ql), b = map.getBounds(), urls = [], layerUrl = (sat ? URL_STR : URL_HYB) + cfg.sc;
  for (var z = cfg.zMin; z <= cfg.zMax; z++) {
    var nw = map.project(b.getNorthWest(), z).divideBy(256).floor(), se = map.project(b.getSouthEast(), z).divideBy(256).floor();
    for (var x = nw.x; x <= se.x; x++) for (var y = nw.y; y <= se.y; y++) urls.push(layerUrl.replace('{x}', x).replace('{y}', y).replace('{z}', z));
  }
  if (urls.length > 600) { btn.innerText = '⚠️ Area Terlalu Luas, Zoom In!'; setTimeout(function(){btn.innerText='📥 Unduh Peta Area Ini';},2500); return; }
  var doneCount = 0;
  for (var u of urls) {
    try { var r = await fetch(u); if (r.ok) { var bl = await r.blob(); putTileDB(u, bl); } } catch(e) {}
    doneCount++; btn.innerText = '⏳ ' + doneCount + '/' + urls.length + ' (' + Math.round((doneCount / urls.length) * 100) + '%)';
  }
  btn.innerText = '✅ Peta ' + ql.toUpperCase() + ' Tersimpan';
  setTimeout(function() { btn.innerText = '📥 Unduh Peta Area Ini'; }, 3000);
}
function hitungJarak(lat1, lon1, lat2, lon2) {
  var R = 6371e3, p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180, dp = (lat2 - lat1) * Math.PI / 180, dl = (lon2 - lon1) * Math.PI / 180;
  var x = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function hitungArah(lat1, lon1, lat2, lon2) {
  var p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180, dl = (lon2 - lon1) * Math.PI / 180;
  var y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
}
function updDist() {
  if (!ok || !myLa) return;
  var d = hitungJarak(myLa, myLn, la, ln);
  var tx = d > 1000 ? (d / 1000).toFixed(2) + ' km' : Math.round(d) + ' m';
  document.getElementById('hD').innerText = tx; document.getElementById('vDst').innerText = tx;
}
function updUnitMarker(uId, d, src, isMain) {
  var warna = (uId === cid) ? '#ef4444' : '#f59e0b';
  var deg = 0;
  if (unitMarkers[uId]) {
    var oldLL = unitMarkers[uId].getLatLng();
    if (hitungJarak(oldLL.lat, oldLL.lng, d.lat, d.lng) > 1.5) deg = hitungArah(oldLL.lat, oldLL.lng, d.lat, d.lng);
    unitMarkers[uId].setLatLng([d.lat, d.lng]).setIcon(buatIkonPanah(deg, warna, d.sos === 1));
  } else {
    unitMarkers[uId] = L.marker([d.lat, d.lng], {icon: buatIkonPanah(0, warna, d.sos === 1)}).addTo(map);
    unitMarkers[uId].bindTooltip(uId, {permanent: true, direction: 'bottom', offset: [0, 8]});
  }
  if (!isMain) return;
  la = d.lat; ln = d.lng; poly.addLatLng([la, ln]);
  if (!ok || fol) map.setView([la, ln], ok ? map.getZoom() : 17);
  ok = 1; updDist();
  var ag = Math.floor((Date.now() - d.time) / 1000);
  var dot = document.getElementById('sDot');
  dot.className = ag < 30 ? 'dot on' : 'dot';
  document.getElementById('st').innerText = ag < 30 ? src : src + ' (' + ag + 'd)';
  document.getElementById('vSrc').innerText = src;
  document.getElementById('hS').innerText = d.speed;
  document.getElementById('hB').innerText = d.bat;
  document.getElementById('vLL').innerText = la.toFixed(5) + ',' + ln.toFixed(5);
  document.getElementById('vSp').innerText = d.speed + ' km/j (' + deg + '°)';
  document.getElementById('vBt').innerText = d.bat + '%';

  var hud = document.getElementById('hud');
  var alarm = false;
  if (d.speed > maxSpd || d.sos === 1) alarm = true;
  if (d.sos === 1) document.getElementById('st').innerText = '🚨 SOS DARURAT!';
  if (geoOn && geoCenter) {
    var distGeo = hitungJarak(geoCenter[0], geoCenter[1], la, ln);
    var keluar = distGeo > geoRad;
    document.getElementById('vGeo').innerText = keluar ? '⚠️ KELUAR (' + Math.round(distGeo) + 'm)' : '✅ Aman (' + Math.round(distGeo) + 'm)';
    if (keluar) alarm = true;
  }
  if (alarm) { hud.classList.add('alert-bar'); bunyiAlert(); } else { hud.classList.remove('alert-bar'); }
}
function onSmsLoc(a, b, s, bt, isSos) { updUnitMarker(cid, {lat: a, lng: b, speed: s, bat: bt, sos: isSos || 0, time: Date.now()}, isSos ? 'SOS SMS' : 'SMS', true); }
if (navigator.geolocation) { navigator.geolocation.watchPosition(function(p) { setMyPos(p.coords.latitude, p.coords.longitude, p.coords.accuracy); }, function(){}, {enableHighAccuracy: true, maximumAge: 1000}); }
setInterval(async function() {
  if (md === 'sms' || playing) return;
  if (md === 'hotspot') {
    try { var r = await fetch('http://' + hip + ':8080'); var d = await r.json(); if (d && d.lat) updUnitMarker(cid, d, 'Hotspot', true); } catch(e) {}
    return;
  }
  if (!db) return;
  for (var u of unitList) {
    try {
      var r = await fetch(db + '/devices/' + u + '.json');
      var d = await r.json();
      if (d && d.lat) updUnitMarker(u, d, 'Online', u === cid);
    } catch(e) {
      if (md === 'hybrid' && u === cid) {
        try { var r2 = await fetch('http://' + hip + ':8080'); var d2 = await r2.json(); if (d2 && d2.lat) updUnitMarker(cid, d2, 'Hotspot', true); } catch(e2) {}
      }
    }
  }
}, 2000);
setTimeout(function() {
  var sp = document.getElementById('splash');
  if (sp) { sp.style.opacity = '0'; setTimeout(function() { sp.style.display = 'none'; }, 600); }
}, 1400);

// Override pembaca data agar otomatis pakai Server Bawaan Gratis jika URL Firebase kosong/bukan firebase
setInterval(async function() {
  if (md === 'sms' || playing || md === 'hotspot') return;
  if (db && db.indexOf('firebase') !== -1) return;
  for (var u of unitList) {
    try {
      var r = await fetch('https://ntfy.sh_' + u + '/json?poll=1&since=30s');
      var txt = await r.text();
      var lines = txt.trim().split('\n');
      for (var i = lines.length - 1; i >= 0; i--) {
        if (!lines[i]) continue;
        var wrapper = JSON.parse(lines[i]);
        if (wrapper && wrapper.message) {
          var d = JSON.parse(wrapper.message);
          if (d && d.lat) { updUnitMarker(u, d, 'Cloud Auto', u === cid); break; }
        }
      }
    } catch(e) {}
  }
}, 2000);


setInterval(async function() {
  if (md === 'sms' || playing || md === 'hotspot') return;
  var rawLink = (db || 'lokasi-terkini').toLowerCase().trim();
  var cleanRoom = rawLink.replace(/[^a-z0-9]/g, '') || 'defaultgps';
  var rHost = String.fromCharCode(110,116,102,121,46,115,104);
  for (var u of unitList) {
    try {
      var r = await fetch('https://' + rHost + '/' + cleanRoom + '_' + u + '/json?poll=1&since=60s');
      var txt = await r.text();
      var lines = txt.trim().split('\n');
      for (var i = lines.length - 1; i >= 0; i--) {
        if (!lines[i]) continue;
        var wrap = JSON.parse(lines[i]);
        if (wrap && wrap.message) {
          var d = JSON.parse(wrap.message);
          if (d && d.lat) { updUnitMarker(u, d, 'Online', u === cid); break; }
        }
      }
    } catch(e) {}
  }
}, 2000);

setTimeout(function() {
  var sp = document.getElementById('splash');
  if (sp) { sp.style.opacity = '0'; setTimeout(function() { sp.style.display = 'none'; }, 500); }
}, 1000);
function getQlCfg(q) {
  if (q === 'low') return {sc: '&scale=1', zMin: 11, zMax: 14, maxZ: 16, ret: false};
  if (q === 'hd')  return {sc: '&scale=2', zMin: 13, zMax: 17, maxZ: 20, ret: true};
  if (q === 'uhd') return {sc: '&scale=2', zMin: 14, zMax: 18, maxZ: 22, ret: true};
  return {sc: '&scale=1', zMin: 12, zMax: 16, maxZ: 18, ret: false};
}
try {
  var reqDB = indexedDB.open('MapTilesDB', 1);
  reqDB.onupgradeneeded = function(e) { e.target.result.createObjectStore('tiles'); };
  reqDB.onsuccess = function(e) { idb = e.target.result; };
} catch(e) {}
function getTileDB(u) {
  return new Promise(function(res) {
    if (!idb) return res(null);
    try { var r = idb.transaction('tiles', 'readonly').objectStore('tiles').get(u); r.onsuccess = function() { res(r.result || null); }; r.onerror = function() { res(null); }; } catch(e) { res(null); }
  });
}
function putTileDB(u, b) { if (!idb) return; try { idb.transaction('tiles', 'readwrite').objectStore('tiles').put(b, u); } catch(e) {} }

var map = L.map('map', {zoomControl: false, attributionControl: false}).setView([la, ln], 5);

function buildLayers() {
  if (sL && map.hasLayer(sL)) map.removeLayer(sL);
  if (stL && map.hasLayer(stL)) map.removeLayer(stL);
  var c = getQlCfg(ql);
  var OffTile = L.TileLayer.extend({
    createTile: function(coords, done) {
      var img = document.createElement('img'), u = this.getTileUrl(coords);
      getTileDB(u).then(function(blob) {
        if (blob) { img.src = URL.createObjectURL(blob); done(null, img); }
        else { fetch(u).then(function(r) { return r.blob(); }).then(function(b) { putTileDB(u, b); img.src = URL.createObjectURL(b); done(null, img); }).catch(function() { img.src = u; done(null, img); }); }
      });
      return img;
    }
  });
  sL = new OffTile(URL_HYB + c.sc, {maxZoom: c.maxZ, maxNativeZoom: 20, detectRetina: c.ret});
  stL = new OffTile(URL_STR + c.sc, {maxZoom: c.maxZ, maxNativeZoom: 20, detectRetina: c.ret});
  (sat ? stL : sL).addTo(map);
}
buildLayers();

function buatIkonPanah(deg, warna, isSos) {
  var wave = isSos ? '<div class="sos-wave" style="position:absolute;inset:0"></div>' : '';
  var col = isSos ? '#dc2626' : warna;
  return L.divIcon({
    className: '',
    iconSize: L.point(28, 28),
    iconAnchor: L.point(14, 14),
    html: '<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">' + wave + '<div style="z-index:2;transform:rotate(' + deg + 'deg);display:flex;"><svg width="26" height="26" viewBox="0 0 24 24" fill="' + col + '" stroke="#ffffff" stroke-width="2"><polygon points="12 2 19 21 12 17 5 21 12 2"/></svg></div></div>'
  });
}

var poly = L.polyline([], {color: '#38bdf8', weight: 4}).addTo(map);
var myIcon = L.divIcon({className: 'pulse-dot', iconSize: L.point(16, 16), iconAnchor: L.point(8, 8)});
var myMk = L.marker([0, 0], {icon: myIcon});
var myAcc = L.circle([0, 0], {radius: 20, color: '#1a73e8', weight: 1, fillOpacity: 0.15});

function setMyPos(lat, lng, acc) {
  myLa = lat; myLn = lng;
  myMk.setLatLng([lat, lng]).addTo(map);
  myAcc.setLatLng([lat, lng]).setRadius(acc || 15).addTo(map);
  if (!myInit && !ok) { map.setView([lat, lng], 16); myInit = true; }
  updDist();
}
function keLokasiSaya() { if (myLa && myLn) { fol = 0; document.getElementById('bF').classList.remove('act'); map.setView([myLa, myLn], 17); tP('pTools'); } }
var pins = JSON.parse(localStorage.getItem('myPins') || '[]');
var pinLayer = L.layerGroup().addTo(map);
function rPins() {
  pinLayer.clearLayers();
  pins.forEach(function(p, i) {
    var m = L.circleMarker([p.lat, p.lng], {radius: 6, color: '#f59e0b', fillColor: '#fbbf24', fillOpacity: 1}).addTo(pinLayer);
    m.bindTooltip(p.name, {permanent: true, direction: 'top', offset: L.point(0, -5)}).openTooltip();
    m.on('click', function(ev) {
      L.DomEvent.stopPropagation(ev); delPinIdx = i; tempLatLng = null;
      document.getElementById('mTitle').innerText = 'Hapus Label "' + p.name + '"?';
      document.getElementById('mInput').style.display = 'none'; document.getElementById('mOkBtn').innerText = 'Hapus';
      document.getElementById('pinModal').style.display = 'flex';
    });
  });
}
rPins();

map.on('click', function(e) {
  if (panelTerbuka()) { document.getElementById('pTools').style.display = 'none'; document.getElementById('pSet').style.display = 'none'; return; }
  tempLatLng = e.latlng; delPinIdx = -1;
  document.getElementById('mTitle').innerText = 'Beri Nama Tempat Ini';
  document.getElementById('mInput').style.display = 'block'; document.getElementById('mInput').value = '';
  document.getElementById('mOkBtn').innerText = 'Simpan'; document.getElementById('pinModal').style.display = 'flex';
});
function tutupModal() { document.getElementById('pinModal').style.display = 'none'; }
function simpanPin() {
  if (delPinIdx >= 0) { pins.splice(delPinIdx, 1); localStorage.setItem('myPins', JSON.stringify(pins)); rPins(); }
  else if (tempLatLng) { var nm = document.getElementById('mInput').value.trim(); if (nm) { pins.push({lat: tempLatLng.lat, lng: tempLatLng.lng, name: nm}); localStorage.setItem('myPins', JSON.stringify(pins)); rPins(); } }
  tutupModal();
}

async function unduhPeta() {
  var btn = document.getElementById('bDl'), cfg = getQlCfg(ql), b = map.getBounds(), urls = [], layerUrl = (sat ? URL_STR : URL_HYB) + cfg.sc;
  for (var z = cfg.zMin; z <= cfg.zMax; z++) {
    var nw = map.project(b.getNorthWest(), z).divideBy(256).floor(), se = map.project(b.getSouthEast(), z).divideBy(256).floor();
    for (var x = nw.x; x <= se.x; x++) for (var y = nw.y; y <= se.y; y++) urls.push(layerUrl.replace('{x}', x).replace('{y}', y).replace('{z}', z));
  }
  if (urls.length > 600) { btn.innerText = '⚠️ Area Terlalu Luas, Zoom In!'; setTimeout(function(){btn.innerText='📥 Unduh Peta Area Ini';},2500); return; }
  var doneCount = 0;
  for (var u of urls) {
    try { var r = await fetch(u); if (r.ok) { var bl = await r.blob(); putTileDB(u, bl); } } catch(e) {}
    doneCount++; btn.innerText = '⏳ ' + doneCount + '/' + urls.length + ' (' + Math.round((doneCount / urls.length) * 100) + '%)';
  }
  btn.innerText = '✅ Peta ' + ql.toUpperCase() + ' Tersimpan';
  setTimeout(function() { btn.innerText = '📥 Unduh Peta Area Ini'; }, 3000);
}

function mulaiPlayback() { alert('Mode Playback siap saat memakai server riwayat.'); }
function hitungJarak(lat1, lon1, lat2, lon2) {
  var R = 6371e3, p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180, dp = (lat2 - lat1) * Math.PI / 180, dl = (lon2 - lon1) * Math.PI / 180;
  var x = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
function hitungArah(lat1, lon1, lat2, lon2) {
  var p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180, dl = (lon2 - lon1) * Math.PI / 180;
  var y = Math.sin(dl) * Math.cos(p2), x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360);
}
function updDist() {
  if (!ok || !myLa) return;
  var d = hitungJarak(myLa, myLn, la, ln);
  var tx = d > 1000 ? (d / 1000).toFixed(2) + ' km' : Math.round(d) + ' m';
  document.getElementById('hD').innerText = tx; document.getElementById('vDst').innerText = tx;
}

function updUnitMarker(uId, d, src, isMain) {
  var warna = (uId === cid) ? '#ef4444' : '#f59e0b';
  var deg = 0;
  var isSos = (d.sos === 1);
  if (unitMarkers[uId]) {
    var oldLL = unitMarkers[uId].getLatLng();
    if (hitungJarak(oldLL.lat, oldLL.lng, d.lat, d.lng) > 1.5) deg = hitungArah(oldLL.lat, oldLL.lng, d.lat, d.lng);
    unitMarkers[uId].setLatLng([d.lat, d.lng]).setIcon(buatIkonPanah(deg, warna, isSos));
  } else {
    unitMarkers[uId] = L.marker([d.lat, d.lng], {icon: buatIkonPanah(0, warna, isSos)}).addTo(map);
    unitMarkers[uId].bindTooltip(uId, {permanent: true, direction: 'bottom', offset: L.point(0, 8)});
  }
  if (!isMain) return;
  la = d.lat; ln = d.lng; poly.addLatLng([la, ln]);
  if (!ok || fol) map.setView([la, ln], ok ? map.getZoom() : 17);
  ok = 1; updDist();
  var ag = Math.floor((Date.now() - d.time) / 1000);
  var dot = document.getElementById('sDot');
  dot.className = ag < 30 ? 'dot on' : 'dot';
  document.getElementById('st').innerText = isSos ? '🚨 SOS DARURAT!' : (ag < 30 ? src : src + ' (' + ag + 'd)');
  document.getElementById('vSrc').innerText = src;
  document.getElementById('hS').innerText = d.speed;
  document.getElementById('hB').innerText = d.bat;
  document.getElementById('vLL').innerText = la.toFixed(5) + ',' + ln.toFixed(5);
  document.getElementById('vSp').innerText = d.speed + ' km/j (' + deg + '°)';
  document.getElementById('vBt').innerText = d.bat + '%';

  var hud = document.getElementById('hud');
  var alarm = isSos || (d.speed > maxSpd);
  if (geoOn && geoCenter) {
    var distGeo = hitungJarak(geoCenter[0], geoCenter[1], la, ln);
    var keluar = distGeo > geoRad;
    document.getElementById('vGeo').innerText = keluar ? '⚠️ KELUAR (' + Math.round(distGeo) + 'm)' : '✅ Aman (' + Math.round(distGeo) + 'm)';
    if (keluar) alarm = true;
  }
  if (alarm) { hud.classList.add('alert-bar'); bunyiAlert(); } else { hud.classList.remove('alert-bar'); }
}

function onSmsLoc(a, b, s, bt, isSos) { updUnitMarker(cid, {lat: a, lng: b, speed: s, bat: bt, sos: isSos || 0, time: Date.now()}, isSos ? 'SOS SMS' : 'SMS', true); }
if (navigator.geolocation) { navigator.geolocation.watchPosition(function(p) { setMyPos(p.coords.latitude, p.coords.longitude, p.coords.accuracy); }, function(){}, {enableHighAccuracy: true, maximumAge: 1000}); }

setInterval(async function() {
  if (md === 'sms' || playing) return;
  if (md === 'hotspot') {
    try { var r = await fetch('http://' + hip + ':8080'); var d = await r.json(); if (d && d.lat) updUnitMarker(cid, d, 'Hotspot', true); } catch(e) {}
    return;
  }
  var rawLink = (db || 'lokasi-terkini').toLowerCase().trim();
  var cleanRoom = rawLink.replace(/[^a-z0-9]/g, '') || 'defaultgps';
  var rHost = String.fromCharCode(110,116,102,121,46,115,104);
  for (var u of unitList) {
    try {
      var r = await fetch('https://' + rHost + '/' + cleanRoom + '_' + u + '/json?poll=1&since=60s');
      var txt = await r.text();
      var lines = txt.trim().split('\n');
      for (var i = lines.length - 1; i >= 0; i--) {
        if (!lines[i]) continue;
        var wrap = JSON.parse(lines[i]);
        if (wrap && wrap.message) {
          var d = JSON.parse(wrap.message);
          if (d && d.lat) { updUnitMarker(u, d, 'Online', u === cid); break; }
        }
      }
    } catch(e) {
      if (md === 'hybrid' && u === cid) {
        try { var r2 = await fetch('http://' + hip + ':8080'); var d2 = await r2.json(); if (d2 && d2.lat) updUnitMarker(cid, d2, 'Hotspot', true); } catch(e2) {}
      }
    }
  }
}, 2000);
