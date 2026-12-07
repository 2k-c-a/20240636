"""수업 실습 페이지(영화·버스·관광)용 API 중계.

브라우저에 API 키를 주지 않으려고, 서버가 환경 변수의 키를 붙여 공공 API 에 대신 요청한다.
(로컬 실습 폴더 mobile/12th, mobile/14th 의 js/server.js 를 FastAPI 로 옮긴 것.
 영화(11th_1)는 원래 브라우저가 TMDB 를 직접 불렀지만, 키를 입력받지 않도록 여기서 중계한다)

- 버스 (12th):  /api/practice/bus/arrivals, /api/practice/bus/direction
- 관광 (14th):  /api/practice/tour/places, events, stops, arrivals, tour
- 영화 (11th_1): /api/practice/movie/now-playing, detail

키는 실제 환경 변수 → backend/.env 순으로 찾는다 (Vercel 에서는 프로젝트 Environment Variables 에 등록).
  BUS_API_KEY        공공데이터포털 — 경기도 버스도착정보 (필수)
  BUS_DIRECTION_KEY  공공데이터포털 — 경기도 버스노선조회 (없으면 BUS_API_KEY)
  GG_API_KEY         경기데이터드림 (없으면 샘플 키 → 데이터별 5건)
  TOUR_API_KEY       공공데이터포털 — 한국관광공사 국문 관광정보 (없으면 BUS_API_KEY)
  TMDB_API_KEY       TMDB — v3 API 키 또는 v4 읽기 액세스 토큰(eyJ…) (영화)
"""

from __future__ import annotations

import asyncio
import html
import json
import math
import os
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, unquote

import httpx
from dotenv import dotenv_values
from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/api/practice", tags=["수업 실습"], include_in_schema=False)

BACKEND_DIR = Path(__file__).resolve().parents[2]
STATIONS_FILE = BACKEND_DIR.parent / "frontend" / "practice" / "bus" / "data" / "stations.json"
BUS_ROOT = "https://apis.data.go.kr/6410000"
GG_ROOT = "https://openapi.gg.go.kr"
TOUR_ROOT = "https://apis.data.go.kr/B551011/KorService2"
TMDB_ROOT = "https://api.themoviedb.org/3"
TIMEOUT = httpx.Timeout(20.0, connect=10.0)
HOUR = 3600
DAY = 24 * HOUR


class ApiError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


def _env(name: str) -> str:
    """환경 변수 → backend/.env 순으로 찾는다."""
    value = (os.environ.get(name) or "").strip()
    if value:
        return value
    env_file = os.environ.get("APP_ENV_FILE", str(BACKEND_DIR / ".env"))
    if not env_file:
        return ""
    try:
        return (dotenv_values(env_file).get(name) or "").strip()
    except OSError:
        return ""


def bus_key() -> str:
    return _env("BUS_API_KEY")


def direction_key() -> str:
    return _env("BUS_DIRECTION_KEY") or bus_key()


def gg_key() -> str:
    return _env("GG_API_KEY")


def tour_key() -> str:
    return _env("TOUR_API_KEY") or bus_key()


def tmdb_key() -> str:
    return _env("TMDB_API_KEY")


def encode_key(key: str) -> str:
    """공공데이터포털 키는 Encoding/Decoding 두 가지가 있음 → 어느 쪽을 넣어도 동작하도록."""
    return key if "%" in key else quote(key, safe="")


def ok(data: Any) -> JSONResponse:
    return JSONResponse(data, headers={"Cache-Control": "no-store"})


def fail(e: ApiError) -> JSONResponse:
    return JSONResponse({"error": str(e)}, status_code=e.status, headers={"Cache-Control": "no-store"})


def clean(v: Any) -> str:
    return "" if v is None else str(v).strip()


def has(v: Any) -> bool:
    return v is not None and v != ""


