// 경기 나들이 지도: 경기데이터드림의 체험·역사관광지, 관광지, 캠핑장, 맛집을 한 지도에
// + 한국관광공사 사진·소개 + 가까운 버스 정류소와 실시간 도착 정보 + 경기 문화행사
// 화면은 Bootstrap 5 (PC: 왼쪽 목록 + 오른쪽 큰 지도, 자세히 보기는 모달 / 모바일: 세로로 쌓기)
// API 키는 웹 서버(backend/app/routers/practice.py)가 환경 변수에서 읽어 붙이므로 이 파일에는 키가 없습니다.

const FAV_KEY = 'gtrip.favorites';   // 즐겨찾기 [{ id, kind, name, sigun, lat, lng }]
const KIND_KEY = 'gtrip.kinds';      // 마지막으로 고른 종류
const PAGE_SIZE = 40;
const EVENT_PAGE = 24;
const NEARBY_RADIUS = 5000;          // 내 주변 / 이 근처 둘러보기 반경 (m)
const AROUND_RADIUS = 10000;         // "근처에 함께 가볼 곳" 반경 (m)
const MAX_SEARCH = 30;
const DEFAULT_VIEW = [[37.55, 127.15], 9]; // 경기도 전체
const isWide = () => window.matchMedia('(min-width: 992px)').matches;

// 다크 모드: 운영체제 설정을 Bootstrap 테마에 반영
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const applyTheme = () => document.documentElement.setAttribute('data-bs-theme', darkQuery.matches ? 'dark' : 'light');
applyTheme();
darkQuery.addEventListener('change', applyTheme);

// 장소 종류 → [이름, 아이콘, 지도 색]
const KINDS = {
  exp: ['체험관광지', '🎨', '#e07b1f'],
  hist: ['역사관광지', '🏯', '#8a4fb8'],
  resort: ['관광지·관광단지', '🏞️', '#138a8a'],
  camp: ['캠핑장', '⛺', '#2e8b3e'],
  food: ['으뜸 맛집', '🍲', '#d0473b'],
};
const KIND_ORDER = Object.keys(KINDS);
const kindName = (k) => KINDS[k]?.[0] || '장소';
const kindIcon = (k) => KINDS[k]?.[1] || '📍';
const kindColor = (k) => KINDS[k]?.[2] || '#1f7a5c';

const $ = (id) => document.getElementById(id);
const el = {
  homeLink: $('homeLink'),
  sampleNote: $('sampleNote'),
  tabPlaces: $('tabPlaces'),
  tabEvents: $('tabEvents'),
  placesPage: $('placesPage'),
  eventsPage: $('eventsPage'),
  searchForm: $('searchForm'),
  searchInput: $('searchInput'),
  results: $('searchResults'),
  sigunSelect: $('sigunSelect'),
  nearbyBtn: $('nearbyBtn'),
  kindChips: $('kindChips'),
  favList: $('favList'),
  favEmpty: $('favEmpty'),
  mapSearchBtn: $('mapSearchBtn'),
  legend: $('legend'),
  mapHint: $('mapHint'),
  listPane: document.querySelector('.list-pane'),
  listTitle: $('listTitle'),
  listInfo: $('listInfo'),
  highlights: $('highlights'),
  listMessage: $('listMessage'),
  placeList: $('placeList'),
  moreBtn: $('moreBtn'),
  // 모달
  modal: $('detailModal'),
  detailKind: $('detailKind'),
  detailTitle: $('detailTitle'),
  detailAddr: $('detailAddr'),
  starBtn: $('starBtn'),
  naviLink: $('naviLink'),
  telLink: $('telLink'),
  showOnMapBtn: $('showOnMapBtn'),
  aroundBtn: $('aroundBtn'),
  infoList: $('infoList'),
  tourMessage: $('tourMessage'),
  tourBox: $('tourBox'),
  carousel: $('photoCarousel'),
  photoInner: $('photoInner'),
  photoIndicators: $('photoIndicators'),
  overview: $('overview'),
  overviewMore: $('overviewMore'),
  tourSource: $('tourSource'),
  stopMessage: $('stopMessage'),
  stopList: $('stopList'),
  nearbyGroups: $('nearbyGroups'),
  // 문화행사
  whenChips: $('whenChips'),
  catChips: $('catChips'),
  eventSearch: $('eventSearch'),
  eventInfo: $('eventInfo'),
  eventMessage: $('eventMessage'),
  eventList: $('eventList'),
  eventMoreBtn: $('eventMoreBtn'),
};
const modal = bootstrap.Modal.getOrCreateInstance(el.modal);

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

