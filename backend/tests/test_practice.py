"""수업 실습(날씨·영화·관광·버스) 페이지와 중계 API. 외부 API는 부르지 않는다."""

import pytest

PRACTICE_PAGES = [
    "/web/practice/weather/index.html",
    "/web/practice/movie/index.html",
    "/web/practice/tour/index.html",
    "/web/practice/bus/index.html",
]


@pytest.fixture(autouse=True)
def no_practice_keys(monkeypatch):
    for name in ("BUS_API_KEY", "BUS_DIRECTION_KEY", "GG_API_KEY", "TOUR_API_KEY", "TMDB_API_KEY"):
        monkeypatch.delenv(name, raising=False)


def test_home_page_links_every_practice_page(client):
    html = client.get("/web/html/index.html").text
    assert "수업 실습 내용" in html
    for label, page in zip(("날씨", "영화", "관광", "버스"), PRACTICE_PAGES):
        assert f'<a href="..{page.removeprefix("/web")}">{label}</a>' in html


@pytest.mark.parametrize("path", PRACTICE_PAGES)
def test_practice_pages_get_their_own_policy(client, path):
    response = client.get(path)
    assert response.status_code == 200
    csp = response.headers["content-security-policy"]
    assert "https://unpkg.com" in csp and "https://cdn.jsdelivr.net" in csp
    assert "'unsafe-inline'" not in csp.split("script-src", 1)[1].split(";", 1)[0]
    assert "geolocation=(self)" in response.headers["permissions-policy"]


def test_site_pages_keep_the_strict_policy(client):
    headers = client.get("/web/html/index.html").headers
    assert "script-src 'self';" in headers["content-security-policy"]
    assert "geolocation=()" in headers["permissions-policy"]


@pytest.mark.parametrize("path", ["/api/practice/bus/arrivals", "/api/practice/bus/direction", "/api/practice/tour/arrivals"])
@pytest.mark.parametrize("station", ["", "abc", "1;drop"])
def test_station_id_must_be_digits(client, path, station):
    response = client.get(path, params={"stationId": station})
    assert response.status_code == 400
    assert response.json() == {"error": "정류소 ID는 숫자로 입력해 주세요."}


def test_missing_bus_key_is_reported_without_calling_out(client):
    response = client.get("/api/practice/bus/arrivals", params={"stationId": "233000031"})
    assert response.status_code == 500
    assert "BUS_API_KEY" in response.json()["error"]
    assert response.headers["cache-control"] == "no-store"


def test_nearest_stops_come_from_the_bundled_station_file(client):
    # 수원역 근처
    response = client.get("/api/practice/tour/stops", params={"lat": 37.2664, "lng": 127.0001})
    assert response.status_code == 200
    stops = response.json()["stops"]
    assert 0 < len(stops) <= 4


@pytest.mark.parametrize("params", [{"lat": 0, "lng": 0}, {"lat": 51.5, "lng": -0.1}])
def test_positions_outside_korea_are_rejected(client, params):
    assert client.get("/api/practice/tour/stops", params=params).status_code == 400


def test_tour_info_needs_a_name(client):
    response = client.get("/api/practice/tour/tour", params={"name": " ", "lat": 37.28, "lng": 127.01})
    assert response.status_code == 400


def test_movie_page_asks_for_no_api_key(client):
    html = client.get("/web/practice/movie/index.html").text
    script = client.get("/web/practice/movie/app.js").text
    assert "tmdbKeyInput" not in html and "localStorage" not in script
    assert "/api/practice/movie" in script


def test_missing_tmdb_key_is_reported_without_calling_out(client):
    response = client.get("/api/practice/movie/now-playing")
    assert response.status_code == 500
    assert "TMDB_API_KEY" in response.json()["error"]


@pytest.mark.parametrize("params", [{"page": 0}, {"page": 6}])
def test_now_playing_page_is_limited(client, params):
    assert client.get("/api/practice/movie/now-playing", params=params).status_code == 400


@pytest.mark.parametrize("movie_id", ["", "abc", "1/../2", "1234567890"])
def test_movie_id_must_be_digits(client, movie_id):
    response = client.get("/api/practice/movie/detail", params={"id": movie_id})
    assert response.status_code == 400
