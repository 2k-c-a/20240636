/**
 * 지금 상영작 - 현재 상영 영화 / 가까운 영화관 탐색 웹앱
 *
 * 실제 데이터
 *  - 현재 상영 영화 : TMDB "Now Playing" API (한국 지역, 한국어)
 *  - 영화관 지점 위치: 카카오맵 JavaScript SDK (장소 검색 services 라이브러리)
 *  - 상영 시간       : 공개 API 가 없어 제공하지 않음 (각 영화관 예매 페이지로 연결)
 *
 * 구조 (위에서 아래로 의존)
 *  1. CONFIG / API 키 저장소
 *  2. 유틸리티
 *  3. 영화 데이터 소스   : createTmdbMovieDataSource
 *  4. 지도/장소 서비스   : createKakaoPlaceService (키 필요) / createOsmPlaceService (키 불필요, 기본값)
 *  5. 위치 해석기        : createLocationResolver (전략을 순서대로 시도)
 *  6. 영화관 서비스      : createTheaterService (비즈니스 규칙)
 *  7. 렌더링
 *  8. 이벤트 핸들러 / 초기화
 *
 * 화면 흐름
 *  - 영화 카드 클릭 → 영화 상세 패널 (예고편·평점·줄거리·출연)
 *  - 화면 오른쪽 아래 📍 버튼 → 가까운 영화관 패널 (영화와 무관하게 언제든 열림)
 *
 * 확장 방법
 *  - 다른 영화 API 사용: fetchNowShowingMovies() → { updatedAt, periodStart, periodEnd, movies } 를
 *    돌려주는 데이터 소스를 만들어 교체한다.
 *  - 영화관 브랜드 추가: THEATER_BRANDS 배열에 항목을 추가한다.
 *  - 위치 해석 방식 추가: { name, resolve(query) } 전략을 createLocationStrategies() 에 추가한다.
 */

/* =========================================================
 * 1. CONFIG / API 키 저장소
 * ======================================================= */
const CONFIG = {
  // 키를 코드에 직접 넣어도 되지만, git 에 올라가지 않도록 화면의 "API 키 설정"에서 입력하는 것을 권장
  tmdbApiKey: "",
  kakaoJsKey: "",

  tmdbBaseUrl: "https://api.themoviedb.org/3",
  tmdbImageBaseUrl: "https://image.tmdb.org/t/p/w342",
  tmdbRegion: "KR",
  tmdbLanguage: "ko-KR",
  tmdbMaxPages: 2,               // 한 페이지 20편
  tmdbBackdropBaseUrl: "https://image.tmdb.org/t/p/w780",
  tmdbProfileBaseUrl: "https://image.tmdb.org/t/p/w185",
  castLimit: 8,
  youtubeEmbedUrl: "https://www.youtube-nocookie.com/embed/",

  theaterSearchRadiusM: 20000,   // 영화관 검색 반경 20km (카카오 최대값)
  theaterListLimit: 15,
  geolocationTimeoutMs: 10000,

  // 키 없이 쓰는 OpenStreetMap 계열 서비스 (카카오 키가 없을 때 사용)
  nominatimUrl: "https://nominatim.openstreetmap.org",
  nominatimIntervalMs: 1100,     // Nominatim 이용 정책: 초당 1회 이하
  leafletCssUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css",
  leafletJsUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
  osmTileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
};

/** aliases: OpenStreetMap 의 이름·브랜드 태그에서 지점을 알아볼 때 쓰는 표기들 */
const THEATER_BRANDS = [
  { name: "CGV", keyword: "CGV", aliases: ["CGV", "씨지브이"], bookingUrl: "https://www.cgv.co.kr/" },
  { name: "롯데시네마", keyword: "롯데시네마", aliases: ["롯데시네마", "Lotte Cinema", "LOTTE CINEMA"], bookingUrl: "https://www.lottecinema.co.kr/" },
  { name: "메가박스", keyword: "메가박스", aliases: ["메가박스", "Megabox", "MEGABOX"], bookingUrl: "https://www.megabox.co.kr/" },
];

/**
 * 영화 목록 정렬 방식. 새 정렬은 항목을 추가하면 선택 메뉴에 자동으로 나타난다.
 * (TMDB popularity 는 전 세계 TMDB 이용 활동 기반 지표이며 국내 관객 수가 아님)
 */
const MIN_VOTES_FOR_RATING = 20; // 투표 수가 너무 적은 영화의 평점이 위로 튀지 않도록
const MOVIE_SORT_OPTIONS = {
  popularity: {
    label: "인기순",
    compare: (a, b) => (b.popularity ?? 0) - (a.popularity ?? 0),
  },
  rating: {
    label: "평점순",
    compare: (a, b) => {
      const score = (m) => ((m.voteCount ?? 0) >= MIN_VOTES_FOR_RATING ? m.rating ?? 0 : -1);
      return score(b) - score(a) || (b.voteCount ?? 0) - (a.voteCount ?? 0);
    },
  },
  latest: {
    label: "최신 개봉순",
    compare: (a, b) => (b.releaseDate || "").localeCompare(a.releaseDate || ""),
  },
  title: {
    label: "제목순",
    compare: (a, b) => a.title.localeCompare(b.title, "ko"),
  },
};
const DEFAULT_SORT_KEY = "popularity";

function sortMovies(movies, sortKey) {
  const option = MOVIE_SORT_OPTIONS[sortKey] || MOVIE_SORT_OPTIONS[DEFAULT_SORT_KEY];
  return [...movies].sort(option.compare);
}

const API_KEY_STORAGE_KEY = "nowShowing.apiKeys";

function loadApiKeys() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(API_KEY_STORAGE_KEY)) || {};
  } catch { /* 저장소 사용 불가 시 무시 */ }
  return {
    tmdbApiKey: saved.tmdbApiKey || CONFIG.tmdbApiKey,
    kakaoJsKey: saved.kakaoJsKey || CONFIG.kakaoJsKey,
  };
}

function saveApiKeys(keys) {
  try {
    localStorage.setItem(API_KEY_STORAGE_KEY, JSON.stringify(keys));
  } catch { /* 저장 실패 시 이번 세션에서만 사용 */ }
}

/* =========================================================
 * 2. 유틸리티
 * ======================================================= */
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "long", day: "numeric",
    weekday: "short", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function formatShortDate(dateText) {
  if (!dateText) return "";
  const date = new Date(`${dateText}T00:00:00`);
  return new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(date);
}

