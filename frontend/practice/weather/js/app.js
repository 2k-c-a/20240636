'use strict';

/* ==========================================================
   오늘의 날씨 - 애플리케이션 스크립트
   구조
   1. 설정(CONFIG) · 정적 데이터(날씨 코드, 상세 항목 정의)
   2. 유틸리티
   3. 데이터 계층 (API 호출 · 데이터 변환 · 저장소)
   4. 화면 렌더링
   5. 사용자 흐름 (위치 확인 · 검색 · 저장 · 날씨 조회)
   6. 이벤트 연결 및 시작
   ========================================================== */

/* ---------- 1. 설정 ---------- */
const CONFIG = {
  API: {
    GEOCODING: 'https://geocoding-api.open-meteo.com/v1/search',
    PLACE_SEARCH_FALLBACK: 'https://nominatim.openstreetmap.org/search',
    FORECAST: 'https://api.open-meteo.com/v1/forecast',
    AIR_QUALITY: 'https://air-quality-api.open-meteo.com/v1/air-quality',
    REVERSE_GEOCODING: 'https://api.bigdatacloud.net/data/reverse-geocode-client',
  },
  LANGUAGE: 'ko',
  SEARCH_RESULT_LIMIT: 8,
  HOURLY_FORECAST_HOURS: 24,
  DAILY_FORECAST_DAYS: 7,
  STORAGE_KEY: 'weatherApp.savedPlaces',
  GEOLOCATION_TIMEOUT_MS: 10000,
  REQUEST_TIMEOUT_MS: 12000,
};

/** WMO 날씨 코드 → 한국어 상태 / 아이콘 */
const WEATHER_CODES = {
  0: { label: '맑음', icon: '☀️', nightIcon: '🌙' },
  1: { label: '대체로 맑음', icon: '🌤️', nightIcon: '🌙' },
  2: { label: '구름 조금', icon: '⛅' },
  3: { label: '흐림', icon: '☁️' },
  45: { label: '안개', icon: '🌫️' },
  48: { label: '서리 안개', icon: '🌫️' },
  51: { label: '약한 이슬비', icon: '🌦️' },
  53: { label: '이슬비', icon: '🌦️' },
  55: { label: '강한 이슬비', icon: '🌧️' },
  56: { label: '약한 어는 이슬비', icon: '🌧️' },
  57: { label: '어는 이슬비', icon: '🌧️' },
  61: { label: '약한 비', icon: '🌦️' },
  63: { label: '비', icon: '🌧️' },
  65: { label: '강한 비', icon: '🌧️' },
  66: { label: '약한 어는 비', icon: '🌧️' },
  67: { label: '어는 비', icon: '🌧️' },
  71: { label: '약한 눈', icon: '🌨️' },
  73: { label: '눈', icon: '🌨️' },
  75: { label: '강한 눈', icon: '❄️' },
  77: { label: '싸락눈', icon: '🌨️' },
  80: { label: '약한 소나기', icon: '🌦️' },
  81: { label: '소나기', icon: '🌧️' },
  82: { label: '강한 소나기', icon: '⛈️' },
  85: { label: '약한 눈 소나기', icon: '🌨️' },
  86: { label: '강한 눈 소나기', icon: '❄️' },
  95: { label: '뇌우', icon: '⛈️' },
  96: { label: '우박을 동반한 뇌우', icon: '⛈️' },
  99: { label: '강한 우박 뇌우', icon: '⛈️' },
};

const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];
const WIND_DIRECTION_NAMES = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];

/**
 * 상세 환경 정보 항목 정의.
 * 새 항목을 추가하려면 이 배열에 객체 하나를 추가하고,
 * buildWeatherDetails()에서 같은 key로 값을 채우면 됩니다.
 *  - format(value, details): 화면에 보일 값 문자열
 *  - describe(value, details): 단위·의미 설명
 */
