// 경기 버스 도착 정보: 정류소 검색 + 지도 + 즐겨찾기(정류소·버스) + 실시간 도착
// API 키는 웹 서버(backend/app/routers/practice.py)가 환경 변수에서 읽어 붙이므로 이 파일에는 키가 없습니다.

const REFRESH_SEC = 30;
const FAV_KEY = 'gbus.favorites';      // 즐겨찾기 정류소 [{ id, name }]
const FAV_BUS_KEY = 'gbus.favBuses';   // 즐겨찾기 버스 [{ stationId, routeId, staOrder, routeName, routeTypeCd }]
const DIR_KEY = 'gbus.directions';    // 정류소 진행 방향 캐시 { stationId: { next, time } }
const DIR_TTL = 7 * 24 * 60 * 60 * 1000; // 방향은 거의 안 바뀌므로 7일 동안 기억
const MAX_DIR_LOOKUPS = 10;           // 검색 결과에서 방향을 확인할 최대 정류소 수
const MAX_RESULTS = 30;     // 검색 결과 최대 개수
const MARKER_ZOOM = 15;    // 이 배율 이상일 때 정류소 표시
const MAX_MARKERS = 400;   // 화면에 한 번에 그릴 최대 정류소 수
const DEFAULT_VIEW = [[37.2636, 127.0286], 11]; // 수원 부근

const $ = (id) => document.getElementById(id);
const el = {
  homeLink: $('homeLink'),
  searchForm: $('searchForm'),
  searchInput: $('searchInput'),
  results: $('searchResults'),
  mapToggle: $('mapToggle'),
  mapSection: $('mapSection'),
  mapHint: $('mapHint'),
  favList: $('favList'),
  favEmpty: $('favEmpty'),
  home: $('home'),
  homeUpdated: $('homeUpdated'),
  homeMessage: $('homeMessage'),
  homeRefreshBtn: $('homeRefreshBtn'),
  favBusList: $('favBusList'),
  board: $('board'),
  backBtn: $('backBtn'),
  stationName: $('stationName'),
  stationInfo: $('stationInfo'),
  starBtn: $('starBtn'),
  updatedAt: $('updatedAt'),
  refreshBtn: $('refreshBtn'),
  message: $('message'),
  list: $('arrivalList'),
  dialog: $('favDialog'),
  dialogTitle: $('favDialogTitle'),
  favForm: $('favForm'),
  favName: $('favNameInput'),
  favDelete: $('favDeleteBtn'),
  favDeleteNote: $('favDeleteNote'),
  favCancel: $('favCancelBtn'),
};

let view = 'home';       // 'home' = 즐겨찾기 버스, 'station' = 특정 정류소
let currentId = null;    // 열려 있는 정류소
let remain = REFRESH_SEC;
let timer = null;
let homeLoading = false;     // 홈과 정류소 화면은 따로 불러오므로 상태도 따로
let stationLoading = false;

/* ---------- 저장소 (실패해도 동작하도록 try/catch) ---------- */
function load(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 불가 환경(사생활 보호 모드 등)은 무시
  }
}

/* ---------- 정류소 데이터 (data/stations.json) ---------- */
let stations = [];             // { id, name, ars, lat, lng, type, key }
const stationById = new Map();

const normalize = (s) => s.replace(/\s+/g, '').toLowerCase();
const arsDigits = (ars) => ars.replace(/\D/g, '');

async function loadStations() {
  const res = await fetch('data/stations.json');
  if (!res.ok) throw new Error(res.status);
  const data = await res.json();
  stations = data.stations
    .filter(([, name]) => !name.startsWith('[사용금지]')) // 폐쇄된 정류소 제외
    .map(([id, name, ars, lat, lng, type]) => ({
      id, name, ars, lat, lng, type, key: normalize(name),
    }));
  for (const s of stations) {
    stationById.set(s.id, s);
    nameCount.set(s.name, (nameCount.get(s.name) || 0) + 1);
  }
}