function formatDistance(meters) {
  const m = Number(meters);
  return m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`;
}

/** 두 좌표 사이의 직선 거리(m) - Haversine 공식 */
function calculateDistanceM(from, to) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function loadStylesheet(href) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error("스크립트를 불러오지 못했습니다."));
    document.head.appendChild(script);
  });
}

/** 포스터가 없는 영화용 SVG 대체 이미지 */
function createPosterPlaceholder(title) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 450">
    <rect width="300" height="450" fill="#232733"/>
    <text x="150" y="210" text-anchor="middle" font-size="64">🎬</text>
    <text x="150" y="270" text-anchor="middle" font-size="20" fill="#9aa1b3" font-family="sans-serif">${escapeHtml(title).slice(0, 14)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/* =========================================================
 * 3. 영화 데이터 소스 - TMDB
 * ======================================================= */
class MissingApiKeyError extends Error {}

function createTmdbMovieDataSource(apiKey) {
  // v4 읽기 액세스 토큰(eyJ...)과 v3 API 키 모두 지원
  const isBearerToken = apiKey?.startsWith("eyJ");
  const detailCache = new Map();

  async function requestTmdb(path, params = {}) {
    if (!apiKey) throw new MissingApiKeyError("TMDB API 키가 설정되지 않았습니다.");
    const url = new URL(`${CONFIG.tmdbBaseUrl}${path}`);
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    if (!isBearerToken) url.searchParams.set("api_key", apiKey);

    const response = await fetch(url, {
      headers: isBearerToken ? { Authorization: `Bearer ${apiKey}` } : {},
    });
    if (response.status === 401) throw new MissingApiKeyError("TMDB API 키가 올바르지 않습니다.");
    if (!response.ok) throw new Error(`영화 정보 서버 오류 (${response.status})`);
    return response.json();
  }

  function toMovie(raw) {
    return {
      id: raw.id,
      title: raw.title || raw.original_title,
      releaseDate: raw.release_date,
      rating: raw.vote_average,
      voteCount: raw.vote_count,
      popularity: raw.popularity,
      overview: raw.overview,
      posterUrl: raw.poster_path ? `${CONFIG.tmdbImageBaseUrl}${raw.poster_path}` : null,
    };
  }

  return {
    async fetchNowShowingMovies() {
      const baseParams = { language: CONFIG.tmdbLanguage, region: CONFIG.tmdbRegion };
      const first = await requestTmdb("/movie/now_playing", { ...baseParams, page: 1 });
      const pageCount = Math.min(first.total_pages || 1, CONFIG.tmdbMaxPages);
      const rest = await Promise.all(
        Array.from({ length: pageCount - 1 }, (_, i) =>
          requestTmdb("/movie/now_playing", { ...baseParams, page: i + 2 }))
      );

      const seen = new Set();
      const movies = [first, ...rest]
        .flatMap((page) => page.results || [])
        .filter((raw) => !seen.has(raw.id) && seen.add(raw.id))
        .map(toMovie);

      return {
        updatedAt: new Date(),               // 서버에서 받아온 시점
        periodStart: first.dates?.minimum,   // TMDB 가 정의한 현재 상영 기간
        periodEnd: first.dates?.maximum,
        movies,
      };
    },

    /** 영화 상세: 기본 정보 + 예고편 + 출연/감독 + 국내 관람 등급 (요청 1회) */
    async fetchMovieDetails(movieId) {
      if (detailCache.has(movieId)) return detailCache.get(movieId);
      const raw = await requestTmdb(`/movie/${movieId}`, {
        language: CONFIG.tmdbLanguage,
        append_to_response: "videos,credits,release_dates",
        include_video_language: "ko,en,null",
      });
      const detail = toMovieDetail(raw);
      detailCache.set(movieId, detail);
      return detail;
    },
  };
}

/** 예고편 우선순위: 한국어 공식 예고편 → 한국어 영상 → 영어 공식 예고편 → 그 밖의 YouTube 영상 */
function pickTrailer(videos = []) {
  const youtube = videos.filter((v) => v.site === "YouTube");
  const rank = (v) =>
    (v.iso_639_1 === "ko" ? 0 : 10) + (v.type === "Trailer" ? 0 : v.type === "Teaser" ? 2 : 5) + (v.official ? 0 : 1);
  return [...youtube].sort((a, b) => rank(a) - rank(b))[0] || null;
}

function pickKoreanCertification(releaseDates = []) {
  const kr = releaseDates.find((r) => r.iso_3166_1 === "KR");
  return kr?.release_dates.map((d) => d.certification).find(Boolean) || "";
}

function toMovieDetail(raw) {
  const crew = raw.credits?.crew || [];
  const trailer = pickTrailer(raw.videos?.results);
  return {
    id: raw.id,
    title: raw.title || raw.original_title,
    originalTitle: raw.original_title,
    tagline: raw.tagline,
    overview: raw.overview,
    releaseDate: raw.release_date,
    runtime: raw.runtime,
    genres: (raw.genres || []).map((g) => g.name),
    rating: raw.vote_average,
    voteCount: raw.vote_count,
    certification: pickKoreanCertification(raw.release_dates?.results),
    posterUrl: raw.poster_path ? `${CONFIG.tmdbImageBaseUrl}${raw.poster_path}` : null,
    backdropUrl: raw.backdrop_path ? `${CONFIG.tmdbBackdropBaseUrl}${raw.backdrop_path}` : null,
    directors: crew.filter((c) => c.job === "Director").map((c) => c.name),
    cast: (raw.credits?.cast || []).slice(0, CONFIG.castLimit).map((c) => ({
      name: c.name,
      character: c.character,
      profileUrl: c.profile_path ? `${CONFIG.tmdbProfileBaseUrl}${c.profile_path}` : null,
    })),
    trailer: trailer && { key: trailer.key, name: trailer.name },
    tmdbUrl: `https://www.themoviedb.org/movie/${raw.id}`,
  };
}

/* =========================================================
 * 4. 지도/장소 서비스 - 카카오맵 SDK
 * ======================================================= */