const DETAIL_ITEMS = [
  {
    key: 'windSpeed', label: '💨 풍속',
    format: (v) => `${v.toFixed(1)} m/s`,
    describe: (v, d) => `${describeWindDirection(d.windDirection)} · ${describeWindStrength(v)}`,
  },
  {
    key: 'precipitationProbability', label: '☔ 강수확률',
    format: (v) => `${Math.round(v)}%`,
    describe: (v) => (v >= 60 ? '우산을 챙기세요' : v >= 30 ? '비 올 가능성 있음' : '비 올 가능성 낮음'),
  },
  {
    key: 'pm10', label: '😷 미세먼지 (PM10)',
    format: (v) => `${Math.round(v)} ㎍/㎥`,
    describe: (v) => `대기질 ${gradeByThresholds(v, [30, 80, 150], ['좋음', '보통', '나쁨', '매우 나쁨'])}`,
  },
  {
    key: 'pm25', label: '🌫️ 초미세먼지 (PM2.5)',
    format: (v) => `${Math.round(v)} ㎍/㎥`,
    describe: (v) => `대기질 ${gradeByThresholds(v, [15, 35, 75], ['좋음', '보통', '나쁨', '매우 나쁨'])}`,
  },
  {
    key: 'pressure', label: '🧭 기압',
    format: (v) => `${Math.round(v)} hPa`,
    describe: (v) => (v < 1000 ? '저기압 · 날씨 변화 가능' : v > 1020 ? '고기압 · 대체로 안정' : '평균 수준 (해면기압)'),
  },
  {
    key: 'uvIndex', label: '🕶️ 자외선지수',
    format: (v) => v.toFixed(1),
    describe: (v) => `자외선 ${gradeByThresholds(v, [2.99, 5.99, 7.99, 10.99], ['낮음', '보통', '높음', '매우 높음', '위험'])} (0~11+)`,
  },
  {
    key: 'pollen', label: '🌼 꽃가루지수',
    format: (v) => `${Math.round(v)} 립/㎥`,
    describe: (v, d) => `${d.pollenType} · ${gradeByThresholds(v, [10, 50, 200], ['낮음', '보통', '높음', '매우 높음'])}`,
  },
  {
    key: 'humidity', label: '💧 습도',
    format: (v) => `${Math.round(v)}%`,
    describe: (v) => (v < 30 ? '건조함' : v > 70 ? '습함' : '쾌적함'),
  },
  {
    key: 'visibility', label: '👁️ 가시거리',
    format: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v)} m`),
    describe: (v) => (v < 1000 ? '매우 나쁨 · 운전 주의' : v < 5000 ? '다소 흐림' : '시야 양호'),
  },
  {
    key: 'moonPhase', label: '🌙 달의 모양',
    format: (v) => `${v.icon} ${v.name}`,
    describe: (v) => `월령 약 ${v.age.toFixed(1)}일 · 밝기 ${Math.round(v.illumination * 100)}%`,
  },
];

/** 꽃가루 종류 (Open-Meteo 제공 키 → 한국어명) */
const POLLEN_TYPES = {
  alder_pollen: '오리나무', birch_pollen: '자작나무', grass_pollen: '잔디',
  mugwort_pollen: '쑥', olive_pollen: '올리브', ragweed_pollen: '돼지풀',
};

/** 위치 확인 실패 원인 메시지 */
const LOCATION_ERROR_MESSAGES = {
  unsupported: '이 브라우저는 위치 확인 기능을 지원하지 않습니다.',
  1: '위치 정보 제공 권한이 거부되었습니다. 브라우저 설정에서 권한을 허용하거나 장소를 직접 검색하세요.',
  2: '현재 위치를 확인할 수 없습니다. 기기의 위치 서비스(GPS) 또는 네트워크 상태를 확인하세요.',
  3: '위치 확인 시간이 초과되었습니다. 잠시 후 다시 시도하거나 장소를 직접 검색하세요.',
};

/* ---------- 앱 상태 ---------- */
const appState = {
  selectedPlace: null,
  savedPlaces: [],
  lastSearchQuery: '',
  requestId: 0, // 늦게 도착한 이전 응답을 무시하기 위한 식별자
};

/* ---------- 2. 유틸리티 ---------- */
const $ = (selector) => document.querySelector(selector);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function isValidNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function gradeByThresholds(value, thresholds, labels) {
  const index = thresholds.findIndex((limit) => value <= limit);
  return labels[index === -1 ? labels.length - 1 : index];
}

function describeWindDirection(degree) {
  if (!isValidNumber(degree)) return '풍향 미제공';
  return `${WIND_DIRECTION_NAMES[Math.round(degree / 45) % 8]}풍`;
}

function describeWindStrength(speed) {
  return gradeByThresholds(speed, [3.3, 7.9, 13.8], ['약한 바람', '보통 바람', '강한 바람', '매우 강한 바람']);
}

function getWeatherCondition(code, isDay = true) {
  const condition = WEATHER_CODES[code];
  if (!condition) return { label: '알 수 없음', icon: '❔' };
  return { label: condition.label, icon: !isDay && condition.nightIcon ? condition.nightIcon : condition.icon };
}

/** "2026-11-16T14:00" 같은 현지 시각 문자열을 그대로 해석 (시간대 변환 없이) */
function parseLocalDateTime(text) {
  const [datePart, timePart = '00:00'] = text.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  return { year, month, day, hour, minute, weekday: new Date(year, month - 1, day).getDay() };
}

function formatLocalDateTime(text) {
  const t = parseLocalDateTime(text);
  return `${t.month}월 ${t.day}일 (${WEEKDAY_NAMES[t.weekday]}) ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
}