/* ---------- 정류소 진행 방향 (다음 정류장) ---------- */
const nameCount = new Map();              // 같은 이름 정류소가 몇 개인지
const isDuplicateName = (s) => nameCount.get(s.name) > 1;
const dirCache = load(DIR_KEY, {});
const dirPending = new Map();
let dirUnavailable = false;               // 노선 API 를 쓸 수 없으면 더 묻지 않음

// 정류소 ID → "철산역" 같은 다음 정류장 이름 (모르면 null)
function getDirection(id) {
  const hit = dirCache[id];
  if (hit && hit.next && Date.now() - hit.time < DIR_TTL) return Promise.resolve(hit.next);
  if (dirUnavailable) return Promise.resolve(null);
  if (dirPending.has(id)) return dirPending.get(id);

  const p = fetch(`/api/practice/bus/direction?stationId=${encodeURIComponent(id)}`)
    .then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (res.status === 403) {
        dirUnavailable = true;
        console.warn('진행 방향 표시 불가:', data.error, '→ 공공데이터포털에서 경기도_버스노선조회 활용신청이 필요합니다.');
      }
      if (!res.ok || !data.next) return null;
      dirCache[id] = { next: data.next, time: Date.now() };
      save(DIR_KEY, dirCache);
      return data.next;
    })
    .catch(() => null)
    .finally(() => dirPending.delete(id));
  dirPending.set(id, p);
  return p;
}

// 요소에 "○○ 방면" 을 비동기로 채워 넣음
function fillDirection(target, id, { prefix = '', loadingText = '' } = {}) {
  target.textContent = loadingText;
  getDirection(id).then((next) => {
    if (!target.isConnected) return;
    target.textContent = next ? `${prefix}${next} 방면` : '';
  });
}

const stationLabel = (s) => [s.ars && `${arsDigits(s.ars) || s.ars}번`, s.type !== '미지정' && s.type]
  .filter(Boolean).join(' · ');

/* ---------- 즐겨찾기 (정류소, 버스) ---------- */
let favorites = load(FAV_KEY, []);
let favBuses = load(FAV_BUS_KEY, []);

const findFav = (id) => favorites.find((f) => f.id === id);
const stopName = (id) => findFav(id)?.name || stationById.get(id)?.name || `정류소 ${id}`;

// 같은 노선이 한 정류소를 두 번 지나는 경우(순환)도 구분하도록 staOrder 까지 비교
const busKey = (stationId, item) => `${stationId}:${item.routeId}:${item.staOrder ?? ''}`;
const favBusIndex = (stationId, item) =>
  favBuses.findIndex((b) => busKey(b.stationId, b) === busKey(stationId, item));

function toggleFavBus(stationId, item) {
  const i = favBusIndex(stationId, item);
  if (i >= 0) {
    favBuses.splice(i, 1);
  } else {
    favBuses.push({
      stationId,
      routeId: String(item.routeId),
      staOrder: item.staOrder ?? '',
      routeName: String(item.routeName ?? item.routeId),
      routeTypeCd: item.routeTypeCd,
      routeDestName: item.routeDestName || '',
    });
    // 버스를 즐겨찾기하면 그 정류소도 즐겨찾기에 자동 추가
    if (!findFav(stationId)) {
      favorites.push({ id: stationId, name: stationById.get(stationId)?.name || `정류소 ${stationId}` });
      save(FAV_KEY, favorites);
      renderFavorites();
      renderTitle();
    }
  }
  save(FAV_BUS_KEY, favBuses);
}

function renderFavorites() {
  el.favList.replaceChildren(
    ...favorites.map((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fav-chip' + (view === 'station' && f.id === currentId ? ' active' : '');
      b.textContent = f.name;
      b.addEventListener('click', () => openStation(f.id, { moveMap: true }));
      return b;
    })
  );
  el.favEmpty.hidden = favorites.length > 0;
}