function createKakaoPlaceService(jsKey) {
  let sdkPromise = null;
  let map = null;
  let markers = [];

  function ensureSdkLoaded() {
    if (!jsKey) return Promise.reject(new MissingApiKeyError("카카오 JavaScript 키가 설정되지 않았습니다."));
    if (!sdkPromise) {
      sdkPromise = loadScript(`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(jsKey)}&libraries=services&autoload=false`)
        .then(() => new Promise((resolve, reject) => {
          if (!window.kakao?.maps) {
            reject(new Error("카카오맵 SDK 초기화 실패 (키 또는 등록 도메인을 확인하세요)."));
            return;
          }
          window.kakao.maps.load(resolve);
        }))
        .catch((error) => {
          sdkPromise = null;
          throw new Error(`카카오맵을 불러오지 못했습니다. 키와 등록 도메인(${location.origin})을 확인하세요.`, { cause: error });
        });
    }
    return sdkPromise;
  }

  function searchKeyword(keyword, options = {}) {
    return new Promise((resolve, reject) => {
      const places = new window.kakao.maps.services.Places();
      places.keywordSearch(keyword, (data, status) => {
        const { Status } = window.kakao.maps.services;
        if (status === Status.OK) resolve(data);
        else if (status === Status.ZERO_RESULT) resolve([]);
        else reject(new Error("장소 검색 중 오류가 발생했습니다."));
      }, options);
    });
  }

  function searchAddress(query) {
    return new Promise((resolve) => {
      const geocoder = new window.kakao.maps.services.Geocoder();
      geocoder.addressSearch(query, (data, status) => {
        resolve(status === window.kakao.maps.services.Status.OK ? data : []);
      });
    });
  }

  return {
    ensureSdkLoaded,

    /** 지명·역·건물명 → 좌표 */
    async findPlaceByKeyword(query) {
      await ensureSdkLoaded();
      const [first] = await searchKeyword(query);
      return first ? { lat: Number(first.y), lng: Number(first.x), label: first.place_name } : null;
    },

    /** 도로명/지번 주소 → 좌표 */
    async findPlaceByAddress(query) {
      await ensureSdkLoaded();
      const [first] = await searchAddress(query);
      return first ? { lat: Number(first.y), lng: Number(first.x), label: first.address_name } : null;
    },

    /** 좌표 → 사람이 읽을 수 있는 주소 (실패 시 null) */
    async describeCoordinates(lat, lng) {
      await ensureSdkLoaded();
      return new Promise((resolve) => {
        const geocoder = new window.kakao.maps.services.Geocoder();
        geocoder.coord2Address(lng, lat, (data, status) => {
          if (status !== window.kakao.maps.services.Status.OK || !data[0]) return resolve(null);
          resolve(data[0].road_address?.address_name || data[0].address?.address_name || null);
        });
      });
    },

    /** 기준 위치 주변의 특정 브랜드 영화관 지점 검색 (거리순) */
    async findTheatersNear(origin, brand) {
      await ensureSdkLoaded();
      const results = await searchKeyword(brand.keyword, {
        location: new window.kakao.maps.LatLng(origin.lat, origin.lng),
        radius: CONFIG.theaterSearchRadiusM,
        sort: window.kakao.maps.services.SortBy.DISTANCE,
      });
      return results
        .filter((p) => p.category_name.includes("영화관") && p.place_name.includes(brand.keyword))
        .map((p) => ({
          id: p.id,
          brand: brand.name,
          branch: p.place_name.replace(brand.keyword, "").trim() || p.place_name,
          placeName: p.place_name,
          address: p.road_address_name || p.address_name,
          phone: p.phone,
          lat: Number(p.y),
          lng: Number(p.x),
          distanceM: Number(p.distance),
          placeUrl: p.place_url,
          bookingUrl: brand.bookingUrl,
        }));
    },

    /** 지도에 기준 위치와 영화관 마커 표시 */
    async showOnMap(container, origin, theaters, nearestId) {
      await ensureSdkLoaded();
      const { maps } = window.kakao;
      const center = new maps.LatLng(origin.lat, origin.lng);
      if (!map) {
        map = new maps.Map(container, { center, level: 6 });
      } else {
        map.relayout();
      }
      markers.forEach((m) => m.setMap(null));
      markers = [];

      const bounds = new maps.LatLngBounds();
      bounds.extend(center);
      markers.push(new maps.Marker({ map, position: center, title: origin.label }));
      markers.push(new maps.CustomOverlay({
        map, position: center, yAnchor: 2.6,
        content: `<div class="map-label is-origin">내 위치</div>`,
      }));

      theaters.forEach((t) => {
        const pos = new maps.LatLng(t.lat, t.lng);
        bounds.extend(pos);
        markers.push(new maps.CustomOverlay({
          map, position: pos,
          content: `<div class="map-label ${t.id === nearestId ? "is-nearest" : ""}">${escapeHtml(t.placeName)}</div>`,
        }));
      });
      map.setBounds(bounds);
    },
  };
}

/* ---------------------------------------------------------
 * 4-2. 지도/장소 서비스 - OpenStreetMap (API 키 불필요)
 *      위치·영화관 검색: Nominatim / 지도: Leaflet + OSM 타일
 *      createKakaoPlaceService 와 같은 메서드 이름을 제공하므로 교체해서 쓸 수 있다.
 *      (findPlaceByAddress 는 없음 → 주소도 findPlaceByKeyword 에서 함께 처리)
 * ------------------------------------------------------- */
