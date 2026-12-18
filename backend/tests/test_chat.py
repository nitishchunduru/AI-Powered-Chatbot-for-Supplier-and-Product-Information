import pytest

from app.chat import answer


def names(result, kind):
    return {item.name for item in getattr(result, kind)}


def test_help_message(db):
    result = answer(db, "hello")
    assert result.intent == "help"
    assert "Which suppliers sell electronics" in result.message


def test_suppliers_by_category(db):
    result = answer(db, "Which suppliers sell electronics?")
    assert result.result_type == "suppliers"
    assert names(result, "suppliers") == {"Northwind Components", "Brightline Electronics"}


def test_suppliers_for_product(db):
    result = answer(db, "who sells shipping boxes")
    assert names(result, "suppliers") == {"BoxCraft Packaging"}


def test_suppliers_by_country(db):
    result = answer(db, "Suppliers in India")
    assert names(result, "suppliers") == {
        "Northwind Components", "PaperTrail Office Co", "BoxCraft Packaging", "Steelridge Metals"
    }


def test_country_alone_lists_suppliers(db):
    assert answer(db, "Japan").result_type == "suppliers"


def test_best_rated_suppliers(db):
    result = answer(db, "best rated packaging suppliers")
    assert [s.name for s in result.suppliers] == ["BoxCraft Packaging", "GreenWrap Solutions"]


def test_products_from_supplier(db):
    result = answer(db, "Show products from BoxCraft")
    assert result.intent == "products_from_supplier"
    assert names(result, "products") == {"Corrugated Shipping Box (Medium)", "Bubble Wrap Roll 50m"}


def test_products_by_brand(db):
    result = answer(db, "Forgeline products")
    assert names(result, "products") == {"Cordless Drill 18V", "Torque Wrench Set", "Safety Gloves (Pair)"}


def test_cheapest_in_category(db):
    result = answer(db, "Cheapest packaging products")
    assert [p.name for p in result.products] == [
        "Compostable Mailer Bag", "Corrugated Shipping Box (Medium)", "Paper Packing Tape"
    ]
    assert result.message.startswith("Cheapest 3 products")


def test_price_limit(db):
    result = answer(db, "office supplies under 10 dollars")
    assert names(result, "products") == {"A4 Copier Paper (500 sheets)", "Gel Pen Pack (10)"}


def test_in_stock_filter(db):
    result = answer(db, "electronics in stock")
    assert "Mechanical Keyboard" not in names(result, "products")
    assert "24-inch LED Monitor" in names(result, "products")


def test_product_word_search(db):
    result = answer(db, "do you have drills?")
    assert names(result, "products") == {"Cordless Drill 18V"}


def test_no_results_for_valid_filter(db):
    result = answer(db, "industrial tools under 1 dollar")
    assert result.result_type == "none"
    assert "couldn't find" in result.message


@pytest.mark.parametrize("query", ["asdfgh", "what is the weather"])
def test_unknown_question_gets_help(db, query):
    result = answer(db, query)
    assert result.result_type == "none"
    assert "Try:" in result.message


def test_blank_query(db):
    assert answer(db, "   ").intent == "empty"