function renderTitle() {
  if (!currentId) return;
  const fav = findFav(currentId);
  const s = stationById.get(currentId);
  el.starBtn.textContent = fav ? '★' : '☆';
  el.starBtn.setAttribute('aria-label', fav ? '즐겨찾기 편집' : '즐겨찾기 추가');
  el.stationName.textContent = stopName(currentId);
  // 즐겨찾기 이름을 따로 붙였으면 실제 정류소 이름을 아래에 표시
  el.stationInfo.textContent = [
    fav && s && fav.name !== s.name ? s.name : '',
    s ? stationLabel(s) : `ID ${currentId}`,
  ].filter(Boolean).join(' · ');
  const dir = document.createElement('span');
  dir.className = 'station-dir';
  el.stationInfo.append(dir);
  fillDirection(dir, currentId, { prefix: ' · ' });
}

function openFavDialog() {
  const fav = findFav(currentId);
  const busCount = favBuses.filter((b) => b.stationId === currentId).length;
  el.dialogTitle.textContent = fav ? '즐겨찾기 편집' : '즐겨찾기 추가';
  el.favName.value = fav ? fav.name : stationById.get(currentId)?.name || '';
  el.favDelete.hidden = !fav;
  el.favDeleteNote.hidden = !(fav && busCount);
  el.favDeleteNote.textContent = `삭제하면 이 정류소의 즐겨찾기 버스 ${busCount}개도 함께 삭제됩니다.`;
  el.dialog.showModal();
  el.favName.select();
}

el.starBtn.addEventListener('click', openFavDialog);
el.favCancel.addEventListener('click', () => el.dialog.close());

el.favForm.addEventListener('submit', () => {
  const name = el.favName.value.trim();
  if (!name) return;
  const fav = findFav(currentId);
  if (fav) fav.name = name;
  else favorites.push({ id: currentId, name });
  save(FAV_KEY, favorites);
  renderFavorites();
  renderTitle();
});

el.favDelete.addEventListener('click', () => {
  favorites = favorites.filter((f) => f.id !== currentId);
  favBuses = favBuses.filter((b) => b.stationId !== currentId);
  save(FAV_KEY, favorites);
  save(FAV_BUS_KEY, favBuses);
  el.dialog.close();
  renderFavorites();
  renderTitle();
  if (lastList) renderArrivals(lastList); // 노선 별 표시 갱신
});

/* ---------- 검색 ---------- */
function searchStations(query) {
  const q = normalize(query);
  if (!q) return [];
  const isNumber = /^\d+$/.test(q);
  const scored = [];
  for (const s of stations) {
    let score = -1;
    if (isNumber) {
      const ars = arsDigits(s.ars);
      if (ars === q || s.id === q) score = 0;
      else if (ars.startsWith(q)) score = 1;
    }
    if (score < 0) {
      if (s.key === q) score = 2;
      else if (s.key.startsWith(q)) score = 3;
      else if (s.key.includes(q)) score = 4;
    }
    if (score >= 0) scored.push([score, s]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'ko'));
  return scored.slice(0, MAX_RESULTS).map(([, s]) => s);
}

let resultItems = [];
let activeIndex = -1;

function renderResults(list, query) {
  resultItems = list;
  activeIndex = -1;
  if (!query) {
    el.results.hidden = true;
    return;
  }
  if (list.length === 0) {
    const li = document.createElement('li');
    li.className = 'result-empty';
    li.textContent = `"${query}" 에 해당하는 정류소가 없습니다.`;
    el.results.replaceChildren(li);
  } else {
    el.results.replaceChildren(
      ...list.map((s, i) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'result-btn';
        b.setAttribute('role', 'option');
        const name = document.createElement('span');
        name.className = 'result-name';
        name.textContent = s.name;
        const meta = document.createElement('span');
        meta.className = 'result-meta';
        meta.textContent = stationLabel(s);
        b.append(name);
        if (isDuplicateName(s) && i < MAX_DIR_LOOKUPS) {
          const dir = document.createElement('span');
          dir.className = 'result-dir';
          fillDirection(dir, s.id, { prefix: '→ ', loadingText: '방향 확인 중…' });
          b.append(dir);
        }
        b.append(meta);
        b.addEventListener('mousedown', (e) => e.preventDefault()); // 입력창 blur 로 닫히기 전에 선택
        b.addEventListener('click', () => pickResult(i));
        li.append(b);
        return li;
      })
    );
  }
  el.results.hidden = false;
}