function createOsmPlaceService() {
  let leafletPromise = null;
  let map = null;
  let layer = null;

  async function requestJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw new Error(`지도 서버 응답 오류 (${response.status})`);
    return response.json();
  }

  function findBrand(tags) {
    const names = [tags.brand, tags["brand:ko"], tags["brand:en"], tags.name, tags["name:ko"], tags["name:en"]]
      .filter(Boolean).join(" ").toLowerCase();
    return THEATER_BRANDS.find((b) => b.aliases.some((alias) => names.includes(alias.toLowerCase())));
  }

  /** Nominatim address 객체 → "서울특별시 강남구 역삼동 강남대로" 형태 */
  function buildAddress(address = {}) {
    return [
      address.city || address.province,
      address.borough || address.county || address.city_district,
      address.quarter || address.suburb || address.neighbourhood,
      address.road,
      address.house_number,
    ].filter(Boolean).join(" ");
  }

  /** 이름에서 브랜드를 뺀 지점명. 이름이 브랜드뿐이면 동 이름을 지점명 대신 사용 */
  function toBranchName(brand, tags, address = {}) {
    const name = tags["name:ko"] || tags.name || "";
    const alias = brand.aliases.find((a) => name.toLowerCase().includes(a.toLowerCase()));
    const stripped = alias ? name.replace(new RegExp(alias, "i"), "").replace(/[()㈜]/g, "").trim() : "";
    if (stripped && !/^씨제이/.test(stripped)) return stripped;
    const area = address.quarter || address.suburb || address.neighbourhood || address.borough || "";
    return area ? `(${area})` : "";
  }

  function ensureLeafletLoaded() {
    if (!leafletPromise) {
      loadStylesheet(CONFIG.leafletCssUrl);
      leafletPromise = loadScript(CONFIG.leafletJsUrl).catch((error) => {
        leafletPromise = null;
        throw error;
      });
    }
    return leafletPromise;
  }

  return {
    async findPlaceByKeyword(query) {
      const url = `${CONFIG.nominatimUrl}/search?format=jsonv2&limit=1&countrycodes=kr&accept-language=ko&q=${encodeURIComponent(query)}`;
      const [first] = await requestJson(url);
      return first ? { lat: Number(first.lat), lng: Number(first.lon), label: first.name || first.display_name.split(",")[0] } : null;
    },

    async describeCoordinates(lat, lng) {
      const url = `${CONFIG.nominatimUrl}/reverse?format=jsonv2&zoom=16&accept-language=ko&lat=${lat}&lon=${lng}`;
      const data = await requestJson(url);
      const a = data.address || {};
      return [a.city || a.province, a.borough || a.city_district, a.quarter || a.suburb || a.neighbourhood]
        .filter(Boolean).join(" ") || null;
    },

    /** 기준 위치 반경 안의 특정 브랜드 영화관 지점 (Nominatim 영역 제한 검색) */
    async findTheatersNear(origin, brand) {
      const radius = CONFIG.theaterSearchRadiusM;
      const dLat = radius / 111000;
      const dLng = radius / (111000 * Math.cos((origin.lat * Math.PI) / 180));
      const viewbox = [origin.lng - dLng, origin.lat + dLat, origin.lng + dLng, origin.lat - dLat].join(",");
      const url = `${CONFIG.nominatimUrl}/search?format=jsonv2&limit=40&countrycodes=kr&accept-language=ko`
        + `&addressdetails=1&extratags=1&namedetails=1&bounded=1&viewbox=${viewbox}&q=${encodeURIComponent(brand.keyword)}`;
      const results = await requestJson(url);

      return results.flatMap((place) => {
        if (place.category !== "amenity" || place.type !== "cinema") return [];
        const tags = { ...(place.namedetails || {}), ...(place.extratags || {}) };
        if (findBrand({ ...tags, name: place.name }) !== brand) return [];
        const lat = Number(place.lat);
        const lng = Number(place.lon);
        const distanceM = calculateDistanceM(origin, { lat, lng });
        if (distanceM > radius) return [];
        const branch = toBranchName(brand, { ...tags, name: place.name }, place.address);
        return [{
          id: `${place.osm_type}/${place.osm_id}`,
          brand: brand.name,
          branch,
          placeName: `${brand.name} ${branch}`,
          address: buildAddress(place.address),
          phone: tags.phone || tags["contact:phone"] || "",
          lat, lng, distanceM,
          placeUrl: `https://www.openstreetmap.org/${place.osm_type}/${place.osm_id}`,
          bookingUrl: brand.bookingUrl,
        }];
      });
    },

    /** Nominatim 이용 정책(초당 1회)을 지키기 위해 브랜드를 차례로 검색 */
    async findTheatersNearAllBrands(origin) {
      const all = [];
      for (const [i, brand] of THEATER_BRANDS.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, CONFIG.nominatimIntervalMs));
        all.push(...await this.findTheatersNear(origin, brand));
      }
      // OSM 에는 같은 지점이 점·건물로 두 번 등록된 경우가 있어, 같은 브랜드가 150m 안에 있으면 하나만 남김
      return all.filter((t, i) => !all.slice(0, i).some((prev) =>
        prev.brand === t.brand && calculateDistanceM(prev, t) < 150));
    },

    async showOnMap(container, origin, theaters, nearestId) {
      await ensureLeafletLoaded();
      const L = window.L;
      if (!map) {
        map = L.map(container);
        L.tileLayer(CONFIG.osmTileUrl, {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);
        layer = L.layerGroup().addTo(map);
      }
      map.invalidateSize();
      layer.clearLayers();

      const label = (text, cls) => L.divIcon({ className: "", html: `<div class="map-label ${cls}">${escapeHtml(text)}</div>`, iconSize: null });
      L.marker([origin.lat, origin.lng], { icon: label("내 위치", "is-origin") }).addTo(layer);
      theaters.forEach((t) => {
        L.marker([t.lat, t.lng], { icon: label(t.placeName, t.id === nearestId ? "is-nearest" : "") }).addTo(layer);
      });
      const points = [[origin.lat, origin.lng], ...theaters.map((t) => [t.lat, t.lng])];
      map.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
    },
  };
}

/* =========================================================
 * 5. 위치 해석기 - 입력 문자열 → { lat, lng, label } | null
 * ======================================================= */
function createLocationStrategies(placeService) {
  const coordinateStrategy = {
    name: "coordinates",
    async resolve(query) {
      const match = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
      if (!match) return null;
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
      return { lat, lng, label: `좌표 (${lat}, ${lng})` };
    },
  };
  const addressStrategy = placeService.findPlaceByAddress
    && { name: "address", resolve: (q) => placeService.findPlaceByAddress(q) };
  const keywordStrategy = { name: "keyword", resolve: (q) => placeService.findPlaceByKeyword(q) };

  return [coordinateStrategy, addressStrategy, keywordStrategy].filter(Boolean);
}

/** 브라우저 위치 정보 → { lat, lng, label } (거부·실패 시 reason 이 담긴 에러) */
class CurrentLocationError extends Error {
  constructor(reason, message) {
    super(message);
    this.reason = reason; // "unsupported" | "denied" | "unavailable" | "timeout"
  }
}

function requestCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new CurrentLocationError("unsupported", "이 브라우저는 위치 정보를 지원하지 않습니다."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, label: "현재 위치" }),
      (error) => {
        const reasons = {
          [error.PERMISSION_DENIED]: ["denied", "위치 정보 접근이 허용되지 않았습니다."],
          [error.POSITION_UNAVAILABLE]: ["unavailable", "현재 위치를 확인할 수 없습니다."],
          [error.TIMEOUT]: ["timeout", "위치 확인 시간이 초과되었습니다."],
        };
        const [reason, message] = reasons[error.code] || ["unavailable", "현재 위치를 확인할 수 없습니다."];
        reject(new CurrentLocationError(reason, message));
      },
      { enableHighAccuracy: false, timeout: CONFIG.geolocationTimeoutMs, maximumAge: 5 * 60 * 1000 }
    );
  });
}