function formatClockTime(date) {
  return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

function createPlaceId(latitude, longitude) {
  return `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
}

/** 타임아웃이 있는 JSON 요청 */
async function fetchJson(url, params) {
  const query = new URLSearchParams(params).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${url}?${query}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 3. 데이터 계층 ---------- */

/**
 * 장소 검색 제공자 목록 (앞에서부터 차례로 시도, 결과가 나오면 중단).
 * 새 제공자는 { name, searchPlaces(query) } 형태로 추가합니다.
 * searchPlaces는 [{ id, name, region, latitude, longitude }] 배열을 반환해야 합니다.
 */
const PLACE_SEARCH_PROVIDERS = [
  {
    name: 'Open-Meteo',
    async searchPlaces(query) {
      const data = await fetchJson(CONFIG.API.GEOCODING, {
        name: query, count: CONFIG.SEARCH_RESULT_LIMIT, language: CONFIG.LANGUAGE, format: 'json',
      });
      return (data.results || []).map((item) => ({
        id: createPlaceId(item.latitude, item.longitude),
        name: item.name,
        region: [item.admin2, item.admin1, item.country].filter((v) => v && v !== item.name).join(', '),
        latitude: item.latitude,
        longitude: item.longitude,
      }));
    },
  },
  {
    // 짧은 한국어 지명(예: '서울', '강남구')은 OpenStreetMap 검색이 더 정확합니다.
    name: 'OpenStreetMap',
    async searchPlaces(query) {
      const data = await fetchJson(CONFIG.API.PLACE_SEARCH_FALLBACK, {
        q: query, format: 'jsonv2', limit: CONFIG.SEARCH_RESULT_LIMIT, 'accept-language': CONFIG.LANGUAGE,
      });
      return (data || []).map((item) => {
        const latitude = Number(item.lat);
        const longitude = Number(item.lon);
        const name = item.name || item.display_name.split(',')[0];
        return {
          id: createPlaceId(latitude, longitude),
          name,
          region: item.display_name.split(',').map((s) => s.trim()).filter((s) => s !== name).join(', '),
          latitude,
          longitude,
        };
      });
    },
  },
];

/** 장소명/지역명 검색: 제공자를 순서대로 시도. 모두 실패하면 오류, 모두 0건이면 빈 배열 */
async function searchPlacesByName(query) {
  let lastError = null;
  let anySucceeded = false;
  for (const provider of PLACE_SEARCH_PROVIDERS) {
    try {
      const results = await provider.searchPlaces(query);
      anySucceeded = true;
      if (results.length) return results;
    } catch (error) {
      lastError = error;
    }
  }
  if (!anySucceeded && lastError) throw lastError;
  return [];
}

/** 좌표 → 지역명 (실패해도 좌표 기반 이름으로 대체) */
async function findPlaceNameByCoordinates(latitude, longitude) {
  try {
    const data = await fetchJson(CONFIG.API.REVERSE_GEOCODING, {
      latitude, longitude, localityLanguage: CONFIG.LANGUAGE,
    });
    const name = data.locality || data.city || data.principalSubdivision;
    if (!name) throw new Error('지역명 없음');
    return {
      name,
      region: [data.city !== name ? data.city : '', data.principalSubdivision !== name ? data.principalSubdivision : '', data.countryName]
        .filter(Boolean).join(', '),
    };
  } catch {
    return { name: '현재 위치', region: `위도 ${latitude.toFixed(3)}, 경도 ${longitude.toFixed(3)}` };
  }
}

/** 현재 날씨 + 시간대별 + 날짜별 예보 */
async function fetchWeatherForecast(place) {
  return fetchJson(CONFIG.API.FORECAST, {
    latitude: place.latitude,
    longitude: place.longitude,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,pressure_msl,wind_speed_10m,wind_direction_10m,precipitation',
    hourly: 'temperature_2m,weather_code,precipitation_probability,visibility,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max',
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: CONFIG.DAILY_FORECAST_DAYS,
  });
}

/** 대기질 · 자외선 · 꽃가루 */
async function fetchAirQuality(place) {
  return fetchJson(CONFIG.API.AIR_QUALITY, {
    latitude: place.latitude,
    longitude: place.longitude,
    current: ['pm10', 'pm2_5', 'uv_index', ...Object.keys(POLLEN_TYPES)].join(','),
    timezone: 'auto',
  });
}

/**
 * 기상 특보 제공자 목록.
 * 특보 API를 연동하려면 { name, supports(place), fetchAlerts(place) } 형태의 객체를 추가하세요.
 * fetchAlerts는 [{ type, area, validFrom, validTo, severe }] 배열을 반환해야 합니다.
 * 이 제품은 특보를 직접 발령하지 않고, 제공된 특보만 표시합니다.
 */
const ALERT_PROVIDERS = [];

/** 결과: { status: 'ok', alerts: [...] } | { status: 'unavailable' } */
async function fetchWeatherAlerts(place) {
  const provider = ALERT_PROVIDERS.find((candidate) => candidate.supports(place));
  if (!provider) return { status: 'unavailable' };
  const alerts = await provider.fetchAlerts(place);
  return { status: 'ok', alerts };
}

/** 현재 시각 이후의 시간대별 예보를 시간 순으로 추출 */
function buildHourlyForecast(forecast) {
  const hourly = forecast?.hourly;
  if (!hourly?.time?.length) return [];
  const currentHour = `${forecast.current.time.slice(0, 13)}:00`;
  const startIndex = Math.max(0, hourly.time.findIndex((time) => time >= currentHour));
  return hourly.time
    .map((time, i) => ({
      time,
      temperature: hourly.temperature_2m[i],
      weatherCode: hourly.weather_code[i],
      precipitationProbability: hourly.precipitation_probability[i],
      isDay: hourly.is_day[i] === 1,
    }))
    .slice(startIndex, startIndex + CONFIG.HOURLY_FORECAST_HOURS)
    .filter((item) => isValidNumber(item.temperature))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** 날짜별 예보를 날짜 순으로 추출 */
function buildDailyForecast(forecast) {
  const daily = forecast?.daily;
  if (!daily?.time?.length) return [];
  return daily.time
    .map((date, i) => ({
      date,
      weatherCode: daily.weather_code[i],
      maxTemperature: daily.temperature_2m_max[i],
      minTemperature: daily.temperature_2m_min[i],
      precipitationProbability: daily.precipitation_probability_max[i],
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 가장 농도가 높은 꽃가루 종류와 값 */
function findDominantPollen(airCurrent) {
  if (!airCurrent) return null;
  const entries = Object.keys(POLLEN_TYPES)
    .filter((key) => isValidNumber(airCurrent[key]))
    .map((key) => ({ type: POLLEN_TYPES[key], value: airCurrent[key] }));
  if (!entries.length) return null;
  return entries.reduce((max, item) => (item.value > max.value ? item : max));
}

/** 달의 모양 계산 (기준 삭: 2000-01-06 18:14 UTC, 삭망월 29.53일) */
function calculateMoonPhase(date = new Date()) {
  const SYNODIC_MONTH = 29.530588853;
  const REFERENCE_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  const daysSince = (date.getTime() - REFERENCE_NEW_MOON) / 86400000;
  const age = ((daysSince % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const illumination = (1 - Math.cos((2 * Math.PI * age) / SYNODIC_MONTH)) / 2;
  const phases = [
    { limit: 1.85, name: '삭 (신월)', icon: '🌑' },
    { limit: 5.54, name: '초승달', icon: '🌒' },
    { limit: 9.23, name: '상현달', icon: '🌓' },
    { limit: 12.92, name: '차오르는 달', icon: '🌔' },
    { limit: 16.61, name: '보름달', icon: '🌕' },
    { limit: 20.30, name: '기우는 달', icon: '🌖' },
    { limit: 23.99, name: '하현달', icon: '🌗' },
    { limit: 27.68, name: '그믐달', icon: '🌘' },
    { limit: Infinity, name: '삭 (신월)', icon: '🌑' },
  ];
  const phase = phases.find((p) => age < p.limit);
  return { name: phase.name, icon: phase.icon, age, illumination };
}

/** 상세 항목 값 모음. 제공되지 않는 값은 null로 두어 '미제공'으로 표시합니다 (추정 금지). */
function buildWeatherDetails(forecast, airQuality) {
  const current = forecast?.current || {};
  const airCurrent = airQuality?.current;
  const hourly = buildHourlyForecast(forecast);
  const currentHourIndex = forecast?.hourly?.time?.indexOf(hourly[0]?.time) ?? -1;
  const pollen = findDominantPollen(airCurrent);

  const pickNumber = (value) => (isValidNumber(value) ? value : null);

  return {
    windSpeed: pickNumber(current.wind_speed_10m),
    windDirection: pickNumber(current.wind_direction_10m),
    precipitationProbability: pickNumber(hourly[0]?.precipitationProbability),
    pm10: pickNumber(airCurrent?.pm10),
    pm25: pickNumber(airCurrent?.pm2_5),
    pressure: pickNumber(current.pressure_msl),
    uvIndex: pickNumber(airCurrent?.uv_index),
    pollen: pollen ? pollen.value : null,
    pollenType: pollen?.type,
    humidity: pickNumber(current.relative_humidity_2m),
    visibility: currentHourIndex >= 0 ? pickNumber(forecast.hourly.visibility[currentHourIndex]) : null,
    moonPhase: calculateMoonPhase(),
  };
}

/* 저장 장소 (브라우저 localStorage) */
function loadSavedPlaces() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedPlaces(places) {
  try {
    localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(places));
  } catch {
    /* 저장소를 사용할 수 없는 환경: 현재 세션에서만 유지 */
  }
}

function isPlaceSaved(placeId) {
  return appState.savedPlaces.some((place) => place.id === placeId);
}

/* ---------- 4. 화면 렌더링 ---------- */

function renderStateMessage({ type = 'info', title, message, actions = [] }) {
  const typeClass = { error: 'is-error', unavailable: 'is-unavailable', loading: 'loading' }[type] || '';
  const buttons = actions
    .map((action) => `<button type="button" class="button button-small ${action.primary ? 'button-primary' : ''}" data-action="${action.name}">${escapeHtml(action.label)}</button>`)
    .join('');
  return `
    <div class="state-message ${type === 'loading' ? '' : typeClass}">
      ${title ? `<strong class="${type === 'loading' ? 'loading' : ''}">${escapeHtml(title)}</strong>` : ''}
      ${message ? `<span>${escapeHtml(message)}</span>` : ''}
      ${buttons ? `<div class="button-group">${buttons}</div>` : ''}
    </div>`;
}

const RETRY_ACTION = { name: 'retry-weather', label: '다시 시도', primary: true };

function showStatusPanel(options) {
  const panel = $('#status-panel');
  panel.innerHTML = renderStateMessage(options);
  panel.hidden = false;
}

function hideStatusPanel() {
  $('#status-panel').hidden = true;
}

function renderSearchResults(results, query) {
  const container = $('#search-results');
  container.hidden = false;

  if (!results.length) {
    container.innerHTML = `
      <h2 class="section-title">검색 결과</h2>
      ${renderStateMessage({
        type: 'unavailable',
        title: `'${query}'에 해당하는 장소를 찾을 수 없습니다.`,
        message: '철자를 확인하거나 시·군·구 이름처럼 더 넓은 지역명으로 다시 검색해 보세요.',
        actions: [{ name: 'focus-search', label: '다른 검색어 입력', primary: true }],
      })}`;
    return;
  }

  container.innerHTML = `
    <h2 class="section-title">검색 결과 <span class="section-subtitle">'${escapeHtml(query)}' · ${results.length}건</span></h2>
    <ul class="search-result-list">
      ${results.map((place, index) => `
        <li class="search-result-item">
          <button type="button" class="search-result-button" data-result-index="${index}">
            <span class="search-result-name">${escapeHtml(place.name)}</span>
            <span class="search-result-region">${escapeHtml(place.region || '지역 정보 없음')}</span>
          </button>
        </li>`).join('')}
    </ul>`;
}

function renderSearchLoading(query) {
  const container = $('#search-results');
  container.hidden = false;
  container.innerHTML = renderStateMessage({ type: 'loading', title: `'${query}' 검색 중…` });
}

function renderSearchError(query) {
  const container = $('#search-results');
  container.hidden = false;
  container.innerHTML = renderStateMessage({
    type: 'error',
    title: '장소 검색에 실패했습니다.',
    message: '네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
    actions: [{ name: 'retry-search', label: '다시 검색', primary: true }],
  });
}

function hideSearchResults() {
  $('#search-results').hidden = true;
}

function renderSavedPlaces() {
  const list = $('#saved-place-list');
  if (!appState.savedPlaces.length) {
    list.innerHTML = `<li class="muted">저장한 장소가 없습니다. 장소를 검색한 뒤 ☆ 저장 버튼을 눌러 추가하세요.</li>`;
    return;
  }
  const activeId = appState.selectedPlace?.id;
  list.innerHTML = appState.savedPlaces.map((place) => `
    <li class="saved-place-item ${place.id === activeId ? 'is-active' : ''}">
      <button type="button" class="saved-place-select" data-saved-id="${escapeHtml(place.id)}" title="${escapeHtml(place.region)}">${escapeHtml(place.name)}</button>
      <button type="button" class="saved-place-remove" data-remove-id="${escapeHtml(place.id)}" aria-label="${escapeHtml(place.name)} 삭제">✕</button>
    </li>`).join('');
}

function renderPlaceHeader(place) {
  const saved = isPlaceSaved(place.id);
  return `
    <div class="place-header">
      <div>
        <h2 class="place-name">${place.source === 'location' ? '📍 ' : ''}${escapeHtml(place.name)}</h2>
        <p class="place-region">${escapeHtml(place.region || '')}</p>
        ${place.searchQuery ? `<p class="place-query">검색어: '${escapeHtml(place.searchQuery)}'</p>` : ''}
      </div>
      <button type="button" class="save-toggle" data-action="toggle-save" aria-pressed="${saved}">
        ${saved ? '★ 저장됨' : '☆ 저장'}
      </button>
    </div>`;
}

function renderCurrentWeather(place, forecast, error) {
  const section = $('#current-weather');
  if (error || !forecast?.current) {
    section.innerHTML = renderPlaceHeader(place) + renderStateMessage({
      type: 'error',
      title: '현재 날씨를 불러오지 못했습니다.',
      message: '네트워크 상태를 확인하고 다시 시도해 주세요.',
      actions: [RETRY_ACTION],
    });
    return;
  }

  const current = forecast.current;
  const condition = getWeatherCondition(current.weather_code, current.is_day === 1);
  const today = forecast.daily?.time?.length
    ? `최고 ${Math.round(forecast.daily.temperature_2m_max[0])}° / 최저 ${Math.round(forecast.daily.temperature_2m_min[0])}°`
    : '';

  section.innerHTML = `
    ${renderPlaceHeader(place)}
    <div class="current-main">
      <div class="current-icon" aria-hidden="true">${condition.icon}</div>
      <div>
        <div class="current-temperature">${Math.round(current.temperature_2m)}°</div>
        <div class="current-condition">${escapeHtml(condition.label)}</div>
      </div>
    </div>
    <p class="current-meta">체감 ${Math.round(current.apparent_temperature)}° ${today ? `· ${today}` : ''}</p>
    <p class="current-meta">관측 시각: ${formatLocalDateTime(current.time)} (현지)</p>
    <p class="current-meta">마지막 갱신: ${formatClockTime(new Date())}
      <button type="button" class="save-toggle" data-action="retry-weather" style="margin-left:6px">↻ 새로고침</button>
    </p>`;
}

function renderHourlyForecast(place, forecast, error) {
  const section = $('#hourly-forecast');
  const title = `<h2 class="section-title">⏰ 시간대별 예보 <span class="section-subtitle">${escapeHtml(place.name)} · 향후 ${CONFIG.HOURLY_FORECAST_HOURS}시간</span></h2>`;

  if (error) {
    section.innerHTML = title + renderStateMessage({
      type: 'error', title: '시간대별 예보를 불러오지 못했습니다.', message: '잠시 후 다시 시도해 주세요.', actions: [RETRY_ACTION],
    });
    return;
  }

  const items = buildHourlyForecast(forecast);
  if (!items.length) {
    section.innerHTML = title + renderStateMessage({
      type: 'unavailable', title: '시간대별 예보 데이터가 제공되지 않습니다.', message: '이 장소는 현재 시간대별 예보를 제공하지 않습니다.', actions: [RETRY_ACTION],
    });
    return;
  }

  section.innerHTML = title + `
    <ul class="hourly-list">
      ${items.map((item, index) => {
        const condition = getWeatherCondition(item.weatherCode, item.isDay);
        const { hour } = parseLocalDateTime(item.time);
        return `
          <li class="hourly-item ${index === 0 ? 'is-now' : ''}">
            <span class="hourly-time">${index === 0 ? '지금' : `${hour}시`}</span>
            <span class="hourly-icon" aria-hidden="true">${condition.icon}</span>
            <span class="hourly-temp">${Math.round(item.temperature)}°</span>
            <span class="hourly-condition">${escapeHtml(condition.label)}</span>
            <span class="hourly-pop">${isValidNumber(item.precipitationProbability) ? `☔ ${item.precipitationProbability}%` : '☔ -'}</span>
          </li>`;
      }).join('')}
    </ul>`;
}

function renderDailyForecast(place, forecast, error) {
  const section = $('#daily-forecast');
  const title = `<h2 class="section-title">📅 날짜별 예보 <span class="section-subtitle">${escapeHtml(place.name)} · ${CONFIG.DAILY_FORECAST_DAYS}일</span></h2>`;

  if (error) {
    section.innerHTML = title + renderStateMessage({
      type: 'error', title: '날짜별 예보를 불러오지 못했습니다.', message: '잠시 후 다시 시도해 주세요.', actions: [RETRY_ACTION],
    });
    return;
  }

  const items = buildDailyForecast(forecast);
  if (!items.length) {
    section.innerHTML = title + renderStateMessage({
      type: 'unavailable', title: '날짜별 예보 데이터가 제공되지 않습니다.', message: '이 장소는 현재 날짜별 예보를 제공하지 않습니다.', actions: [RETRY_ACTION],
    });
    return;
  }

  section.innerHTML = title + `
    <ul class="daily-list">
      ${items.map((item, index) => {
        const { month, day, weekday } = parseLocalDateTime(item.date);
        const hasData = isValidNumber(item.maxTemperature) && isValidNumber(item.minTemperature);
        const condition = getWeatherCondition(item.weatherCode);
        return `
          <li class="daily-item">
            <span class="daily-date">${index === 0 ? '오늘' : `${WEEKDAY_NAMES[weekday]}요일`}<small>${month}/${day}</small></span>
            <span class="daily-icon" aria-hidden="true">${hasData ? condition.icon : '—'}</span>
            <span class="daily-condition">${hasData ? escapeHtml(condition.label) : '데이터 미제공'}
              ${hasData && isValidNumber(item.precipitationProbability) ? `<small>☔ ${item.precipitationProbability}%</small>` : ''}</span>
            <span class="daily-temp">${hasData ? `${Math.round(item.maxTemperature)}°<span class="daily-temp-min">${Math.round(item.minTemperature)}°</span>` : ''}</span>
          </li>`;
      }).join('')}
    </ul>`;
}

function renderWeatherDetails(place, details) {
  const section = $('#weather-details');
  section.innerHTML = `
    <h2 class="section-title">🔎 상세 환경 정보 <span class="section-subtitle">${escapeHtml(place.name)}</span></h2>
    <div class="detail-grid">
      ${DETAIL_ITEMS.map((item) => {
        const value = details[item.key];
        const available = value !== null && value !== undefined;
        return `
          <div class="detail-item ${available ? '' : 'is-unavailable'}">
            <div class="detail-label">${item.label}</div>
            <div class="detail-value">${available ? escapeHtml(item.format(value, details)) : '데이터 미제공'}</div>
            <div class="detail-description">${available ? escapeHtml(item.describe(value, details)) : '이 지역에서는 제공되지 않는 항목입니다'}</div>
          </div>`;
      }).join('')}
    </div>`;
}

function renderWeatherAlerts(place, alertResult, error) {
  const section = $('#weather-alerts');
  const title = `<h2 class="section-title">⚠️ 기상 특보 <span class="section-subtitle">${escapeHtml(place.name)}</span></h2>`;

  if (error) {
    section.innerHTML = title + renderStateMessage({
      type: 'error', title: '기상 특보를 불러오지 못했습니다.', actions: [RETRY_ACTION],
    });
    return;
  }

  if (alertResult.status === 'unavailable') {
    section.innerHTML = title + renderStateMessage({
      type: 'unavailable',
      title: '기상 특보 데이터 미제공',
      message: '이 지역의 기상 특보 정보는 현재 제공되지 않습니다. 공식 기상청 발표를 함께 확인하세요.',
    });
    return;
  }

  if (!alertResult.alerts.length) {
    section.innerHTML = title + renderStateMessage({ title: '현재 발효 중인 기상 특보가 없습니다.' });
    return;
  }

  section.innerHTML = title + `
    <ul class="alert-list">
      ${alertResult.alerts.map((alert) => `
        <li class="alert-item ${alert.severe ? 'is-severe' : ''}">
          <div class="alert-type">${escapeHtml(alert.type)}</div>
          <div class="alert-meta">대상 지역: ${escapeHtml(alert.area)}</div>
          <div class="alert-meta">유효 시간: ${escapeHtml(alert.validFrom)} ~ ${escapeHtml(alert.validTo)}</div>
        </li>`).join('')}
    </ul>`;
}

function renderWeatherLoading(place) {
  $('#weather-view').hidden = false;
  $('#current-weather').innerHTML = renderPlaceHeader(place) + renderStateMessage({ type: 'loading', title: '날씨 정보를 불러오는 중…' });
  ['#weather-alerts', '#hourly-forecast', '#daily-forecast', '#weather-details'].forEach((selector) => {
    $(selector).innerHTML = renderStateMessage({ type: 'loading', title: '불러오는 중…' });
  });
}

/* ---------- 5. 사용자 흐름 ---------- */

/** 선택한 장소의 날씨 전체를 조회하고 화면에 표시 */
async function loadWeatherForPlace(place) {
  appState.selectedPlace = place;
  const requestId = ++appState.requestId;

  hideStatusPanel();
  renderSavedPlaces();
  renderWeatherLoading(place);

  const [forecastResult, airResult, alertResult] = await Promise.allSettled([
    fetchWeatherForecast(place),
    fetchAirQuality(place),
    fetchWeatherAlerts(place),
  ]);

  if (requestId !== appState.requestId) return; // 더 최근 요청이 있으면 무시

  const forecast = forecastResult.status === 'fulfilled' ? forecastResult.value : null;
  const forecastError = forecastResult.status === 'rejected' ? forecastResult.reason : null;
  const airQuality = airResult.status === 'fulfilled' ? airResult.value : null;

  renderCurrentWeather(place, forecast, forecastError);
  renderHourlyForecast(place, forecast, forecastError);
  renderDailyForecast(place, forecast, forecastError);
  renderWeatherDetails(place, buildWeatherDetails(forecast, airQuality));
  renderWeatherAlerts(place, alertResult.value, alertResult.status === 'rejected');

  if (forecastError) {
    showStatusPanel({
      type: 'error',
      title: '날씨 정보를 불러오지 못했습니다.',
      message: navigator.onLine ? '날씨 서버가 응답하지 않습니다. 잠시 후 다시 시도해 주세요.' : '인터넷 연결이 끊어져 있습니다. 연결 후 다시 시도해 주세요.',
      actions: [RETRY_ACTION, { name: 'focus-search', label: '다른 장소 검색' }],
    });
  }
}

function retryCurrentWeather() {
  if (appState.selectedPlace) loadWeatherForPlace(appState.selectedPlace);
}

/** 브라우저 위치 권한 요청 → 현재 위치 날씨 (1회 조회, 지속 추적하지 않음) */
function requestCurrentLocationWeather() {
  if (!('geolocation' in navigator)) {
    showLocationError('unsupported');
    return;
  }

  showStatusPanel({ type: 'loading', title: '현재 위치를 확인하는 중…', message: '브라우저의 위치 정보 제공 요청을 허용해 주세요.' });

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;
      const { name, region } = await findPlaceNameByCoordinates(latitude, longitude);
      loadWeatherForPlace({
        id: createPlaceId(latitude, longitude), name, region, latitude, longitude, source: 'location',
      });
    },
    (error) => showLocationError(error.code),
    { enableHighAccuracy: false, timeout: CONFIG.GEOLOCATION_TIMEOUT_MS, maximumAge: 300000 },
  );
}

function showLocationError(reason) {
  showStatusPanel({
    type: 'error',
    title: '현재 위치의 날씨를 확인할 수 없습니다.',
    message: `${LOCATION_ERROR_MESSAGES[reason] || LOCATION_ERROR_MESSAGES[2]} 상단 검색창에서 장소를 직접 검색해 날씨를 확인할 수 있습니다.`,
    actions: [
      { name: 'focus-search', label: '🔍 장소 직접 검색하기', primary: true },
      ...(reason === 'unsupported' ? [] : [{ name: 'current-location', label: '위치 다시 확인' }]),
    ],
  });
}

let lastSearchResults = [];

async function handleSearchSubmit(event) {
  event?.preventDefault();
  const query = $('#search-input').value.trim();
  if (!query) {
    focusSearchInput();
    return;
  }
  appState.lastSearchQuery = query;
  renderSearchLoading(query);
  try {
    lastSearchResults = await searchPlacesByName(query);
    renderSearchResults(lastSearchResults, query);
  } catch {
    renderSearchError(query);
  }
}

function selectSearchResult(index) {
  const place = lastSearchResults[index];
  if (!place) return;
  hideSearchResults();
  loadWeatherForPlace({ ...place, source: 'search', searchQuery: appState.lastSearchQuery });
  $('#weather-view').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function focusSearchInput() {
  const input = $('#search-input');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  input.focus();
  input.select();
}

function toggleSaveSelectedPlace() {
  const place = appState.selectedPlace;
  if (!place) return;
  if (isPlaceSaved(place.id)) {
    removeSavedPlace(place.id);
  } else {
    const { id, name, region, latitude, longitude } = place;
    appState.savedPlaces.push({ id, name, region, latitude, longitude });
    persistSavedPlaces(appState.savedPlaces);
    renderSavedPlaces();
  }
  refreshSaveToggle();
}

function removeSavedPlace(placeId) {
  appState.savedPlaces = appState.savedPlaces.filter((place) => place.id !== placeId);
  persistSavedPlaces(appState.savedPlaces);
  renderSavedPlaces();
  refreshSaveToggle();
}

function selectSavedPlace(placeId) {
  const place = appState.savedPlaces.find((item) => item.id === placeId);
  if (!place) return;
  hideSearchResults();
  loadWeatherForPlace({ ...place, source: 'saved' });
}

/** 저장 버튼 표시만 갱신 (날씨를 다시 불러오지 않음) */
function refreshSaveToggle() {
  const button = document.querySelector('.place-header .save-toggle');
  if (!button || !appState.selectedPlace) return;
  const saved = isPlaceSaved(appState.selectedPlace.id);
  button.textContent = saved ? '★ 저장됨' : '☆ 저장';
  button.setAttribute('aria-pressed', String(saved));
}

function scrollToSavedPlaces() {
  $('#saved-places').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/* ---------- 6. 이벤트 연결 및 시작 ---------- */

/** data-action 이름 → 실행 함수. 새 동작은 여기에 추가합니다. */
const ACTION_HANDLERS = {
  'current-location': requestCurrentLocationWeather,
  'focus-search': focusSearchInput,
  'go-saved': scrollToSavedPlaces,
  'retry-weather': retryCurrentWeather,
  'retry-search': handleSearchSubmit,
  'toggle-save': toggleSaveSelectedPlace,
};

function handleDocumentClick(event) {
  const actionTarget = event.target.closest('[data-action]');
  if (actionTarget && ACTION_HANDLERS[actionTarget.dataset.action]) {
    ACTION_HANDLERS[actionTarget.dataset.action]();
    return;
  }
  const resultButton = event.target.closest('[data-result-index]');
  if (resultButton) {
    selectSearchResult(Number(resultButton.dataset.resultIndex));
    return;
  }
  const savedButton = event.target.closest('[data-saved-id]');
  if (savedButton) {
    selectSavedPlace(savedButton.dataset.savedId);
    return;
  }
  const removeButton = event.target.closest('[data-remove-id]');
  if (removeButton) removeSavedPlace(removeButton.dataset.removeId);
}

function initializeApp() {
  appState.savedPlaces = loadSavedPlaces();
  renderSavedPlaces();

  $('#search-form').addEventListener('submit', handleSearchSubmit);
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideSearchResults();
  });

  requestCurrentLocationWeather();
}

document.addEventListener('DOMContentLoaded', initializeApp);