function highlightResult(i) {
  const buttons = el.results.querySelectorAll('.result-btn');
  if (!buttons.length) return;
  activeIndex = (i + buttons.length) % buttons.length;
  buttons.forEach((b, j) => b.classList.toggle('active', j === activeIndex));
  buttons[activeIndex].scrollIntoView({ block: 'nearest' });
}

function closeResults() {
  el.results.hidden = true;
  activeIndex = -1;
}

function pickResult(i) {
  const s = resultItems[i];
  if (!s) return;
  el.searchInput.value = '';
  closeResults();
  el.searchInput.blur();
  openStation(s.id, { moveMap: true });
}

let searchTimer = null;
el.searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const q = el.searchInput.value.trim();
    renderResults(searchStations(q), q);
  }, 120);
});

el.searchInput.addEventListener('keydown', (e) => {
  if (el.results.hidden) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); highlightResult(activeIndex + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); highlightResult(activeIndex - 1); }
  else if (e.key === 'Escape') closeResults();
});

el.searchInput.addEventListener('focus', () => {
  if (el.searchInput.value.trim()) el.searchInput.dispatchEvent(new Event('input'));
});
el.searchInput.addEventListener('blur', () => setTimeout(closeResults, 150));

el.searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = el.searchInput.value.trim();
  if (!q) return;
  const list = searchStations(q);
  if (activeIndex >= 0) pickResult(activeIndex);
  else if (list.length === 1) { resultItems = list; pickResult(0); }
  else renderResults(list, q); // 여러 개면 목록에서 고르도록
});

/* ---------- 지도 (지도 버튼을 눌렀을 때만 표시) ---------- */
let map = null;
let markerLayer = null;
let selectedMarker = null;

function initMap() {
  if (map) return true;
  if (!window.L) {
    el.mapHint.textContent = '지도를 불러오지 못했습니다. 인터넷 연결을 확인하세요.';
    return false;
  }
  map = L.map('map', { preferCanvas: true }).setView(...DEFAULT_VIEW);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
  map.on('moveend', drawMarkers);
  return true;
}

const mapOpen = () => !el.mapSection.hidden;

function setMapOpen(open) {
  el.mapSection.hidden = !open;
  el.mapToggle.setAttribute('aria-pressed', String(open));
  el.mapToggle.textContent = open ? '✕ 지도' : '🗺️ 지도';
  if (!open || !initMap()) return;
  map.invalidateSize(); // 숨겨져 있던 지도의 크기를 다시 계산
  const s = view === 'station' ? stationById.get(currentId) : null;
  if (s) showSelectedOnMap(s, true);
  else drawMarkers();
}

el.mapToggle.addEventListener('click', () => setMapOpen(!mapOpen()));

function popupContent(s) {
  const box = document.createElement('div');
  box.className = 'map-popup';
  const name = document.createElement('strong');
  name.textContent = s.name;
  const meta = document.createElement('span');
  meta.textContent = stationLabel(s);
  const dir = document.createElement('span');
  dir.className = 'popup-dir';
  fillDirection(dir, s.id, { prefix: '→ ' });
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '도착 정보 보기';
  btn.addEventListener('click', () => {
    map.closePopup();
    openStation(s.id);
  });
  box.append(name, meta, dir, btn);
  return box;
}