/* ---------- 공통 도구 ---------- */
function make(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

async function api(path, params = {}) {
  const qs = new URLSearchParams(params).toString();
  let res;
  try {
    res = await fetch(`/api/practice/tour/${path}${qs ? `?${qs}` : ''}`);
  } catch {
    throw new Error('서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  }
  const data = await res.json().catch(() => ({ error: '서버 응답을 읽을 수 없습니다.' }));
  if (!res.ok || data.error) throw new Error(data.error || `오류가 발생했습니다. (${res.status})`);
  return data;
}

function showMessage(target, text, isError = false) {
  target.textContent = text;
  target.classList.toggle('text-danger', isError);
  target.hidden = false;
}
function showLoading(target, text) {
  target.replaceChildren(make('span', 'spinner-border spinner-border-sm me-2 text-brand'), text);
  target.classList.remove('text-danger');
  target.hidden = false;
}

// 두 지점 사이 거리 (m)
function distance(lat1, lng1, lat2, lng2) {
  const dy = (lat2 - lat1) * 111320;
  const dx = (lng2 - lng1) * 111320 * Math.cos(((lat1 + lat2) / 2) * Math.PI / 180);
  return Math.hypot(dx, dy);
}
const distText = (m) => (m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`);
const walkText = (m) => `도보 ${Math.max(1, Math.round(m / 67))}분`; // 분당 약 67m
const normalize = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

/* ---------- 상태 ---------- */
let places = [];                 // { id, kind, name, sigun, addr, tel, lat, lng, extra, key }
const placeById = new Map();
let highlights = {};             // 시군 → 대표 관광지 이름들 (경기 그랜드투어)
const savedKinds = load(KIND_KEY, KIND_ORDER).filter((k) => KINDS[k]);
const state = {
  kinds: new Set(savedKinds.length ? savedKinds : KIND_ORDER),
  sigun: '',
  center: null,                  // { lat, lng, label, radius } — 있으면 거리순
  shown: PAGE_SIZE,
};
let current = null;              // 모달에 열려 있는 장소
let favorites = load(FAV_KEY, []);
let lastFiltered = [];

/* ---------- 장소 데이터 ---------- */
async function loadPlaces() {
  const data = await api('places');
  places = data.places.map((p) => ({ ...p, key: normalize(p.name) }));
  for (const p of places) placeById.set(p.id, p);
  highlights = data.highlights || {};
  if (data.sample) {
    el.sampleNote.textContent = '⚠️ 샘플 키로 실행 중이라 데이터 종류별로 5건만 보입니다. .env 의 GG_API_KEY 에 경기데이터드림 인증키를 넣어 주세요.';
    el.sampleNote.hidden = false;
    document.body.classList.add('has-note');
    map?.invalidateSize();
  }
  if (data.warnings?.length) console.warn('일부 데이터를 불러오지 못했습니다:', data.warnings);
}

/* ---------- 필터 ---------- */
function renderSigunOptions() {
  const names = [...new Set([...places.map((p) => p.sigun), ...Object.keys(highlights)].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'ko'));
  el.sigunSelect.replaceChildren(new Option('경기도 전체', ''), ...names.map((n) => new Option(n, n)));
  el.sigunSelect.value = state.sigun;
}

function renderKindChips() {
  const counts = {};
  for (const p of places) counts[p.kind] = (counts[p.kind] || 0) + 1;
  el.kindChips.replaceChildren(...KIND_ORDER.map((k) => {
    const b = make('button', `chip kind-${k}`, `${kindIcon(k)} ${kindName(k)}`);
    b.type = 'button';
    b.append(make('span', 'count', ` ${(counts[k] || 0).toLocaleString('ko-KR')}`));
    b.setAttribute('aria-pressed', String(state.kinds.has(k)));
    b.addEventListener('click', () => {
      // 여러 개를 켜고 끌 수 있음 (마지막 하나를 누르면 그것만 남김)
      if (state.kinds.has(k) && state.kinds.size > 1) state.kinds.delete(k);
      else if (state.kinds.has(k)) state.kinds = new Set([k]);
      else state.kinds.add(k);
      save(KIND_KEY, [...state.kinds]);
      renderKindChips();
      refreshList();
    });
    return b;
  }));
  el.legend.replaceChildren(...KIND_ORDER.map((k) => {
    const row = make('div');
    const dot = make('i');
    dot.style.background = kindColor(k);
    row.append(dot, kindName(k));
    return row;
  }));
}

el.sigunSelect.addEventListener('change', () => {
  state.sigun = el.sigunSelect.value;
  state.center = null; // 시군을 고르면 그 시군 전체 보기
  el.mapSearchBtn.hidden = true;
  refreshList({ fit: true });
});

// 이름순 정렬은 "(주)", "㈜" 같은 앞머리를 빼고
const sortName = (p) => p.name.replace(/^\s*(\((주|유|사)\)|㈜|주식회사|농업회사법인)\s*/, '');

// 지금 조건에 맞는 장소 (거리 기준이 있으면 가까운 순)
function filtered() {
  const c = state.center;
  let list = places.filter((p) => state.kinds.has(p.kind));
  if (c) {
    list = list
      .map((p) => ({ p, d: distance(c.lat, c.lng, p.lat, p.lng) }))
      .filter((x) => x.d <= c.radius)
      .sort((a, b) => a.d - b.d)
      .map(({ p, d }) => ({ ...p, dist: d }));
  } else {
    if (state.sigun) list = list.filter((p) => p.sigun === state.sigun);
    list = [...list].sort((a, b) => sortName(a).localeCompare(sortName(b), 'ko'));
  }
  return list;
}

/* ---------- 장소 목록 ---------- */
function refreshList({ fit = false } = {}) {
  state.shown = PAGE_SIZE;
  showTab('places');
  lastFiltered = filtered();
  renderList();
  drawMarkers();
  if (fit) fitToList();
  el.listPane.scrollTop = 0;
}

function renderList() {
  const list = lastFiltered;
  const c = state.center;
  el.listTitle.textContent = c ? `📍 ${c.label} 주변` : state.sigun || '경기도 전체';
  const kinds = state.kinds.size === KIND_ORDER.length ? '전체 종류' : [...state.kinds].map(kindName).join(', ');
  el.listInfo.textContent = [
    c ? `반경 ${distText(c.radius)} · 가까운 순` : '이름순',
    kinds,
    `${list.length.toLocaleString('ko-KR')}곳`,
  ].join(' · ');
  renderHighlights();

  if (!places.length) return;
  if (list.length === 0) {
    showMessage(el.listMessage, c
      ? `반경 ${distText(c.radius)} 안에 해당하는 장소가 없습니다. 지도를 옮기거나 다른 종류를 켜 보세요.`
      : '조건에 맞는 장소가 없습니다.');
  } else {
    el.listMessage.hidden = true;
  }
  el.placeList.replaceChildren(...list.slice(0, state.shown).map((p) => placeItem(p)));
  el.moreBtn.hidden = list.length <= state.shown;
  el.moreBtn.textContent = `더 보기 (${Math.min(state.shown, list.length).toLocaleString('ko-KR')} / ${list.length.toLocaleString('ko-KR')})`;
}

el.moreBtn.addEventListener('click', () => {
  state.shown += PAGE_SIZE;
  renderList();
});

// 시군을 골랐을 때 그 시군의 대표 관광지 (경기 그랜드투어)
function renderHighlights() {
  const names = !state.center && state.sigun ? highlights[state.sigun] : null;
  el.highlights.hidden = !names;
  if (!names) return;
  el.highlights.replaceChildren(make('strong', '', `🌟 ${state.sigun} 대표 관광지 `));
  names.forEach((n, i) => {
    if (i) el.highlights.append(' · ');
    const match = places.find((p) => p.key === normalize(n));
    if (match) {
      const a = make('a', '', n);
      a.href = '#';
      a.addEventListener('click', (e) => { e.preventDefault(); openDetail(match, { moveMap: true }); });
      el.highlights.append(a);
    } else {
      el.highlights.append(n);
    }
  });
}

function placeItem(p, { star = true, tag = 'div' } = {}) {
  const item = make(tag, `list-group-item list-group-item-action place kind-${p.kind}${current?.id === p.id ? ' selected' : ''}`);
  item.tabIndex = 0;
  item.setAttribute('role', 'button');
  item.setAttribute('aria-label', `${p.name} 자세히 보기`);
  const open = () => openDetail(p, { moveMap: true });
  item.addEventListener('click', open);
  item.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
  // PC 에서 목록에 마우스를 올리면 지도에 표시
  item.addEventListener('mouseenter', () => hoverMarker(p));
  item.addEventListener('mouseleave', () => hoverMarker(null));

  const body = make('div', 'place-body');
  const sub = p.kind === 'food' ? p.extra?.find(([k]) => k === '대표 음식')?.[1] : '';
  body.append(
    make('div', 'place-name', p.name),
    make('div', 'place-meta', [kindName(p.kind), sub, p.sigun].filter(Boolean).join(' · ')),
  );
  item.append(make('span', 'icon', kindIcon(p.kind)), body);
  if (p.dist != null) item.append(make('span', 'place-dist', distText(p.dist)));
  if (star) item.append(starButton(p, () => item.replaceWith(placeItem(p, { star, tag }))));
  return item;
}

/* ---------- 이름 검색 ---------- */
function searchPlaces(query) {
  const q = normalize(query);
  if (!q) return [];
  const scored = [];
  for (const p of places) {
    let score = -1;
    if (p.key === q) score = 0;
    else if (p.key.startsWith(q)) score = 1;
    else if (p.key.includes(q)) score = 2;
    else if (normalize(p.sigun).startsWith(q) || normalize(p.addr).includes(q)) score = 3;
    if (score >= 0) scored.push([score, p]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, 'ko'));
  return scored.slice(0, MAX_SEARCH).map(([, p]) => p);
}

let resultItems = [];
let activeIndex = -1;

function renderResults(list, query) {
  resultItems = list;
  activeIndex = -1;
  if (!query) { el.results.hidden = true; return; }
  if (list.length === 0) {
    el.results.replaceChildren(make('li', 'list-group-item text-body-secondary small', `"${query}" 에 해당하는 장소가 없습니다.`));
  } else {
    el.results.replaceChildren(...list.map((p, i) => {
      const li = make('li', 'list-group-item list-group-item-action d-flex align-items-baseline gap-2 result-btn');
      li.setAttribute('role', 'option');
      li.append(make('span', 'fw-semibold', `${kindIcon(p.kind)} ${p.name}`), make('span', 'ms-auto small text-body-secondary text-nowrap', p.sigun));
      li.addEventListener('mousedown', (e) => e.preventDefault()); // 입력창 blur 로 닫히기 전에 선택
      li.addEventListener('click', () => pickResult(i));
      return li;
    }));
  }
  el.results.hidden = false;
}

function highlightResult(i) {
  const items = el.results.querySelectorAll('.result-btn');
  if (!items.length) return;
  activeIndex = (i + items.length) % items.length;
  items.forEach((b, j) => b.classList.toggle('active', j === activeIndex));
  items[activeIndex].scrollIntoView({ block: 'nearest' });
}

const closeResults = () => { el.results.hidden = true; activeIndex = -1; };

function pickResult(i) {
  const p = resultItems[i];
  if (!p) return;
  el.searchInput.value = '';
  closeResults();
  el.searchInput.blur();
  openDetail(p, { moveMap: true });
}

let searchTimer = null;
el.searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const q = el.searchInput.value.trim();
    renderResults(searchPlaces(q), q);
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
  const list = searchPlaces(q);
  if (activeIndex >= 0) pickResult(activeIndex);
  else if (list.length === 1) { resultItems = list; pickResult(0); }
  else renderResults(list, q);
});

/* ---------- 내 주변 ---------- */
function searchAround(lat, lng, label, radius = NEARBY_RADIUS) {
  state.center = { lat, lng, label, radius };
  state.sigun = '';
  el.sigunSelect.value = '';
  el.mapSearchBtn.hidden = true;
  refreshList();
  if (map) moveMap(() => map.fitBounds(L.latLng(lat, lng).toBounds(radius * 2), { padding: [10, 10] }));
}

el.nearbyBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showMessage(el.listMessage, '이 브라우저는 위치 기능을 지원하지 않습니다.', true);
    return;
  }
  el.nearbyBtn.classList.add('loading');
  el.nearbyBtn.textContent = '📍 확인 중…';
  const done = () => {
    el.nearbyBtn.classList.remove('loading');
    el.nearbyBtn.textContent = '📍 내 주변';
  };
  navigator.geolocation.getCurrentPosition(
    (pos) => { done(); searchAround(pos.coords.latitude, pos.coords.longitude, '내 위치'); },
    (err) => {
      done();
      showTab('places');
      showMessage(el.listMessage, err.code === 1
        ? '위치 권한이 거부되었습니다. 지도를 원하는 곳으로 옮긴 뒤 "이 지역에서 찾기" 를 눌러 보세요.'
        : '현재 위치를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', true);
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
  );
});

/* ---------- 지도 ---------- */
let map = null;
let markerLayer = null;
let selectedMarker = null;
let hoverLayer = null;
let programMove = false; // 앱이 지도를 옮긴 것인지 (그때는 "이 지역에서 찾기" 를 띄우지 않음)

function initMap() {
  if (!window.L) {
    el.mapHint.textContent = '지도를 불러오지 못했습니다. 인터넷 연결을 확인하세요.';
    return;
  }
  map = L.map('map', { preferCanvas: true, zoomControl: false }).setView(...DEFAULT_VIEW);
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
  hoverLayer = L.layerGroup().addTo(map);
  map.on('movestart', () => { if (!programMove) el.mapSearchBtn.hidden = false; });
  map.on('moveend', () => { programMove = false; });
  map.on('zoomend', () => {
    // 점 크기 구간이 바뀔 때만 다시 그림
    const z = map.getZoom();
    const band = z <= 9 ? 0 : z <= 11 ? 1 : 2;
    if (band !== map._sizeBand) { map._sizeBand = band; drawMarkers(); }
  });
  // 창 크기가 바뀌면 (PC ↔ 모바일 배치) 지도 크기 다시 계산
  new ResizeObserver(() => map.invalidateSize()).observe($('map'));
}

function moveMap(fn) {
  programMove = true;
  fn();
  setTimeout(() => { programMove = false; }, 600); // 실제로 움직이지 않으면 moveend 가 오지 않음
}

el.mapSearchBtn.addEventListener('click', () => {
  const c = map.getCenter();
  const radius = Math.min(c.distanceTo(map.getBounds().getNorthEast()), 30000);
  searchAround(c.lat, c.lng, '지도 영역', Math.max(Math.round(radius), 500));
});

function popupContent(p) {
  const box = make('div', 'map-popup');
  box.append(make('strong', '', p.name), make('span', '', `${kindIcon(p.kind)} ${kindName(p.kind)} · ${p.sigun}`));
  const btn = make('button', '', '자세히 보기');
  btn.type = 'button';
  btn.addEventListener('click', () => { map.closePopup(); openDetail(p); });
  box.append(btn);
  return box;
}

function drawMarkers() {
  if (!map) return;
  markerLayer.clearLayers();
  const list = current ? lastFiltered.filter((p) => p.id !== current.id) : lastFiltered;
  // 멀리서 볼 때는 점을 작게 (경기도 전체에 2천여 곳이 겹치지 않도록)
  const zoom = map.getZoom();
  const size = zoom <= 9 ? 3.5 : zoom <= 11 ? 5 : isWide() ? 7 : 6;
  for (const p of list) {
    L.circleMarker([p.lat, p.lng], {
      radius: size, color: '#fff', weight: zoom <= 9 ? 0.8 : 1.5, fillColor: kindColor(p.kind), fillOpacity: 0.9,
    })
      .bindTooltip(`${kindIcon(p.kind)} ${p.name}`, { direction: 'top', offset: [0, -6] })
      .bindPopup(() => popupContent(p))
      .addTo(markerLayer);
  }
  if (state.center) {
    L.circle([state.center.lat, state.center.lng], {
      radius: state.center.radius, color: '#1f7a5c', weight: 1, fillOpacity: 0.04, interactive: false,
    }).addTo(markerLayer);
  }
  el.mapHint.textContent = `${list.length.toLocaleString('ko-KR')}곳 표시 중 · 지도를 옮긴 뒤 "이 지역에서 찾기"`;
}

function fitToList() {
  if (!map || !lastFiltered.length) return;
  moveMap(() => map.fitBounds(lastFiltered.map((p) => [p.lat, p.lng]), { padding: [30, 30], maxZoom: 14 }));
}

function hoverMarker(p) {
  if (!hoverLayer) return;
  hoverLayer.clearLayers();
  if (!p || !isWide()) return;
  L.circleMarker([p.lat, p.lng], {
    radius: 12, color: kindColor(p.kind), weight: 3, fillOpacity: 0, interactive: false,
  }).addTo(hoverLayer);
}

function showSelectedOnMap(p, move) {
  if (!map) return;
  if (selectedMarker) { selectedMarker.remove(); selectedMarker = null; }
  drawMarkers();
  if (!p) return;
  selectedMarker = L.circleMarker([p.lat, p.lng], {
    radius: 12, color: '#fff', weight: 3, fillColor: kindColor(p.kind), fillOpacity: 1,
  })
    .bindTooltip(`${kindIcon(p.kind)} ${p.name}`, { direction: 'top', offset: [0, -10], permanent: true })
    .addTo(map);
  if (move) moveMap(() => map.setView([p.lat, p.lng], Math.max(map.getZoom(), 14)));
}

/* ---------- 즐겨찾기 ---------- */
const findFav = (id) => favorites.find((f) => f.id === id);

function toggleFav(p) {
  if (findFav(p.id)) favorites = favorites.filter((f) => f.id !== p.id);
  else favorites.unshift({ id: p.id, kind: p.kind, name: p.name, sigun: p.sigun, lat: p.lat, lng: p.lng });
  save(FAV_KEY, favorites);
  renderFavorites();
}

function starButton(p, onChange) {
  const on = !!findFav(p.id);
  const b = make('button', 'place-star' + (on ? ' on' : ''), on ? '★' : '☆');
  b.type = 'button';
  b.setAttribute('aria-label', `${p.name} 즐겨찾기 ${on ? '해제' : '추가'}`);
  b.addEventListener('click', (e) => {
    e.stopPropagation(); // 항목 클릭(상세 열기)과 구분
    toggleFav(p);
    onChange();
  });
  return b;
}

function renderFavorites() {
  el.favList.replaceChildren(...favorites.map((f) => {
    const b = make('button', 'chip fav-chip' + (current?.id === f.id ? ' active' : ''), `${kindIcon(f.kind)} ${f.name}`);
    b.type = 'button';
    // 최신 데이터가 있으면 그걸로, 없으면 저장해 둔 정보로 열기
    b.addEventListener('click', () => openDetail(placeById.get(f.id) || { ...f, addr: '', tel: '', extra: [] }, { moveMap: true }));
    return b;
  }));
  el.favEmpty.hidden = favorites.length > 0;
}

function renderStar() {
  const on = !!findFav(current.id);
  el.starBtn.textContent = on ? '★' : '☆';
  el.starBtn.setAttribute('aria-label', on ? '즐겨찾기 해제' : '즐겨찾기 추가');
}
el.starBtn.addEventListener('click', () => {
  if (!current) return;
  toggleFav(current);
  renderStar();
  renderList();
});

/* ---------- 자세히 보기 (모달) ---------- */
function infoRow(label, value) {
  const tr = make('tr');
  const td = make('td');
  if (value instanceof Node) td.append(value);
  else td.textContent = value;
  tr.append(make('th', '', label), td);
  return tr;
}

function openDetail(p, { moveMap: move = false } = {}) {
  showTab('places');
  current = p;
  KIND_ORDER.forEach((k) => el.modal.classList.remove(`kind-${k}`)); // 종류 색 바꾸기
  el.modal.classList.add(`kind-${p.kind}`);

  el.detailKind.textContent = `${kindIcon(p.kind)} ${kindName(p.kind)}`;
  el.detailTitle.textContent = p.name;
  el.detailAddr.textContent = [p.sigun, p.addr].filter(Boolean).join(' · ');
  renderStar();

  el.naviLink.href = `https://map.kakao.com/link/to/${encodeURIComponent(p.name)},${p.lat},${p.lng}`;
  const tel = (p.tel || '').match(/[\d-]{7,}/)?.[0];
  el.telLink.hidden = !tel;
  if (tel) el.telLink.href = `tel:${tel}`;

  const rows = [];
  if (p.addr) rows.push(infoRow('주소', p.addr));
  if (p.tel) rows.push(infoRow('전화', p.tel));
  for (const [k, v] of p.extra || []) rows.push(infoRow(k, v));
  el.infoList.replaceChildren(...rows);

  renderNearbyGroups(p);
  loadTour(p);
  loadStops(p);
  renderFavorites();
  el.placeList.querySelectorAll('.place').forEach((n) => n.classList.remove('selected'));
  showSelectedOnMap(p, move);

  el.modal.querySelector('.modal-body').scrollTop = 0;
  modal.show();
}

// 모달을 닫으면 선택 표시만 지도에 남겨 둠
el.modal.addEventListener('hidden.bs.modal', () => {
  renderFavorites();
  renderList();
});

el.showOnMapBtn.addEventListener('click', () => {
  if (!current) return;
  modal.hide();
  showSelectedOnMap(current, false);
  moveMap(() => map.setView([current.lat, current.lng], 16));
  if (!isWide()) $('map').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

el.aroundBtn.addEventListener('click', () => {
  if (!current) return;
  modal.hide();
  searchAround(current.lat, current.lng, current.name);
});

/* ---------- 한국관광공사 사진·소개 (TourAPI) ---------- */
// 경기데이터드림에는 사진·소개가 없어서, 서버가 이름·좌표로 같은 장소를 찾아 덧붙여 줌
async function loadTour(p) {
  el.tourBox.hidden = true;
  el.tourSource.hidden = true;
  el.photoInner.replaceChildren();
  el.photoIndicators.replaceChildren();
  showLoading(el.tourMessage, '한국관광공사 자료에서 사진·소개를 찾는 중…');
  try {
    const info = await api('tour', { name: p.name, lat: p.lat, lng: p.lng });
    if (current?.id !== p.id) return; // 그 사이 다른 장소를 연 경우
    if (!info.found) {
      showMessage(el.tourMessage, '📷 한국관광공사 자료에서 이 장소의 사진·소개를 찾지 못했습니다.');
      return;
    }
    el.tourMessage.hidden = true;
    renderTour(info);
  } catch (e) {
    if (current?.id === p.id) showMessage(el.tourMessage, `사진·소개를 불러오지 못했습니다. (${e.message})`);
  }
}

function renderTour(info) {
  // 사진 (Bootstrap 캐러셀)
  const photos = info.photos;
  el.photoInner.replaceChildren(...photos.map((ph, i) => {
    const item = make('div', 'carousel-item' + (i === 0 ? ' active' : ''));
    const img = document.createElement('img');
    img.className = 'd-block w-100';
    img.src = ph.src;
    img.alt = ph.caption || info.title;
    img.loading = i < 2 ? 'eager' : 'lazy';
    item.append(img);
    if (ph.caption) {
      const cap = make('div', 'carousel-caption text-start');
      cap.append(make('span', '', ph.caption));
      item.append(cap);
    }
    return item;
  }));
  el.photoIndicators.replaceChildren(...(photos.length > 1 ? photos.map((_, i) => {
    const b = make('button');
    b.type = 'button';
    b.dataset.bsTarget = '#photoCarousel';
    b.dataset.bsSlideTo = String(i);
    b.setAttribute('aria-label', `사진 ${i + 1}`);
    if (i === 0) { b.className = 'active'; b.setAttribute('aria-current', 'true'); }
    return b;
  }) : []));
  el.carousel.querySelectorAll('.carousel-control-prev, .carousel-control-next').forEach((b) => { b.hidden = photos.length < 2; });
  el.carousel.hidden = photos.length === 0;
  bootstrap.Carousel.getOrCreateInstance(el.carousel).to(0);

  // 소개글 (길면 접어 두기)
  el.overview.textContent = info.overview || '';
  el.overview.hidden = !info.overview;
  el.overview.classList.add('clamped');
  el.overviewMore.hidden = true;
  el.tourBox.hidden = !photos.length && !info.overview;
  requestAnimationFrame(() => {
    el.overviewMore.hidden = el.overview.scrollHeight <= el.overview.clientHeight + 2;
  });

  // 이용 시간·쉬는 날·요금 등은 정보 표에 이어 붙임 (이미 있는 항목은 건너뜀)
  const have = new Set([...el.infoList.querySelectorAll('th')].map((d) => d.textContent));
  const rows = info.rows.filter(([k]) => !have.has(k)).map(([k, v]) => infoRow(k, v));
  if (info.homepage && !have.has('홈페이지')) {
    const a = make('a', '', info.homepage.replace(/^https?:\/\//, '').replace(/\/$/, ''));
    a.href = info.homepage;
    a.target = '_blank';
    a.rel = 'noopener';
    rows.push(infoRow('홈페이지', a));
  }
  el.infoList.append(...rows);

  // 어떤 자료와 연결했는지 표시 (이름이 다르면 사용자가 판단할 수 있게)
  el.tourSource.textContent = info.exact
    ? '📸 사진·소개·이용 정보: 한국관광공사'
    : `📸 사진·소개·이용 정보: 한국관광공사 「${info.title}」 자료 (${distText(info.dist)} 거리, 이름이 비슷한 곳)`;
  el.tourSource.hidden = false;
}

el.overviewMore.addEventListener('click', () => {
  el.overview.classList.remove('clamped');
  el.overviewMore.hidden = true;
});

// 근처에 함께 가볼 곳: 종류별로 가장 가까운 3곳
function renderNearbyGroups(p) {
  const groups = KIND_ORDER.map((k) => {
    const near = places
      .filter((q) => q.kind === k && q.id !== p.id)
      .map((q) => ({ ...q, dist: distance(p.lat, p.lng, q.lat, q.lng) }))
      .filter((q) => q.dist <= AROUND_RADIUS)
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);
    if (!near.length) return null;
    const col = make('div', `col kind-${k}`);
    const list = make('div', 'list-group list-group-flush border rounded-3 overflow-hidden');
    list.append(...near.map((q) => placeItem(q, { star: false })));
    col.append(make('div', 'small fw-bold mb-1 nearby-title', `${kindIcon(k)} ${kindName(k)}`), list);
    return col;
  }).filter(Boolean);
  el.nearbyGroups.replaceChildren(...(groups.length ? groups : [make('p', 'small text-body-secondary', `반경 ${distText(AROUND_RADIUS)} 안에 다른 장소가 없습니다.`)]));
}

/* ---------- 가까운 버스 정류소 + 도착 정보 ---------- */
// 노선 유형 코드 → 색 (12th 버스 앱과 같음)
const ROUTE_COLORS = {
  11: 'red', 14: 'red', 16: 'red', 21: 'red', 51: 'red', 52: 'red', 53: 'red',
  30: 'green', 41: 'gray', 42: 'gray', 43: 'gray',
};
const minutesText = (m) => (m <= 1 ? '곧 도착' : `${m}분`);

async function loadStops(p) {
  el.stopList.replaceChildren();
  showLoading(el.stopMessage, '정류소 찾는 중…');
  try {
    const { stops } = await api('stops', { lat: p.lat, lng: p.lng });
    if (current?.id !== p.id) return;
    if (!stops.length) {
      showMessage(el.stopMessage, '1km 안에 버스 정류소가 없습니다. 길찾기를 이용해 보세요.');
      return;
    }
    el.stopMessage.hidden = true;
    el.stopList.replaceChildren(...stops.map((s, i) => stopItem(s, i === 0)));
  } catch (e) {
    if (current?.id === p.id) showMessage(el.stopMessage, e.message, true);
  }
}

function stopItem(s, openNow) {
  const item = make('div', 'list-group-item');
  const head = make('button', 'btn btn-link text-reset text-decoration-none p-0 stop-head');
  head.type = 'button';
  head.setAttribute('aria-expanded', 'false');
  head.append(
    make('span', 'name', `🚏 ${s.name}`),
    make('span', 'meta', `${distText(s.dist)} · ${walkText(s.dist)}`),
    make('span', 'arrow', '›'),
  );
  const box = make('ul', 'arrivals');
  box.hidden = true;
  item.append(head, box);

  const toggle = () => {
    const open = box.hidden;
    box.hidden = !open;
    head.setAttribute('aria-expanded', String(open));
    if (open) loadArrivals(s, box);
  };
  head.addEventListener('click', toggle);
  if (openNow) toggle();
  return item;
}

async function loadArrivals(s, box) {
  box.replaceChildren(make('li', 'none', '도착 정보 불러오는 중…'));
  try {
    const { list } = await api('arrivals', { stationId: s.id });
    const time = (it) => (it.predictTime1 === '' || it.predictTime1 == null ? 9999 : Number(it.predictTime1));
    const sorted = [...list].sort((a, b) => time(a) - time(b)).slice(0, 8);
    if (!sorted.length) {
      box.replaceChildren(make('li', 'none', '지금 도착 예정인 버스가 없습니다.'));
      return;
    }
    box.replaceChildren(...sorted.map((it) => {
      const li = make('li', ROUTE_COLORS[Number(it.routeTypeCd)] || 'blue');
      const t = time(it);
      const tm = make('span', 'time' + (t <= 3 ? ' soon' : ''), t === 9999 ? (it.flag === 'WAIT' ? '회차지 대기' : '정보 없음') : minutesText(t));
      if (t !== 9999 && it.locationNo1) tm.textContent += ` (${it.locationNo1}정거장 전)`;
      li.append(
        make('span', 'route', String(it.routeName ?? it.routeId)),
        make('span', 'dest', it.routeDestName ? `${it.routeDestName} 방면` : ''),
        tm,
      );
      return li;
    }));
  } catch (e) {
    box.replaceChildren(make('li', 'none', e.message));
  }
}

/* ---------- 화면 전환 (장소 / 문화행사) ---------- */
function showTab(name) {
  const places_ = name === 'places';
  el.tabPlaces.classList.toggle('active', places_);
  el.tabEvents.classList.toggle('active', !places_);
  el.tabPlaces.setAttribute('aria-selected', String(places_));
  el.tabEvents.setAttribute('aria-selected', String(!places_));
  el.placesPage.hidden = !places_;
  el.eventsPage.hidden = places_;
  if (places_) map?.invalidateSize();
  else loadEvents();
}

el.tabPlaces.addEventListener('click', () => showTab('places'));
el.tabEvents.addEventListener('click', () => showTab('events'));

// 제목을 누르면 처음 화면 (경기도 전체)
el.homeLink.addEventListener('click', (e) => {
  e.preventDefault();
  state.center = null;
  state.sigun = '';
  current = null;
  el.sigunSelect.value = '';
  el.mapSearchBtn.hidden = true;
  if (selectedMarker) { selectedMarker.remove(); selectedMarker = null; }
  refreshList();
  if (map) moveMap(() => map.setView(...DEFAULT_VIEW));
});

/* ---------- 문화행사 ---------- */
let events = null;       // null = 아직 안 불러옴
let eventsLoading = false;
let today = '';
const eventState = { when: 'all', cat: '', q: '', shown: EVENT_PAGE };

const WHEN = [['all', '전체'], ['now', '진행 중'], ['weekend', '이번 주말'], ['soon', '30일 안에 시작']];

const ymd = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const toDate = (s) => new Date(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)));
const shortDate = (s) => `${Number(s.slice(4, 6))}.${Number(s.slice(6, 8))}`;
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);

function weekendRange() {
  const d = toDate(today);
  const day = d.getDay(); // 0 일 ~ 6 토
  const sat = new Date(d);
  if (day === 0) sat.setDate(d.getDate() - 1);
  else sat.setDate(d.getDate() + (6 - day));
  const sun = new Date(sat);
  sun.setDate(sat.getDate() + 1);
  return [ymd(sat) < today ? today : ymd(sat), ymd(sun)];
}

async function loadEvents() {
  if (events || eventsLoading) return;
  eventsLoading = true;
  showLoading(el.eventMessage, '문화행사 불러오는 중…');
  try {
    const data = await api('events');
    events = data.events.map((e) => ({ ...e, key: normalize(`${e.title}${e.host}`) }));
    today = data.today;
    renderWhenChips();
    renderCatChips();
    renderEvents();
  } catch (e) {
    showMessage(el.eventMessage, e.message, true);
  } finally {
    eventsLoading = false;
  }
}

function renderWhenChips() {
  el.whenChips.replaceChildren(...WHEN.map(([id, name]) => {
    const b = make('button', 'chip', name);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(eventState.when === id));
    b.addEventListener('click', () => { eventState.when = id; eventState.shown = EVENT_PAGE; renderWhenChips(); renderCatChips(); renderEvents(); });
    return b;
  }));
}

function renderCatChips() {
  const counts = new Map();
  for (const e of events.filter(matchWhen)) counts.set(e.category, (counts.get(e.category) || 0) + 1);
  const cats = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  el.catChips.replaceChildren(...[['', '모든 분류'], ...cats.map(([c]) => [c, c])].map(([id, name]) => {
    const b = make('button', 'chip', name);
    b.type = 'button';
    if (id) b.append(make('span', 'count', ` ${counts.get(id)}`));
    b.setAttribute('aria-pressed', String(eventState.cat === id));
    b.addEventListener('click', () => { eventState.cat = id; eventState.shown = EVENT_PAGE; renderCatChips(); renderEvents(); });
    return b;
  }));
}

function matchWhen(e) {
  if (eventState.when === 'now') return e.begin <= today && e.end >= today;
  if (eventState.when === 'weekend') {
    const [sat, sun] = weekendRange();
    return e.begin <= sun && e.end >= sat;
  }
  if (eventState.when === 'soon') return e.begin > today && daysBetween(today, e.begin) <= 30;
  return true;
}

function renderEvents() {
  const q = normalize(eventState.q);
  const list = events.filter((e) => matchWhen(e) && (!eventState.cat || e.category === eventState.cat) && (!q || e.key.includes(q)));
  el.eventInfo.textContent = `${list.length.toLocaleString('ko-KR')}건 · 시작일 순`;
  if (!list.length) showMessage(el.eventMessage, '조건에 맞는 행사가 없습니다.');
  else el.eventMessage.hidden = true;
  el.eventList.replaceChildren(...list.slice(0, eventState.shown).map(eventItem));
  el.eventMoreBtn.hidden = list.length <= eventState.shown;
  el.eventMoreBtn.textContent = `더 보기 (${Math.min(eventState.shown, list.length)} / ${list.length})`;
}

el.eventMoreBtn.addEventListener('click', () => { eventState.shown += EVENT_PAGE; renderEvents(); });
let eventSearchTimer = null;
el.eventSearch.addEventListener('input', () => {
  clearTimeout(eventSearchTimer);
  eventSearchTimer = setTimeout(() => { eventState.q = el.eventSearch.value.trim(); eventState.shown = EVENT_PAGE; renderEvents(); }, 150);
});

function eventItem(e) {
  const col = make('div', 'col');
  const card = make('div', 'card h-100 event-card overflow-hidden');
  const poster = make('div', 'poster card-img-top', e.image ? '' : '🎭');
  if (e.image) {
    // 이미지가 깨지면 아이콘으로
    const probe = new Image();
    probe.onload = () => { poster.style.backgroundImage = `url("${e.image.replace(/"/g, '%22')}")`; };
    probe.onerror = () => { poster.textContent = '🎭'; };
    probe.src = e.image;
  }
  poster.setAttribute('aria-hidden', 'true');

  const body = make('div', 'card-body d-flex flex-column gap-1');
  const top = make('div', 'd-flex gap-1 flex-wrap');
  top.append(make('span', 'badge text-bg-light border', e.category));
  if (e.begin <= today) top.append(make('span', 'badge badge-now', '진행 중'));
  else {
    const d = daysBetween(today, e.begin);
    top.append(make('span', 'badge badge-soon', d === 1 ? '내일 시작' : `D-${d}`));
  }
  const period = e.begin === e.end ? shortDate(e.begin) : `${shortDate(e.begin)} ~ ${e.end.slice(0, 4) !== e.begin.slice(0, 4) ? `${e.end.slice(0, 4)}.` : ''}${shortDate(e.end)}`;
  body.append(
    top,
    make('h3', 'card-title mb-1 mt-1', e.title),
    make('div', 'event-meta', `📅 ${period}${e.time ? ` · ${e.time}` : ''}`),
  );
  if (e.host) body.append(make('div', 'event-meta', `🏛️ ${e.host}`));
  if (e.fee) body.append(make('div', 'event-meta', `💳 ${e.fee}`));
  if (e.url) {
    const a = make('a', 'btn btn-outline-brand btn-sm mt-auto align-self-start', '자세히 보기 ↗');
    a.href = e.url;
    a.target = '_blank';
    a.rel = 'noopener';
    body.append(a);
  }
  card.append(poster, body);
  col.append(card);
  return col;
}

/* ---------- 시작 ---------- */
async function init() {
  initMap();
  renderFavorites();
  showLoading(el.listMessage, '장소 불러오는 중… (처음 한 번은 조금 걸려요)');
  try {
    await loadPlaces();
    el.searchInput.disabled = false;
    el.searchInput.placeholder = '장소 이름·시군 (예: 화성행궁, 가평)';
    renderSigunOptions();
    renderKindChips();
    renderFavorites();
    lastFiltered = filtered();
    renderList();
    drawMarkers();
  } catch (e) {
    el.searchInput.placeholder = '장소를 불러오지 못했습니다';
    showMessage(el.listMessage, e.message, true);
  }
}

init();
