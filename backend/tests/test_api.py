def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_list_suppliers_and_filter_by_category(client):
    all_suppliers = client.get("/suppliers").json()
    assert len(all_suppliers) == 8

    packaging = client.get("/suppliers", params={"category": "packaging"}).json()
    assert {s["name"] for s in packaging} == {"BoxCraft Packaging", "GreenWrap Solutions"}


def test_filter_suppliers_by_country_and_rating(client):
    india = client.get("/suppliers", params={"country": "India", "min_rating": 4.5}).json()
    assert {s["name"] for s in india} == {"Northwind Components", "BoxCraft Packaging"}


def test_rejects_invalid_rating(client):
    assert client.get("/suppliers", params={"min_rating": 9}).status_code == 422


def test_get_supplier_and_missing_supplier(client):
    assert client.get("/suppliers/1").json()["name"] == "Northwind Components"
    response = client.get("/suppliers/999")
    assert response.status_code == 404
    assert response.json()["detail"] == "Supplier not found"


def test_supplier_products(client):
    products = client.get("/suppliers/7/products").json()
    assert {p["name"] for p in products} == {"Cordless Drill 18V", "Torque Wrench Set", "Safety Gloves (Pair)"}
    assert all(p["supplier_name"] == "IronGate Tools" for p in products)
    assert client.get("/suppliers/999/products").status_code == 404


def test_products_by_brand_is_case_insensitive(client):
    products = client.get("/products", params={"brand": "voltix"}).json()
    assert {p["name"] for p in products} == {"USB-C Charging Cable 1m", "Wireless Mouse"}


def test_products_combined_filters(client):
    products = client.get(
        "/products", params={"category": "Office Supplies", "max_price": 10, "in_stock": True}
    ).json()
    assert {p["name"] for p in products} == {"A4 Copier Paper (500 sheets)", "Gel Pen Pack (10)"}


def test_product_search_and_missing_product(client):
    assert client.get("/products", params={"search": "drill"}).json()[0]["name"] == "Cordless Drill 18V"
    assert client.get("/products/999").status_code == 404


def test_chat_post_and_get_return_same_answer(client):
    post = client.post("/chat", json={"query": "Who supplies monitors?"}).json()
    get = client.get("/chatbot", params={"query": "Who supplies monitors?"}).json()
    assert post == get
    assert post["result_type"] == "suppliers"
    assert [s["name"] for s in post["suppliers"]] == ["Brightline Electronics"]


def test_chat_rejects_empty_and_too_long_queries(client):
    assert client.post("/chat", json={"query": ""}).status_code == 422
    assert client.post("/chat", json={"query": "x" * 301}).status_code == 422
    assert client.get("/chatbot").status_code == 422


def test_chat_handles_special_characters_safely(client):
    response = client.get("/chatbot", params={"query": "'; DROP TABLE suppliers; -- & ?"})
    assert response.status_code == 200
    assert len(client.get("/suppliers").json()) == 8


def test_chat_rate_limit(client, monkeypatch):
    from app.main import rate_limiter

    monkeypatch.setattr(rate_limiter, "limit", 2)
    assert client.post("/chat", json={"query": "hi"}).status_code == 200
    assert client.post("/chat", json={"query": "hi"}).status_code == 200
    blocked = client.post("/chat", json={"query": "hi"})
    assert blocked.status_code == 429
    assert "Too many questions" in blocked.json()["detail"]
    assert int(blocked.headers["Retry-After"]) >= 1
    # Catalogue endpoints are not limited.
    assert client.get("/suppliers").status_code == 200


def test_rate_limiter_window_expires():
    from app.ratelimit import RateLimiter

    now = [0.0]
    limiter = RateLimiter(limit=1, window_seconds=60, clock=lambda: now[0])
    assert limiter.allow("ip")[0] is True
    assert limiter.allow("ip")[0] is False
    assert limiter.allow("other-ip")[0] is True
    now[0] = 61
    assert limiter.allow("ip")[0] is True


def test_access_token_required_when_configured(client, monkeypatch):
    monkeypatch.setattr("app.config.API_ACCESS_TOKEN", "s3cret-token")

    assert client.get("/health").status_code == 200
    for method, path, kwargs in [
        ("get", "/suppliers", {}),
        ("get", "/products/1", {}),
        ("post", "/chat", {"json": {"query": "hi"}}),
        ("get", "/chatbot", {"params": {"query": "hi"}}),
    ]:
        missing = getattr(client, method)(path, **kwargs)
        assert missing.status_code == 401, path
        assert missing.headers["WWW-Authenticate"] == "Bearer"
        wrong = getattr(client, method)(path, headers={"Authorization": "Bearer nope"}, **kwargs)
        assert wrong.status_code == 401, path
        ok = getattr(client, method)(path, headers={"Authorization": "Bearer s3cret-token"}, **kwargs)
        assert ok.status_code == 200, path


def test_no_token_needed_by_default(client):
    assert client.get("/suppliers").status_code == 200


def test_api_prefix_is_accepted(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    answer = client.post("/api/chat", json={"query": "Who supplies monitors?"}).json()
    assert [s["name"] for s in answer["suppliers"]] == ["Brightline Electronics"]