function drawMarkers() {
  if (!map || !mapOpen()) return;
  markerLayer.clearLayers();
  if (map.getZoom() < MARKER_ZOOM) {
    el.mapHint.textContent = '지도를 확대하면 정류소가 표시됩니다.';
    return;
  }
  const bounds = map.getBounds();
  const selected = view === 'station' ? currentId : null;
  const visible = stations.filter((s) => s.id !== selected && bounds.contains([s.lat, s.lng]));
  for (const s of visible.slice(0, MAX_MARKERS)) {
    L.circleMarker([s.lat, s.lng], {
      radius: 6, color: '#fff', weight: 2, fillColor: '#0b6e4f', fillOpacity: 0.9,
    })
      .bindTooltip(s.name, { direction: 'top', offset: [0, -6] })
      .bindPopup(() => popupContent(s))
      .addTo(markerLayer);
  }
  el.mapHint.textContent = visible.length > MAX_MARKERS
    ? `정류소가 많아 ${MAX_MARKERS}개만 표시합니다. 더 확대해 보세요.`
    : `이 지역 정류소 ${visible.length}개 · 점을 눌러 도착 정보를 보세요.`;
}

function showSelectedOnMap(s, moveMap) {
  if (!map) return;
  if (selectedMarker) { selectedMarker.remove(); selectedMarker = null; }
  if (!s) { drawMarkers(); return; }
  selectedMarker = L.circleMarker([s.lat, s.lng], {
    radius: 10, color: '#fff', weight: 3, fillColor: '#d63b2f', fillOpacity: 1,
  })
    .bindTooltip(s.name, { direction: 'top', offset: [0, -10] })
    .addTo(map);
  if (moveMap && mapOpen()) map.setView([s.lat, s.lng], Math.max(map.getZoom(), 17));
  else drawMarkers(); // 선택 표시가 바뀌었으니 다시 그림
}

/* ---------- 도착 정보 공통 ---------- */
// 노선 유형 코드 → 이름, 색상
const ROUTE_TYPES = {
  11: ['직행좌석', 'red'], 12: ['좌석', 'blue'], 13: ['일반', 'blue'],
  14: ['광역급행', 'red'], 15: ['따복', 'blue'], 16: ['경기순환', 'red'],
  21: ['농어촌직행', 'red'], 22: ['농어촌좌석', 'blue'], 23: ['농어촌', 'blue'],
  30: ['마을', 'green'],
  41: ['고속시외', 'gray'], 42: ['좌석시외', 'gray'], 43: ['일반시외', 'gray'],
  51: ['공항리무진', 'red'], 52: ['좌석공항', 'red'], 53: ['일반공항', 'red'],
};
const PLATE = { 1: '저상', 2: '2층' };
const CROWD = { 1: '여유', 2: '보통', 3: '혼잡', 4: '매우혼잡' };
// 빈자리 정보는 좌석형 버스만 의미 있음 (일반 버스는 여유로워도 0 으로 옴)
const SEAT_TYPES = new Set([11, 12, 14, 16, 21, 22, 41, 42, 51, 52]);

const has = (v) => v !== undefined && v !== null && v !== '';
const num = (v) => (has(v) ? Number(v) : NaN);
const routeType = (cd) => ROUTE_TYPES[num(cd)] || ['', 'blue'];
const minutesText = (m) => (m <= 1 ? '곧 도착' : `${m}분`);

async function fetchStation(id) {
  const res = await fetch(`/api/practice/bus/arrivals?stationId=${encodeURIComponent(id)}`);
  const data = await res.json().catch(() => ({ error: '서버 응답을 읽을 수 없습니다.' }));
  if (!res.ok || data.error) throw new Error(data.error || `오류가 발생했습니다. (${res.status})`);
  return data.list;
}

const nowText = () =>
  `${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} 기준`;