async def get_text(url: str, what: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            res = await client.get(url)
            return res.text
    except httpx.HTTPError as e:
        raise ApiError(f"{what} 서버에 연결하지 못했습니다. ({type(e).__name__})") from e


def xml_message(text: str) -> str:
    m = re.search(r"<returnAuthMsg>([^<]+)", text) or re.search(r"<resultMsg>([^<]+)", text)
    return m.group(1) if m else re.sub(r"<[^>]+>|\s+", " ", text).strip()[:100]


class TtlCache:
    """간단한 메모리 캐시 (서버리스 인스턴스가 살아 있는 동안만 유지)."""

    def __init__(self, limit: int = 1000):
        self.data: dict[str, tuple[float, Any]] = {}
        self.limit = limit

    def get(self, key: str, ttl: float) -> Any:
        hit = self.data.get(key)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
        return None

    def set(self, key: str, value: Any, *, at: float | None = None) -> None:
        self.data[key] = (time.time() if at is None else at, value)
        if len(self.data) > self.limit:
            self.data.pop(next(iter(self.data)))


# ======================================================================
# 경기도 버스 (공공데이터포털)
# ======================================================================
async def bus_api(service: str, operation: str, params: dict[str, Any], list_name: str, key: str) -> list[dict]:
    if not key:
        raise ApiError("서버에 버스 API 키(BUS_API_KEY)가 설정되어 있지 않습니다.", 500)
    query = "".join(f"&{k}={quote(str(v), safe='')}" for k, v in params.items())
    text = await get_text(f"{BUS_ROOT}/{service}/v2/{operation}?serviceKey={encode_key(key)}{query}&format=json", "버스 API")
    try:
        data = json.loads(text)
    except ValueError as e:
        raise ApiError(f"API 응답 오류: {xml_message(text)}") from e
    auth = (data.get("OpenAPI_ServiceResponse") or {}).get("cmmMsgHeader")
    if auth:
        raise ApiError(f"API 인증 오류: {auth.get('returnAuthMsg') or auth.get('errMsg')}", 403)
    header = (data.get("response") or {}).get("msgHeader") or {}
    try:
        code = int(header.get("resultCode"))
    except (TypeError, ValueError):
        code = -1
    if code == 4:
        return []  # 결과 없음
    if code != 0:
        raise ApiError(header.get("resultMessage") or "API 오류가 발생했습니다.")
    items = ((data.get("response") or {}).get("msgBody") or {}).get(list_name) or []
    return items if isinstance(items, list) else [items]


async def get_arrivals(station_id: str) -> list[dict]:
    return await bus_api("busarrivalservice", "getBusArrivalListv2", {"stationId": station_id}, "busArrivalList", bus_key())


route_cache = TtlCache(500)      # routeId → 노선 정류소 목록
direction_cache = TtlCache(5000)  # stationId → { next }


async def get_route_stations(route_id: str) -> list[dict]:
    hit = route_cache.get(route_id, DAY)
    if hit is not None:
        return hit
    stations = await bus_api("busrouteservice", "getBusRouteStationListv2", {"routeId": route_id}, "busRouteStationList", direction_key())
    route_cache.set(route_id, stations)
    return stations


async def get_direction(station_id: str) -> dict:
    """정류소의 진행 방향 = 그 정류소에 서는 버스들의 "다음 정류장" (가장 많이 나온 것)."""
    hit = direction_cache.get(station_id, DAY)
    if hit is not None:
        return hit
    arrivals = await get_arrivals(station_id)
    routes: list[tuple[str, int]] = []
    for a in arrivals:
        rid, order = a.get("routeId"), a.get("staOrder")
        if has(rid) and has(order) and all(r[0] != str(rid) for r in routes):
            routes.append((str(rid), int(order)))
        if len(routes) == 3:  # 최대 3개 노선만 → 호출 절약
            break
    counts: dict[str, int] = {}
    for rid, order in routes:
        stations = await get_route_stations(rid)
        for i, s in enumerate(stations):
            if int(s.get("stationSeq") or -1) == order and str(s.get("stationId")) == station_id:
                nxt = stations[i + 1] if i + 1 < len(stations) else None
                if nxt and nxt.get("stationName"):
                    counts[nxt["stationName"]] = counts.get(nxt["stationName"], 0) + 1
                break
    nxt = max(counts.items(), key=lambda x: x[1])[0] if counts else None
    data = {"next": nxt}
    # 운행 중인 버스가 없으면 방향을 알 수 없음 → 10분 뒤 다시 시도
    direction_cache.set(station_id, data, at=time.time() if nxt else time.time() - DAY + 600)
    return data


def station_id_or_error(station_id: str) -> str:
    if not re.fullmatch(r"\d+", station_id or ""):
        raise ApiError("정류소 ID는 숫자로 입력해 주세요.", 400)
    return station_id


@router.get("/bus/arrivals")
async def bus_arrivals(stationId: str = Query("")):
    try:
        return ok({"list": await get_arrivals(station_id_or_error(stationId))})
    except ApiError as e:
        return fail(e)


@router.get("/bus/direction")
async def bus_direction(stationId: str = Query("")):
    try:
        return ok(await get_direction(station_id_or_error(stationId)))
    except ApiError as e:
        return fail(e)


# ======================================================================
# 경기 나들이 지도 — 경기데이터드림
# ======================================================================
async def gg_all(service: str) -> list[dict]:
    """한 서비스의 전체 행 (1000건씩). 키가 없으면 샘플 키 → 5건만."""
    key = gg_key()
    rows: list[dict] = []
    total = math.inf
    page = 1
    while len(rows) < total and page <= 20:
        qs = f"KEY={quote(key, safe='')}&Type=json&pIndex={page}&pSize=1000" if key else "Type=json&pIndex=1&pSize=5"
        text = await get_text(f"{GG_ROOT}/{service}?{qs}", "경기데이터드림")
        try:
            data = json.loads(text)
        except ValueError as e:
            snippet = re.sub(r"<[^>]+>|\s+", " ", text).strip()[:60]
            raise ApiError(f"경기데이터드림 응답을 읽을 수 없습니다. ({snippet})") from e
        if service not in data:
            r = data.get("RESULT") or {}
            if r.get("CODE") == "INFO-200":
                break  # 데이터 없음
            status = 403 if r.get("CODE") in ("INFO-300", "ERROR-290") else 502
            raise ApiError(f"경기데이터드림 오류: {r.get('MESSAGE') or r.get('CODE') or '알 수 없는 오류'}", status)
        head, body = (data[service] + [{}])[:2]
        total = int(((head.get("head") or [{}])[0]).get("list_total_count") or 0)
        rows.extend(body.get("row") or [])
        if not key:
            break
        page += 1
    return rows


def coord(v: Any) -> float | None:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return None
    return round(n, 6) if n else None


def date_text(v: Any) -> str:
    v = clean(v)
    return f"{v[:4]}.{v[4:6]}.{v[6:]}" if re.fullmatch(r"\d{8}", v) else v


def num_text(v: Any, unit: str) -> str:
    return f"{v}{unit}" if has(v) and v != 0 else ""


def _resort_area(v: Any) -> str:
    try:
        return f"{int(float(v)):,}㎡" if has(v) else ""
    except (TypeError, ValueError):
        return ""


# 데이터 종류별로 앱에서 쓰는 형식으로 정리 (extra: 상세 화면에 보여 줄 [이름, 값])
SOURCES = [
    ("exp", "ETST", lambda r: (r.get("TURSM_INFO_NM"), r.get("SM_RE_ADDR"), r.get("TELNO"), [])),
    ("hist", "HTST", lambda r: (r.get("TURSM_INFO_NM"), "", r.get("TELNO"), [])),
    ("resort", "TouristResort", lambda r: (
        f"{clean(r.get('TOURESRT_NM'))} {clean(r.get('TOURESRT_DIV_NM'))}",
        r.get("REFINE_ROADNM_ADDR") or r.get("REFINE_LOTNO_ADDR"), "",
        [["구분", r.get("TOURESRT_DIV_NM")], ["운영 주체", r.get("OPERT_MAINBD_NM")],
         ["지정일", date_text(r.get("APPONT_DE"))], ["지정 면적", _resort_area(r.get("APPONT_AR"))]],
    )),
    ("camp", "CAMPGRD", lambda r: (
        r.get("FACLT_NM"), r.get("REFINE_ROADNM_ADDR") or r.get("REFINE_LOTNO_ADDR"), r.get("FACLT_TELNO"),
        [["시설 구분", r.get("FACLT_DIV_NM")], ["요금", r.get("CHRG_INFO")], ["운영 시간", r.get("OPERT_TM_INFO")],
         ["수용 인원", num_text(r.get("ACEPTNC_POSBL_PSN_CNT"), "명")], ["객실(사이트)", num_text(r.get("ROOM_CNT"), "개")],
         ["주차", num_text(r.get("PARKNG_COMPRT_PLANE_CNT"), "면")], ["편의시설", r.get("CONVNCE_FACLT_INFO")],
         ["부대시설", r.get("SUBFACLT_INFO")], ["안전시설", r.get("SAFE_FACLT_INFO")],
         ["관리 기관", " ".join(x for x in (clean(r.get("MANAGE_INST_NM")), clean(r.get("MANAGE_INST_TELNO"))) if x)]],
    )),
    ("food", "PlaceThatDoATasteyFoodSt", lambda r: (
        r.get("RESTRT_NM"), r.get("REFINE_ROADNM_ADDR") or r.get("REFINE_LOTNO_ADDR"), r.get("TASTFDPLC_TELNO"),
        [["대표 음식", r.get("REPRSNT_FOOD_NM")], ["비고", r.get("RM_MATR")]],
    )),
]

gg_cache = TtlCache(10)
gg_locks: dict[str, asyncio.Lock] = {}


async def cached_gg(name: str, ttl: float, loader) -> Any:
    """같은 데이터는 일정 시간 기억. 동시에 여러 요청이 와도 한 번만 받아 옴."""
    key = f"{name}|{gg_key()}"
    hit = gg_cache.get(key, ttl)
    if hit is not None:
        return hit
    lock = gg_locks.setdefault(name, asyncio.Lock())
    async with lock:
        hit = gg_cache.get(key, ttl)
        if hit is not None:
            return hit
        data = await loader()
        gg_cache.set(key, data)
        return data


async def load_places() -> dict:
    results = await asyncio.gather(*(gg_all(service) for _, service, _ in SOURCES), return_exceptions=True)
    places: dict[str, dict] = {}
    errors: list[str] = []
    no_coord = 0
    for (kind, _, mapper), res in zip(SOURCES, results):
        if isinstance(res, Exception):
            errors.append(str(res))
            continue
        for r in res:
            lat, lng = coord(r.get("REFINE_WGS84_LAT")), coord(r.get("REFINE_WGS84_LOGT"))
            name, addr, tel, extra = mapper(r)
            name = clean(name)
            if not name:
                continue
            if not lat or not lng:
                no_coord += 1  # 지도에 표시할 수 없는 곳은 제외
                continue
            pid = f"{kind}:{name}:{lat:.4f},{lng:.4f}"
            places.setdefault(pid, {
                "id": pid, "kind": kind, "name": name, "sigun": clean(r.get("SIGUN_NM")),
                "addr": clean(addr), "tel": clean(tel), "lat": lat, "lng": lng,
                "extra": [[k, clean(v)] for k, v in extra if clean(v)],
            })
    if len(errors) == len(SOURCES):
        raise ApiError(errors[0])

    # 시군별 대표 관광지 (경기도 그랜드투어) — 실패해도 무시
    highlights: dict[str, list[str]] = {}
    try:
        for r in await gg_all("GGGRANDTOURSTM"):
            names = [clean(r.get(k)) for k in ("TURSM_PLCNM", "RK1_TEMP_NM", "RK2_TEMP_NM", "RK3_TEMP_NM")]
            names = [n for n in names if n]
            if clean(r.get("SIGUN_NM")) and names:
                highlights[clean(r.get("SIGUN_NM"))] = names
    except ApiError:
        pass
    return {"places": list(places.values()), "highlights": highlights, "sample": not gg_key(), "skipped": no_coord, "warnings": errors}


def fix_url(url: Any) -> str:
    """주소 안의 한글·공백 등을 URL 형식으로 (문화행사 이미지 파일명은 깨진 글자처럼 보여도 실제 이름이라 그대로 둠)."""
    url = clean(url)
    if not re.match(r"^https?://", url, re.I):
        return ""
    try:
        url = unquote(url)
    except ValueError:
        pass
    return quote(url, safe=":/?#[]@!$&'()*+,;=%~")


async def load_events() -> dict:
    today = datetime.now(timezone(timedelta(hours=9))).strftime("%Y%m%d")  # 한국 날짜
    events = []
    for r in await gg_all("GGCULTUREVENTSTUS"):
        e = {
            "title": clean(r.get("TITLE")),
            "category": clean(r.get("CATEGORY_NM")) or "기타",
            "begin": clean(r.get("BEGIN_DE")),
            "end": clean(r.get("END_DE")) or clean(r.get("BEGIN_DE")),
            "time": clean(r.get("EVENT_TM_INFO")),
            "fee": clean(r.get("PARTCPT_EXPN_INFO")),
            "tel": clean(r.get("TELNO_INFO")),
            "host": clean(r.get("HOST_INST_NM")) or clean(r.get("INST_NM")),
            "image": fix_url(r.get("IMAGE_URL")),
            "url": fix_url(r.get("HMPG_URL")) or fix_url(r.get("URL")),
        }
        if e["title"] and re.fullmatch(r"\d{8}", e["begin"]) and (not re.fullmatch(r"\d{8}", e["end"]) or e["end"] >= today):
            events.append(e)
    events.sort(key=lambda e: (e["begin"], e["end"]))
    return {"events": events, "today": today, "sample": not gg_key()}


# ----- 가까운 버스 정류소 (버스 실습의 정류소 데이터 재사용) -----
_stations: list[tuple[str, str, str, float, float]] | None = None


def load_stations() -> list[tuple[str, str, str, float, float]]:
    global _stations
    if _stations is None:
        try:
            data = json.loads(STATIONS_FILE.read_text(encoding="utf-8"))
            _stations = [
                (s[0], s[1], s[2], float(s[3]), float(s[4]))
                for s in data["stations"]
                if not re.match(r"^\[(사용금지|폐지)\]", s[1])  # 폐쇄된 정류소 제외
            ]
        except (OSError, ValueError, KeyError, IndexError):
            _stations = []
    return _stations


def distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """두 지점 사이 거리 (m) — 가까운 거리라 평면 근사로 충분."""
    dy = (lat2 - lat1) * 111320
    dx = (lng2 - lng1) * 111320 * math.cos(math.radians((lat1 + lat2) / 2))
    return math.hypot(dx, dy)


def nearest_stops(lat: float, lng: float, limit: int = 4, max_dist: float = 1000) -> list[dict]:
    stations = load_stations()
    if not stations:
        raise ApiError("정류소 데이터를 찾을 수 없습니다.", 500)
    found = []
    for sid, name, ars, slat, slng in stations:
        if abs(slat - lat) < 0.012 and abs(slng - lng) < 0.015:  # 대략 1km 안쪽만 먼저 고름
            d = distance(lat, lng, slat, slng)
            if d <= max_dist:
                found.append({"id": sid, "name": name, "ars": ars, "lat": slat, "lng": slng, "dist": round(d)})
    found.sort(key=lambda s: s["dist"])
    return found[:limit]


def check_position(lat: float, lng: float) -> None:
    if not (33 < lat < 39 and 124 < lng < 132):
        raise ApiError("잘못된 위치입니다.", 400)


# ======================================================================
# 한국관광공사 TourAPI — 사진·소개글 보강
# ======================================================================
async def tour_api(operation: str, params: dict[str, Any]) -> list[dict]:
    key = tour_key()
    if not key:
        raise ApiError("서버에 TourAPI 키(TOUR_API_KEY)가 설정되어 있지 않습니다.", 500)
    query = "".join(f"&{k}={quote(str(v), safe='')}" for k, v in params.items())
    text = await get_text(f"{TOUR_ROOT}/{operation}?serviceKey={encode_key(key)}&MobileOS=ETC&MobileApp=GyeonggiTrip&_type=json{query}", "TourAPI")
    try:
        data = json.loads(text)
    except ValueError as e:
        raise ApiError(f"TourAPI 응답 오류: {xml_message(text)}") from e
    auth = (data.get("OpenAPI_ServiceResponse") or {}).get("cmmMsgHeader")
    if auth:
        raise ApiError(f"TourAPI 인증 오류: {auth.get('returnAuthMsg') or auth.get('errMsg')}", 403)
    header = (data.get("response") or {}).get("header") or data
    if header.get("resultCode") and header.get("resultCode") != "0000":
        raise ApiError(f"TourAPI 오류: {header.get('resultMsg') or header.get('resultCode')}")
    items = (((data.get("response") or {}).get("body") or {}).get("items") or {})
    items = items.get("item") or [] if isinstance(items, dict) else []  # 결과가 없으면 items 가 "" 로 옴
    return items if isinstance(items, list) else [items]


def plain(value: Any) -> str:
    """TourAPI 값의 <br>, <a>, &amp; 등 HTML 을 글자로."""
    s = re.sub(r"<br\s*/?>", "\n", clean(value), flags=re.I)
    s = html.unescape(re.sub(r"<[^>]+>", "", s)).replace("\xa0", " ")
    s = re.sub(r"[ \t]+\n", "\n", s)
    return re.sub(r"\n{3,}", "\n\n", s).strip()


def first_link(value: Any) -> str:
    s = clean(value)
    m = re.search(r"href=[\"']?(https?://[^\"'\s>]+)", s, re.I)
    url = m.group(1) if m else ""
    if not url:
        m = re.search(r"https?://[^\s\"'<>]+", s, re.I) or re.search(r"\bwww\.[^\s\"'<>]+", s, re.I)
        url = m.group(0) if m else ""
    return f"https://{url}" if url.startswith("www.") else url


def https(url: Any) -> str:
    return re.sub(r"^http://", "https://", clean(url))


def name_key(s: Any) -> str:
    s = re.sub(r"\([^)]*\)|\[[^\]]*\]", "", clean(s))
    return re.sub(r"[^0-9A-Za-z가-힣]", "", s).lower()


def similarity(a: Any, b: Any) -> float:
    """이름 비교: 공백·괄호 내용·특수문자를 빼고 두 글자씩 묶어 얼마나 겹치는지 (0~1)."""
    a, b = name_key(a), name_key(b)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    if len(a) >= 2 and len(b) >= 2 and (a in b or b in a):
        return 0.9
    ga = [a[i:i + 2] for i in range(len(a) - 1)]
    gb = [b[i:i + 2] for i in range(len(b) - 1)]
    if not ga or not gb:
        return 0.0
    pool = list(gb)
    common = 0
    for g in ga:
        if g in pool:
            common += 1
            pool.remove(g)
    return 2 * common / (len(ga) + len(gb))


def best_match(name: str, lat: float, lng: float, items: list[dict], max_dist: float) -> dict | None:
    best = None
    for it in items:
        sim = similarity(name, it.get("title"))
        try:
            d = distance(lat, lng, float(it.get("mapy")), float(it.get("mapx")))
        except (TypeError, ValueError):
            continue
        if sim < 0.6 or d > max_dist:
            continue
        score = sim - d / 10000  # 이름이 같으면 가까운 쪽
        if best is None or score > best["score"]:
            best = {"item": it, "sim": sim, "dist": round(d), "score": score}
    return best


async def find_tour_match(name: str, lat: float, lng: float) -> dict | None:
    # 1) 좌표 주변 1.5km 안에서 찾기
    around = await tour_api("locationBasedList2", {"mapX": lng, "mapY": lat, "radius": 1500, "arrange": "E", "numOfRows": 100, "pageNo": 1})
    best = best_match(name, lat, lng, around, 1500)
    # 2) 없으면 이름으로 검색 ("산정호수 관광지" → "산정호수") — 경기도 안, 5km 이내
    if not best:
        keyword = re.sub(r"\s*(관광지|관광단지|관광특구)$", "", re.sub(r"\([^)]*\)", "", name)).strip()[:30]
        if len(keyword) >= 2:
            found = await tour_api("searchKeyword2", {"keyword": keyword, "lDongRegnCd": 41, "numOfRows": 30, "pageNo": 1})
            best = best_match(name, lat, lng, found, 5000)
    return best


# 종류별 소개 항목 (detailIntro2) → 표시 이름. 같은 이름은 처음 것만 씀
INTRO_FIELDS = [
    ("usetime", "이용 시간"), ("usetimeculture", "이용 시간"), ("usetimeleports", "이용 시간"),
    ("opentime", "영업 시간"), ("opentimefood", "영업 시간"), ("openperiod", "개장 기간"), ("useseason", "이용 시기"),
    ("restdate", "쉬는 날"), ("restdateculture", "쉬는 날"), ("restdateleports", "쉬는 날"),
    ("restdateshopping", "쉬는 날"), ("restdatefood", "쉬는 날"),
    ("usefee", "이용 요금"), ("usefeeleports", "이용 요금"), ("usetimefestival", "이용 요금"),
    ("spendtime", "관람 소요 시간"), ("spendtimefestival", "소요 시간"),
    ("firstmenu", "대표 메뉴"), ("treatmenu", "취급 메뉴"), ("packing", "포장"), ("reservationfood", "예약"),
    ("checkintime", "체크인"), ("checkouttime", "체크아웃"), ("subfacility", "부대시설"),
    ("reservation", "예약 안내"), ("reservationlodging", "예약 안내"),
    ("expguide", "체험 안내"), ("expagerange", "체험 연령"), ("expagerangeleports", "체험 연령"),
    ("parking", "주차"), ("parkingculture", "주차"), ("parkingleports", "주차"), ("parkinglodging", "주차"),
    ("parkingfood", "주차"), ("parkingshopping", "주차"), ("parkingfee", "주차 요금"), ("parkingfeeleports", "주차 요금"),
    ("chkbabycarriage", "유모차"), ("chkbabycarriageculture", "유모차"), ("chkbabycarriageleports", "유모차"),
    ("chkpet", "반려동물"), ("chkpetculture", "반려동물"), ("chkpetleports", "반려동물"),
    ("kidsfacility", "어린이 놀이방"),
    ("infocenter", "문의·안내"), ("infocenterculture", "문의·안내"), ("infocenterleports", "문의·안내"),
    ("infocenterlodging", "문의·안내"), ("infocentershopping", "문의·안내"), ("infocenterfood", "문의·안내"),
]


async def _safe_first(coro) -> dict:
    try:
        items = await coro
        return items[0] if items else {}
    except ApiError:
        return {}


async def _safe_list(coro) -> list[dict]:
    try:
        return await coro
    except ApiError:
        return []


async def load_tour_info(name: str, lat: float, lng: float) -> dict:
    match = await find_tour_match(name, lat, lng)
    if not match:
        return {"found": False}
    item = match["item"]
    content_id, type_id = item.get("contentid"), item.get("contenttypeid")
    # 상세·소개·사진은 하나가 실패해도 나머지는 보여 줌
    common, intro, images = await asyncio.gather(
        _safe_first(tour_api("detailCommon2", {"contentId": content_id})),
        _safe_first(tour_api("detailIntro2", {"contentId": content_id, "contentTypeId": type_id})),
        _safe_list(tour_api("detailImage2", {"contentId": content_id, "imageYN": "Y", "numOfRows": 20, "pageNo": 1})),
    )
    photos: list[dict] = []

    def add_photo(src: Any, caption: Any) -> None:
        src = https(src)
        if src and all(p["src"] != src for p in photos):
            photos.append({"src": src, "caption": plain(caption)})

    add_photo(common.get("firstimage") or item.get("firstimage"), item.get("title"))
    for im in images:
        add_photo(im.get("originimgurl"), im.get("imgname"))

    rows, seen = [], set()
    for key, label in INTRO_FIELDS:
        v = plain(intro.get(key))
        if not v or v == "0" or label in seen:
            continue
        seen.add(label)
        rows.append([label, v])

    return {
        "found": True,
        "title": plain(item.get("title")),
        "dist": match["dist"],
        "exact": match["sim"] >= 0.9,
        "overview": plain(common.get("overview")),
        "homepage": first_link(common.get("homepage")),
        "photos": photos[:12],
        "rows": rows,
    }


tour_cache = TtlCache(2000)


@router.get("/tour/places")
async def tour_places():
    try:
        return ok(await cached_gg("places", 6 * HOUR, load_places))
    except ApiError as e:
        return fail(e)


@router.get("/tour/events")
async def tour_events():
    try:
        return ok(await cached_gg("events", HOUR, load_events))
    except ApiError as e:
        return fail(e)


@router.get("/tour/stops")
async def tour_stops(lat: float = Query(0), lng: float = Query(0)):
    try:
        check_position(lat, lng)
        return ok({"stops": nearest_stops(lat, lng)})
    except ApiError as e:
        return fail(e)


@router.get("/tour/arrivals")
async def tour_arrivals(stationId: str = Query("")):
    try:
        arrivals = await get_arrivals(station_id_or_error(stationId))
        keys = ("routeId", "routeName", "routeTypeCd", "routeDestName", "predictTime1", "locationNo1", "predictTime2", "flag")
        return ok({"list": [{k: a.get(k) for k in keys} for a in arrivals]})
    except ApiError as e:
        return fail(e)


@router.get("/tour/tour")
async def tour_info(name: str = Query(""), lat: float = Query(0), lng: float = Query(0)):
    try:
        name = clean(name)[:50]
        if not name:
            raise ApiError("장소 이름이 없습니다.", 400)
        check_position(lat, lng)
        key = f"{name}|{lat:.4f},{lng:.4f}"
        hit = tour_cache.get(key, DAY)
        if hit is None:
            hit = await load_tour_info(name, lat, lng)
            tour_cache.set(key, hit)
        return ok(hit)
    except ApiError as e:
        return fail(e)


# ======================================================================
# 지금 상영작 — TMDB
# ======================================================================
TMDB_LANGUAGE = "ko-KR"
movie_cache = TtlCache(300)


async def tmdb_api(path: str, params: dict[str, Any]) -> dict:
    key = tmdb_key()
    if not key:
        raise ApiError("서버에 TMDB API 키(TMDB_API_KEY)가 설정되지 않았습니다.", 500)
    # v4 읽기 액세스 토큰(eyJ…)은 헤더로, v3 키는 주소에 붙인다
    bearer = key.startswith("eyJ")
    query = {**params, **({} if bearer else {"api_key": key})}
    headers = {"Authorization": f"Bearer {key}"} if bearer else {}
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            res = await client.get(f"{TMDB_ROOT}{path}", params=query, headers=headers)
    except httpx.HTTPError as e:
        raise ApiError(f"영화 정보 서버에 연결하지 못했습니다. ({type(e).__name__})") from e
    if res.status_code == 401:
        raise ApiError("서버의 TMDB API 키가 올바르지 않습니다.", 502)
    if res.status_code == 404:
        raise ApiError("영화를 찾을 수 없습니다.", 404)
    if res.status_code != 200:
        raise ApiError(f"영화 정보 서버 오류 ({res.status_code})")
    try:
        return res.json()
    except ValueError as e:
        raise ApiError("영화 정보 서버 응답을 읽을 수 없습니다.") from e


async def cached_tmdb(cache_key: str, ttl: float, path: str, params: dict[str, Any]) -> dict:
    hit = movie_cache.get(cache_key, ttl)
    if hit is None:
        hit = await tmdb_api(path, params)
        movie_cache.set(cache_key, hit)
    return hit


@router.get("/movie/now-playing")
async def movie_now_playing(page: int = Query(1)):
    try:
        if not 1 <= page <= 5:
            raise ApiError("page 는 1~5 사이로 입력해 주세요.", 400)
        params = {"language": TMDB_LANGUAGE, "region": "KR", "page": page}
        return ok(await cached_tmdb(f"now:{page}", HOUR, "/movie/now_playing", params))
    except ApiError as e:
        return fail(e)


@router.get("/movie/detail")
async def movie_detail(id: str = Query("")):
    try:
        if not re.fullmatch(r"\d{1,9}", id or ""):
            raise ApiError("영화 ID는 숫자로 입력해 주세요.", 400)
        params = {
            "language": TMDB_LANGUAGE,
            "append_to_response": "videos,credits,release_dates",
            "include_video_language": "ko,en,null",
        }
        return ok(await cached_tmdb(f"detail:{id}", DAY, f"/movie/{id}", params))
    except ApiError as e:
        return fail(e)