function createLocationResolver(strategies) {
  return {
    async resolveLocation(query) {
      if (!query?.trim()) return null;
      for (const strategy of strategies) {
        const result = await strategy.resolve(query.trim());
        if (result) return result;
      }
      return null;
    },
  };
}

/* =========================================================
 * 6. 영화관 서비스 - 비즈니스 규칙
 *    - 같은 브랜드라도 지점은 각각 하나의 영화관으로 취급한다.
 *    - 비교 대상은 멀티플렉스 브랜드(THEATER_BRANDS)의 지점으로 한정한다.
 * ======================================================= */
function createTheaterService(placeService) {
  return {
    async findTheatersSortedByDistance(origin) {
      // 한 번에 모든 브랜드를 찾는 서비스(OSM)는 그대로, 브랜드별 검색 서비스(카카오)는 브랜드마다 호출
      const perBrand = placeService.findTheatersNearAllBrands
        ? [await placeService.findTheatersNearAllBrands(origin)]
        : await Promise.all(THEATER_BRANDS.map((brand) => placeService.findTheatersNear(origin, brand)));
      const unique = new Map();
      perBrand.flat().forEach((t) => unique.set(t.id, t));
      return [...unique.values()]
        .sort((a, b) => a.distanceM - b.distanceM)
        .slice(0, CONFIG.theaterListLimit);
    },

    pickNearestTheater(theaters) {
      return theaters[0] || null;
    },
  };
}

/* =========================================================
 * 7. 렌더링
 * ======================================================= */
const elements = {
  lastUpdated: document.getElementById("lastUpdated"),
  refreshButton: document.getElementById("refreshButton"),
  openSettingsButton: document.getElementById("openSettingsButton"),
  statusBox: document.getElementById("statusBox"),
  movieGrid: document.getElementById("movieGrid"),
  sortSelect: document.getElementById("sortSelect"),

  settingsPanel: document.getElementById("settingsPanel"),
  settingsForm: document.getElementById("settingsForm"),
  tmdbKeyInput: document.getElementById("tmdbKeyInput"),
  kakaoKeyInput: document.getElementById("kakaoKeyInput"),
  closeSettingsButton: document.getElementById("closeSettingsButton"),
  originHint: document.getElementById("originHint"),

  panel: document.getElementById("theaterPanel"),
  theaterFab: document.getElementById("theaterFab"),

  detailPanel: document.getElementById("movieDetailPanel"),
  detailTitle: document.getElementById("detailTitle"),
  detailContent: document.getElementById("detailContent"),
  closeDetailButton: document.getElementById("closeDetailButton"),
  closePanelButton: document.getElementById("closePanelButton"),
  nearestForm: document.getElementById("nearestForm"),
  manualLocationButton: document.getElementById("manualLocationButton"),
  locationInput: document.getElementById("locationInput"),
  nearestResult: document.getElementById("nearestResult"),
  theaterMap: document.getElementById("theaterMap"),
  theaterList: document.getElementById("theaterList"),
};

const appState = {
  movies: [],
  selectedMovie: null,
  sortKey: DEFAULT_SORT_KEY,
  isSearchingTheaters: false,
  lastSearch: null,        // { query, origin, theaters }
  geolocationDenied: false, // 한 번 거부되면 다시 묻지 않고 직접 입력을 보여줌
};

function renderLastUpdated({ updatedAt, periodStart, periodEnd } = {}) {
  if (!updatedAt) {
    elements.lastUpdated.textContent = "갱신 시점을 확인할 수 없습니다.";
    return;
  }
  const period = periodStart && periodEnd
    ? ` · 상영 기준 ${formatShortDate(periodStart)}~${formatShortDate(periodEnd)}` : "";
  elements.lastUpdated.innerHTML =
    `마지막 갱신: <strong><time datetime="${updatedAt.toISOString()}">${formatDateTime(updatedAt)}</time></strong>${period}`;
}

function renderLoadingSkeleton(count = 10) {
  hideStatusBox();
  elements.movieGrid.innerHTML = Array.from({ length: count }, () => `
    <li><div class="movie-card is-skeleton">
      <div class="movie-poster"></div>
      <div class="movie-info"><div class="skeleton-line"></div><div class="skeleton-line short"></div></div>
    </div></li>`).join("");
}

function createMovieCardHtml(movie) {
  const posterSrc = movie.posterUrl || createPosterPlaceholder(movie.title);
  const meta = [
    movie.releaseDate ? `${formatShortDate(movie.releaseDate)} 개봉` : "",
    movie.rating ? `★ ${movie.rating.toFixed(1)}` : "",
  ].filter(Boolean).join(" · ");
  return `
    <li>
      <button type="button" class="movie-card" data-movie-id="${movie.id}"
              aria-label="${escapeHtml(movie.title)} 상세 정보 보기">
        <img class="movie-poster" src="${posterSrc}" alt="${escapeHtml(movie.title)} 포스터" loading="lazy" />
        <div class="movie-info">
          <h3 class="movie-title">${escapeHtml(movie.title)}</h3>
          <p class="movie-meta">${escapeHtml(meta)}</p>
        </div>
      </button>
    </li>`;
}

function renderSortOptions() {
  elements.sortSelect.innerHTML = Object.entries(MOVIE_SORT_OPTIONS)
    .map(([key, option]) => `<option value="${key}">${escapeHtml(option.label)}</option>`).join("");
  elements.sortSelect.value = appState.sortKey;
}

function renderSortedMovieList() {
  if (appState.movies.length) renderMovieList(sortMovies(appState.movies, appState.sortKey));
}

function renderMovieList(movies) {
  hideStatusBox();
  elements.movieGrid.innerHTML = movies.map(createMovieCardHtml).join("");
  elements.movieGrid.querySelectorAll(".movie-poster").forEach((img, i) => {
    img.addEventListener("error", () => { img.src = createPosterPlaceholder(movies[i].title); }, { once: true });
  });
}

function showStatusBox({ type, icon, title, message, actions = [] }) {
  elements.movieGrid.innerHTML = "";
  elements.statusBox.hidden = false;
  elements.statusBox.className = `status-box ${type === "error" ? "is-error" : ""}`;
  elements.statusBox.setAttribute("role", type === "error" ? "alert" : "status");
  elements.statusBox.innerHTML = `
    <div class="status-icon" aria-hidden="true">${icon}</div>
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(message)}</p>
    <div class="status-actions">
      ${actions.map((a) => `<button type="button" class="btn ${a.primary ? "btn-primary" : "btn-ghost"}" data-action="${a.action}">${escapeHtml(a.label)}</button>`).join("")}
    </div>`;
}