function showMessage(target, listEl, text, isError = false) {
  target.textContent = text;
  target.className = 'message' + (isError ? ' error' : '');
  target.hidden = false;
  listEl.replaceChildren();
}

function starButton(stationId, item, onChange) {
  const on = favBusIndex(stationId, item) >= 0;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'route-star' + (on ? ' on' : '');
  b.textContent = on ? '★' : '☆';
  b.setAttribute('aria-label', `${item.routeName ?? item.routeId}번 버스 즐겨찾기 ${on ? '해제' : '추가'}`);
  b.addEventListener('click', (e) => {
    e.stopPropagation(); // 카드 클릭(정류소 열기)과 구분
    toggleFavBus(stationId, item);
    onChange();
  });
  return b;
}

/* ---------- 홈: 즐겨찾기 버스 ---------- */
let homeResults = new Map(); // stationId → { list } 또는 { error }

function renderHome() {
  if (favBuses.length === 0) {
    el.homeUpdated.textContent = '';
    showMessage(el.homeMessage, el.favBusList,
      '정류소를 열고 노선 옆 ☆ 를 누르면, 그 버스가 정류소까지 몇 정거장·몇 분 남았는지 여기에 표시됩니다.');
    return;
  }
  el.homeMessage.hidden = true;

  el.favBusList.replaceChildren(
    ...favBuses.map((fb) => {
      const result = homeResults.get(fb.stationId);
      const item = result?.list?.find((it) => busKey(fb.stationId, it) === busKey(fb.stationId, fb));
      const [typeName, color] = routeType(item?.routeTypeCd ?? fb.routeTypeCd);

      const li = document.createElement('li');
      li.className = `arrival fav-bus ${color}`;
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.setAttribute('aria-label', `${fb.routeName}번 ${stopName(fb.stationId)} 정류소 열기`);
      const open = () => openStation(fb.stationId, { moveMap: true });
      li.addEventListener('click', open);
      li.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });

      const head = document.createElement('div');
      head.className = 'route-row';
      const no = document.createElement('span');
      no.className = 'route-no';
      no.textContent = fb.routeName;
      const type = document.createElement('span');
      type.className = 'route-type';
      type.textContent = typeName;
      const at = document.createElement('span');
      at.className = 'at-stop';
      at.textContent = `📍 ${stopName(fb.stationId)}`;
      head.append(no, type, at, starButton(fb.stationId, fb, () => { renderHome(); renderFavorites(); }));
      li.append(head);

      const big = document.createElement('div');
      big.className = 'big';
      const minutes = num(item?.predictTime1);
      const stops = num(item?.locationNo1);

      if (!result) {
        big.innerHTML = '<span class="none">불러오는 중…</span>';
      } else if (result.error) {
        big.innerHTML = '<span class="none"></span>';
        big.firstChild.textContent = result.error;
      } else if (Number.isNaN(minutes)) {
        const none = document.createElement('span');
        none.className = 'none';
        none.textContent = item?.flag === 'WAIT' ? '회차지 대기 중' : '지금은 도착 정보가 없습니다';
        big.append(none);
      } else {
        const s = document.createElement('span');
        s.className = 'stops';
        s.innerHTML = Number.isNaN(stops) ? '' : `${stops}<small>정거장 전</small>`;
        const m = document.createElement('span');
        m.className = 'mins' + (minutes <= 3 ? ' soon' : '');
        m.innerHTML = minutes <= 1 ? '곧 도착' : `${minutes}<small>분</small>`;
        big.append(s, m);
      }
      li.append(big);

      // 다음 버스
      const m2 = num(item?.predictTime2);
      if (!Number.isNaN(m2)) {
        const next = document.createElement('div');
        next.className = 'next';
        const s2 = num(item.locationNo2);
        next.textContent = `다음 버스 ${minutesText(m2)}${Number.isNaN(s2) ? '' : ` · ${s2}정거장 전`}`;
        li.append(next);
      }
      return li;
    })
  );
}

async function refreshHome() {
  if (homeLoading) return;
  if (favBuses.length === 0) { renderHome(); return; }
  homeLoading = true;
  el.homeRefreshBtn.classList.add('loading');
  const ids = [...new Set(favBuses.map((b) => b.stationId))];
  const entries = await Promise.all(ids.map(async (id) => {
    try {
      return [id, { list: await fetchStation(id) }];
    } catch (e) {
      return [id, { error: e.message === 'Failed to fetch' ? '서버에 연결할 수 없습니다.' : e.message }];
    }
  }));
  homeResults = new Map(entries);
  homeLoading = false;
  el.homeRefreshBtn.classList.remove('loading');
  if (view !== 'home') return;
  el.homeUpdated.textContent = nowText();
  renderHome();
  resetCountdown();
}

/* ---------- 정류소 화면 ---------- */
let lastList = null;

function busRow(item, n, isSecond) {
  const minutes = num(item[`predictTime${n}`]);
  const row = document.createElement('div');
  row.className = 'bus' + (isSecond ? ' second' : '');

  if (Number.isNaN(minutes)) {
    if (isSecond) return null; // 두 번째 버스 정보가 없으면 줄을 생략
    const none = document.createElement('span');
    none.className = 'none';
    none.textContent = item.flag === 'WAIT' ? '회차지 대기 중' : '도착 정보 없음';
    row.append(none);
    return row;
  }

  const time = document.createElement('span');
  time.className = 'time' + (minutes <= 3 ? ' soon' : '');
  time.textContent = minutesText(minutes);

  const where = document.createElement('span');
  where.className = 'where';
  const stops = num(item[`locationNo${n}`]);
  const at = item[`stationNm${n}`];
  where.textContent = [
    Number.isNaN(stops) ? '' : `${stops}정거장 전`,
    has(at) ? at : '',
  ].filter(Boolean).join(' · ');

  const badges = document.createElement('span');
  badges.className = 'badges';
  const addBadge = (text, cls = '') => {
    const b = document.createElement('span');
    b.className = 'badge ' + cls;
    b.textContent = text;
    badges.append(b);
  };
  const plate = PLATE[num(item[`lowPlate${n}`])];
  if (plate) addBadge(plate);
  const seats = num(item[`remainSeatCnt${n}`]);
  if (SEAT_TYPES.has(num(item.routeTypeCd)) && seats >= 0) addBadge(seats === 0 ? '만석' : `${seats}석`, seats <= 5 ? 'seat-low' : '');
  const crowd = num(item[`crowded${n}`]);
  if (CROWD[crowd]) addBadge(CROWD[crowd], `crowd-${crowd}`);

  row.append(time, where, badges);
  return row;
}

function renderArrivals(list) {
  lastList = list;
  const stationId = currentId;
  const time = (it) => { const t = num(it.predictTime1); return Number.isNaN(t) ? 9999 : t; };
  const favRank = (it) => { const i = favBusIndex(stationId, it); return i < 0 ? Infinity : i; };
  // 즐겨찾기 버스가 맨 위(즐겨찾기한 순서), 나머지는 먼저 도착하는 순서
  const sorted = [...list].sort((a, b) => {
    const fa = favRank(a), fb = favRank(b);
    if (fa !== fb) return fa - fb;
    return time(a) - time(b);
  });

  el.list.replaceChildren(
    ...sorted.map((item) => {
      const [typeName, color] = routeType(item.routeTypeCd);
      const li = document.createElement('li');
      li.className = `arrival ${color}` + (favBusIndex(stationId, item) >= 0 ? ' fav' : '');

      const head = document.createElement('div');
      head.className = 'route-row';
      const no = document.createElement('span');
      no.className = 'route-no';
      no.textContent = item.routeName ?? item.routeId;
      const type = document.createElement('span');
      type.className = 'route-type';
      type.textContent = typeName;
      const dest = document.createElement('span');
      dest.className = 'route-dest';
      dest.textContent = has(item.routeDestName) ? `${item.routeDestName} 방면` : '';
      head.append(no, type, dest, starButton(stationId, item, () => renderArrivals(lastList)));

      li.append(head);
      li.append(busRow(item, 1, false));
      const second = busRow(item, 2, true);
      if (second) li.append(second);
      return li;
    })
  );
}