function hideStatusBox() {
  elements.statusBox.hidden = true;
  elements.statusBox.innerHTML = "";
}

function renderEmptyState() {
  showStatusBox({
    type: "empty", icon: "🎞️",
    title: "현재 상영 중인 영화가 없습니다",
    message: "상영 정보가 등록되면 이곳에 표시됩니다.",
    actions: [{ action: "retry", label: "다시 확인", primary: true }],
  });
}

function renderErrorState(error) {
  const needsKey = error instanceof MissingApiKeyError;
  showStatusBox({
    type: "error", icon: needsKey ? "🔑" : "⚠️",
    title: needsKey ? "API 키 설정이 필요합니다" : "영화 정보를 불러오지 못했습니다",
    message: error?.message || "잠시 후 다시 시도해 주세요.",
    actions: needsKey
      ? [{ action: "settings", label: "API 키 설정", primary: true }]
      : [{ action: "retry", label: "다시 시도", primary: true }],
  });
}

/* ---------- 영화 상세 ---------- */
function formatRuntime(minutes) {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}시간${m ? ` ${m}분` : ""}` : `${m}분`;
}

function createRatingHtml(rating, voteCount) {
  if (!voteCount) return `<p class="detail-rating is-empty">아직 평점이 없습니다</p>`;
  const percent = Math.round((rating / 10) * 100);
  return `
    <div class="detail-rating" aria-label="평점 10점 만점에 ${rating.toFixed(1)}점">
      <span class="rating-stars" style="--rating:${percent}%" aria-hidden="true">★★★★★</span>
      <strong>${rating.toFixed(1)}</strong><span class="rating-max">/ 10</span>
      <span class="rating-count">${voteCount.toLocaleString("ko-KR")}명 평가 · TMDB</span>
    </div>`;
}

function createTrailerHtml(trailer) {
  if (!trailer) return `<div class="detail-trailer is-empty"><p>등록된 예고편이 없습니다.</p></div>`;
  return `
    <div class="detail-trailer">
      <iframe src="${CONFIG.youtubeEmbedUrl}${encodeURIComponent(trailer.key)}?rel=0"
              title="${escapeHtml(trailer.name)}" loading="lazy" allowfullscreen
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"></iframe>
    </div>`;
}

function createCastHtml(cast) {
  if (!cast.length) return "";
  return `
    <section class="detail-section">
      <h3>출연</h3>
      <ul class="cast-list">
        ${cast.map((p) => `
          <li class="cast-item">
            ${p.profileUrl
              ? `<img src="${p.profileUrl}" alt="" loading="lazy" />`
              : `<div class="cast-avatar" aria-hidden="true">👤</div>`}
            <span class="cast-name">${escapeHtml(p.name)}</span>
            <span class="cast-role">${escapeHtml(p.character)}</span>
          </li>`).join("")}
      </ul>
    </section>`;
}

function renderMovieDetailLoading(movie) {
  elements.detailTitle.textContent = movie.title;
  elements.detailContent.innerHTML = `<p class="list-caption">상세 정보를 불러오는 중…</p>`;
}

function renderMovieDetailError(error) {
  elements.detailContent.innerHTML = `
    <div class="status-box is-error">
      <div class="status-icon" aria-hidden="true">⚠️</div>
      <h3>상세 정보를 불러오지 못했습니다</h3>
      <p>${escapeHtml(error.message)}</p>
    </div>`;
}

function renderMovieDetail(detail) {
  elements.detailTitle.textContent = detail.title;
  const facts = [
    detail.certification && `<span class="cert-badge">${escapeHtml(detail.certification)}</span>`,
    detail.releaseDate && `${escapeHtml(detail.releaseDate.replaceAll("-", "."))} 개봉`,
    formatRuntime(detail.runtime),
    detail.genres.join(", "),
  ].filter(Boolean).join(`<span class="dot" aria-hidden="true">·</span>`);
  const posterSrc = detail.posterUrl || createPosterPlaceholder(detail.title);

  elements.detailContent.innerHTML = `
    ${detail.backdropUrl ? `<div class="detail-backdrop" style="background-image:url('${detail.backdropUrl}')"></div>` : ""}
    <div class="detail-hero">
      <img class="detail-poster" src="${posterSrc}" alt="${escapeHtml(detail.title)} 포스터" />
      <div class="detail-summary">
        ${detail.originalTitle && detail.originalTitle !== detail.title
          ? `<p class="detail-original">${escapeHtml(detail.originalTitle)}</p>` : ""}
        ${detail.tagline ? `<p class="detail-tagline">“${escapeHtml(detail.tagline)}”</p>` : ""}
        <p class="detail-facts">${facts}</p>
        ${createRatingHtml(detail.rating, detail.voteCount)}
        ${detail.directors.length ? `<p class="detail-director">감독 <strong>${escapeHtml(detail.directors.join(", "))}</strong></p>` : ""}
      </div>
    </div>

    <section class="detail-section">
      <h3>예고편</h3>
      ${createTrailerHtml(detail.trailer)}
    </section>

    <section class="detail-section">
      <h3>줄거리</h3>
      <p class="detail-overview">${escapeHtml(detail.overview || "등록된 줄거리가 없습니다.")}</p>
    </section>

    ${createCastHtml(detail.cast)}

    <div class="detail-actions">
      <button type="button" class="btn btn-primary" data-action="find-theater">📍 가까운 영화관 찾기</button>
      <a class="btn btn-ghost" href="${detail.tmdbUrl}" target="_blank" rel="noopener">TMDB에서 보기</a>
    </div>`;
}

function renderTheaterSearchNotice() {
  elements.theaterList.innerHTML = `
    <p class="list-caption">현재 위치 주변 CGV·롯데시네마·메가박스 지점을 가까운 순으로 보여드립니다.
    지점별 상영 여부와 시간은 공개 API가 없어 각 영화관 예매 페이지에서 확인해 주세요.</p>`;
}

function createTheaterItemHtml(theater, nearestId) {
  const isNearest = theater.id === nearestId;
  return `
    <article class="theater-item ${isNearest ? "is-nearest" : ""}">
      <div class="theater-head">
        <span class="brand-badge" data-brand="${escapeHtml(theater.brand)}">${escapeHtml(theater.brand)}</span>
        <span class="theater-branch">${escapeHtml(theater.branch)}</span>
        ${isNearest ? `<span class="nearest-tag">가장 가까움</span>` : ""}
        <span class="theater-distance">${formatDistance(theater.distanceM)}</span>
      </div>
      <p class="theater-address">${escapeHtml(theater.address)}${theater.phone ? ` · ${escapeHtml(theater.phone)}` : ""}</p>
      <div class="theater-links">
        <a href="${escapeHtml(theater.placeUrl)}" target="_blank" rel="noopener">지도에서 보기</a>
        <a href="${escapeHtml(theater.bookingUrl)}" target="_blank" rel="noopener">${escapeHtml(theater.brand)} 상영시간·예매</a>
      </div>
    </article>`;
}

function renderTheaterList(theaters, nearestId) {
  const brandCount = new Set(theaters.map((t) => t.brand)).size;
  elements.theaterList.innerHTML = `
    <p class="list-caption">반경 ${CONFIG.theaterSearchRadiusM / 1000}km 안 ${brandCount}개 브랜드 · ${theaters.length}개 지점 (가까운 순)</p>
    ${theaters.map((t) => createTheaterItemHtml(t, nearestId)).join("")}`;
}

function renderNearestResult({ status, nearest, origin, query, message }) {
  const box = elements.nearestResult;
  box.hidden = false;
  box.classList.toggle("is-warning", status !== "found" && status !== "searching");

  const templates = {
    locating: () => `<p>📡 현재 위치를 확인하는 중… 브라우저에서 위치 접근을 <strong>허용</strong>하면 가장 가까운 영화관을 바로 보여드려요.</p>`,
    locationDenied: () => `<p><strong>${escapeHtml(message)}</strong></p>
      <p>아래에 현재 위치를 직접 입력해 주세요.</p>`,
    searching: () => `<p>"${escapeHtml(query)}" 주변 영화관을 찾는 중…</p>`,
    locationNotFound: () => `<p><strong>입력한 위치를 찾을 수 없습니다.</strong></p>
      <p>가장 가까운 영화관을 확정할 수 없어요. 역·건물 이름, 주소 또는 "위도,경도"로 다시 입력해 주세요.</p>`,
    noTheaters: () => `<p><strong>반경 ${CONFIG.theaterSearchRadiusM / 1000}km 안에 영화관 지점이 없습니다.</strong></p>
      <p>비교할 지점이 없어 가장 가까운 영화관을 표시하지 않습니다.</p>`,
    error: () => `<p><strong>영화관을 검색하지 못했습니다.</strong></p><p>${escapeHtml(message)}</p>`,
    found: () => `
      <p>📍 <strong>${escapeHtml(origin.label)}</strong> 기준 가장 가까운 영화관</p>
      <p><strong>${escapeHtml(nearest.placeName)}</strong> · 약 ${formatDistance(nearest.distanceM)} (직선 거리)</p>
      <p class="theater-address">${escapeHtml(nearest.address)}</p>`,
  };
  box.innerHTML = templates[status]?.() || "";
}

function resetTheaterPanel() {
  elements.nearestResult.hidden = true;
  elements.nearestResult.innerHTML = "";
  elements.theaterMap.hidden = true;
  hideManualLocationForm();
  renderTheaterSearchNotice();
}

/** 위치 직접 입력 폼 표시 (위치 권한 거부·실패 또는 사용자가 다른 위치를 원할 때) */
function showManualLocationForm({ focus = true } = {}) {
  elements.nearestForm.hidden = false;
  elements.manualLocationButton.hidden = true;
  if (focus) elements.locationInput.focus();
}

function hideManualLocationForm() {
  elements.nearestForm.hidden = true;
  elements.manualLocationButton.hidden = false;
}

function fillSettingsForm() {
  const keys = loadApiKeys();
  elements.tmdbKeyInput.value = keys.tmdbApiKey;
  elements.kakaoKeyInput.value = keys.kakaoJsKey;
  elements.originHint.textContent = location.origin;
}

/* =========================================================
 * 8. 이벤트 핸들러 / 초기화
 * ======================================================= */
let movieDataSource;
let placeService;
let theaterService;
let locationResolver;

function createServices() {
  const keys = loadApiKeys();
  movieDataSource = createTmdbMovieDataSource(keys.tmdbApiKey);
  // 카카오 키가 있으면 카카오(국내 데이터가 더 정확), 없으면 키가 필요 없는 OpenStreetMap
  placeService = keys.kakaoJsKey ? createKakaoPlaceService(keys.kakaoJsKey) : createOsmPlaceService();
  theaterService = createTheaterService(placeService);
  locationResolver = createLocationResolver(createLocationStrategies(placeService));
}

async function loadAndShowMovies() {
  renderLoadingSkeleton();
  elements.lastUpdated.textContent = "갱신 정보를 불러오는 중…";
  try {
    const result = await movieDataSource.fetchNowShowingMovies();
    appState.movies = result.movies;
    renderLastUpdated(result);
    result.movies.length ? renderSortedMovieList() : renderEmptyState();
  } catch (error) {
    appState.movies = [];
    renderLastUpdated();
    renderErrorState(error);
  }
}

/* ---------- 영화 상세 패널 ---------- */
async function openMovieDetail(movieId) {
  const movie = appState.movies.find((m) => String(m.id) === String(movieId));
  if (!movie) return;
  appState.selectedMovie = movie;
  renderMovieDetailLoading(movie);
  elements.detailPanel.showModal();
  elements.detailPanel.querySelector(".sheet-inner").scrollTop = 0;

  try {
    const detail = await movieDataSource.fetchMovieDetails(movie.id);
    if (appState.selectedMovie?.id === movie.id && elements.detailPanel.open) renderMovieDetail(detail);
  } catch (error) {
    renderMovieDetailError(error);
  }
}

function closeMovieDetail() {
  elements.detailPanel.close();
  handleMovieDetailClosed(); // 예고편을 즉시 멈춤 (Esc·바깥 클릭은 close 이벤트로 처리)
}

/** 상세 창이 닫히면 예고편 재생을 멈추기 위해 내용을 비움 */
function handleMovieDetailClosed() {
  // close 이벤트는 늦게 도착할 수 있으므로, 그 사이 다시 열렸다면 비우지 않음
  if (elements.detailPanel.open) return;
  appState.selectedMovie = null;
  elements.detailContent.innerHTML = "";
}

function handleMovieDetailClick(event) {
  if (event.target.closest('[data-action="find-theater"]')) {
    closeMovieDetail();
    openTheaterPanel();
  }
}

/* ---------- 가까운 영화관 패널 (화면 구석 버튼으로 열림) ---------- */
function openTheaterPanel() {
  elements.panel.showModal();
  if (appState.isSearchingTheaters) return; // 검색 중이면 진행 화면 그대로
  resetTheaterPanel();

  // 같은 세션에서 이미 위치를 검색했다면 결과를 그대로 다시 보여준다
  if (appState.lastSearch) {
    elements.locationInput.value = appState.lastSearch.query;
    showTheaterSearchResult(appState.lastSearch);
    return;
  }
  if (appState.geolocationDenied) {
    renderNearestResult({ status: "locationDenied", message: "위치 정보 접근이 허용되지 않았습니다." });
    showManualLocationForm();
    return;
  }
  findTheatersFromCurrentLocation();
}

/** 브라우저 위치 허용 → 자동 검색 / 거부·실패 → 직접 입력 폼 */
async function findTheatersFromCurrentLocation() {
  hideManualLocationForm();
  renderNearestResult({ status: "locating" });
  appState.isSearchingTheaters = true;
  let origin;
  try {
    origin = await requestCurrentLocation();
  } catch (error) {
    appState.isSearchingTheaters = false;
    if (error.reason === "denied" || error.reason === "unsupported") appState.geolocationDenied = true;
    renderNearestResult({ status: "locationDenied", message: error.message });
    showManualLocationForm();
    return;
  }
  renderNearestResult({ status: "searching", query: "현재 위치" });
  const address = await placeService.describeCoordinates(origin.lat, origin.lng).catch(() => null);
  if (address) origin.label = `현재 위치 (${address})`;
  await new Promise((r) => setTimeout(r, CONFIG.nominatimIntervalMs)); // 연속 요청 간격 유지
  await searchTheatersFrom(origin, "");
}

/** 기준 위치에서 영화관 검색 후 결과 표시 (자동/직접 입력 공통) */
async function searchTheatersFrom(origin, query) {
  appState.isSearchingTheaters = true;
  try {
    const theaters = await theaterService.findTheatersSortedByDistance(origin);
    appState.lastSearch = { query, origin, theaters };
    showTheaterSearchResult(appState.lastSearch);
  } catch (error) {
    elements.theaterMap.hidden = true;
    renderNearestResult({ status: "error", message: error.message });
  } finally {
    appState.isSearchingTheaters = false;
  }
}

function closeTheaterPanel() {
  elements.panel.close();
}

function showTheaterSearchResult({ origin, theaters }) {
  if (theaters.length === 0) {
    renderNearestResult({ status: "noTheaters" });
    elements.theaterList.innerHTML = "";
    elements.theaterMap.hidden = true;
    return;
  }
  const nearest = theaterService.pickNearestTheater(theaters);
  renderNearestResult({ status: "found", nearest, origin });
  renderTheaterList(theaters, nearest.id);
  elements.theaterMap.hidden = false;
  placeService.showOnMap(elements.theaterMap, origin, theaters, nearest.id).catch(() => {
    elements.theaterMap.hidden = true;
  });
}

async function handleFindNearestTheater(event) {
  event.preventDefault();
  const query = elements.locationInput.value.trim();
  if (!query) return;

  renderNearestResult({ status: "searching", query });
  let origin;
  try {
    origin = await locationResolver.resolveLocation(query);
  } catch (error) {
    elements.theaterMap.hidden = true;
    renderNearestResult({ status: "error", message: error.message });
    return;
  }
  if (!origin) {
    appState.lastSearch = null;
    elements.theaterMap.hidden = true;
    renderNearestResult({ status: "locationNotFound" });
    renderTheaterSearchNotice();
    return;
  }
  await searchTheatersFrom(origin, query);
}

function openSettingsPanel() {
  fillSettingsForm();
  elements.settingsPanel.showModal();
}

function handleSaveSettings(event) {
  event.preventDefault();
  const previousKakaoKey = loadApiKeys().kakaoJsKey;
  const keys = {
    tmdbApiKey: elements.tmdbKeyInput.value.trim(),
    kakaoJsKey: elements.kakaoKeyInput.value.trim(),
  };
  saveApiKeys(keys);
  elements.settingsPanel.close();

  // 카카오 SDK 는 한 페이지에서 하나의 키로만 로드되므로, 키가 바뀌면 새로고침
  if (window.kakao?.maps && keys.kakaoJsKey !== previousKakaoKey) {
    location.reload();
    return;
  }
  createServices();
  loadAndShowMovies();
}

function handleMovieGridClick(event) {
  const card = event.target.closest(".movie-card[data-movie-id]");
  if (card) openMovieDetail(card.dataset.movieId);
}

function handleStatusBoxClick(event) {
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "retry") loadAndShowMovies();
  if (action === "settings") openSettingsPanel();
}

function closeDialogOnBackdropClick(event) {
  if (event.target === event.currentTarget) event.currentTarget.close();
}

function bindEvents() {
  elements.movieGrid.addEventListener("click", handleMovieGridClick);
  elements.statusBox.addEventListener("click", handleStatusBoxClick);
  elements.refreshButton.addEventListener("click", loadAndShowMovies);
  elements.sortSelect.addEventListener("change", (event) => {
    appState.sortKey = event.target.value;
    renderSortedMovieList();
  });
  elements.openSettingsButton.addEventListener("click", openSettingsPanel);

  elements.settingsForm.addEventListener("submit", handleSaveSettings);
  elements.closeSettingsButton.addEventListener("click", () => elements.settingsPanel.close());
  elements.settingsPanel.addEventListener("click", closeDialogOnBackdropClick);

  elements.closeDetailButton.addEventListener("click", closeMovieDetail);
  elements.detailPanel.addEventListener("click", closeDialogOnBackdropClick);
  elements.detailPanel.addEventListener("click", handleMovieDetailClick);
  elements.detailPanel.addEventListener("close", handleMovieDetailClosed);

  elements.theaterFab.addEventListener("click", openTheaterPanel);
  elements.closePanelButton.addEventListener("click", closeTheaterPanel);
  elements.panel.addEventListener("click", closeDialogOnBackdropClick);
  elements.nearestForm.addEventListener("submit", handleFindNearestTheater);
  elements.manualLocationButton.addEventListener("click", () => showManualLocationForm());
}

function initApp() {
  createServices();
  renderSortOptions();
  bindEvents();
  loadAndShowMovies();
}

document.addEventListener("DOMContentLoaded", initApp);