async function refreshStation() {
  if (!currentId || stationLoading) return;
  stationLoading = true;
  el.refreshBtn.classList.add('loading');
  const id = currentId;
  try {
    const list = await fetchStation(id);
    if (id !== currentId || view !== 'station') return; // 그 사이 화면이 바뀐 경우
    if (list.length === 0) {
      lastList = null;
      showMessage(el.message, el.list, '지금 도착 예정인 버스가 없습니다.');
    } else {
      el.message.hidden = true;
      renderArrivals(list);
    }
  } catch (e) {
    if (id === currentId) {
      lastList = null;
      showMessage(el.message, el.list,
        e.message === 'Failed to fetch' ? '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.' : e.message, true);
    }
  } finally {
    stationLoading = false;
    el.refreshBtn.classList.remove('loading');
    if (id === currentId) el.updatedAt.textContent = nowText();
    resetCountdown();
  }
}

/* ---------- 화면 전환 ---------- */
function showHome() {
  view = 'home';
  el.board.hidden = true;
  el.home.hidden = false;
  renderFavorites();
  if (map) showSelectedOnMap(null);
  renderHome();
  refreshHome();
  startTimer();
}

function openStation(id, { moveMap = false, scroll = true } = {}) {
  view = 'station';
  currentId = String(id);
  lastList = null;
  el.home.hidden = true;   // 특정 정류소를 열면 즐겨찾기 버스 표시는 숨김
  el.board.hidden = false;
  el.updatedAt.textContent = '불러오는 중…';
  showMessage(el.message, el.list, '불러오는 중…');
  renderTitle();
  renderFavorites();
  showSelectedOnMap(stationById.get(currentId), moveMap);
  refreshStation();
  startTimer();
  // 좁은 화면에서는 도착 정보로 스크롤
  if (scroll && window.matchMedia('(max-width: 899px)').matches) {
    el.board.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

el.backBtn.addEventListener('click', showHome);
el.homeLink.addEventListener('click', (e) => { e.preventDefault(); showHome(); });

/* ---------- 자동 새로고침 (탭이 보일 때만) ---------- */
const refresh = () => (view === 'home' ? refreshHome() : refreshStation());

function setCountdown() {
  document.querySelectorAll('.countdown').forEach((c) => { c.textContent = `${Math.max(remain, 0)}초`; });
}
function resetCountdown() {
  remain = REFRESH_SEC;
  setCountdown();
}

function startTimer() {
  clearInterval(timer);
  resetCountdown();
  timer = setInterval(() => {
    if (document.hidden || (view === 'home' ? homeLoading : stationLoading)) return;
    remain -= 1;
    setCountdown();
    if (remain <= 0) refresh();
  }, 1000);
}

document.addEventListener('visibilitychange', () => {
  // 다른 탭에 있다가 돌아오면 바로 갱신
  if (!document.hidden && remain < REFRESH_SEC - 5) refresh();
});

el.refreshBtn.addEventListener('click', refreshStation);
el.homeRefreshBtn.addEventListener('click', refreshHome);

/* ---------- 시작 ---------- */
async function init() {
  renderFavorites();
  el.searchInput.placeholder = '정류소 목록 불러오는 중…';
  try {
    await loadStations();
    el.searchInput.disabled = false;
    el.searchInput.placeholder = '정류소 이름·번호 (예: 수원역)';
  } catch {
    el.searchInput.placeholder = '정류소 목록을 불러오지 못했습니다';
  }
  showHome(); // 처음에는 즐겨찾기 버스 화면
}

init();
