"""Claude mode tests. The Anthropic client is replaced by a fake, so no API key or network is used."""

from types import SimpleNamespace

import pytest

from app import ai
from app.chat import answer


class FakeClient:
    def __init__(self, tool_input=None, error=None):
        self.tool_input = tool_input
        self.error = error
        self.calls = []
        self.messages = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        block = SimpleNamespace(type="tool_use", name="search_catalogue", input=self.tool_input)
        return SimpleNamespace(content=[block])


@pytest.fixture()
def use_claude(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    def install(**kwargs):
        client = FakeClient(**kwargs)
        monkeypatch.setattr(ai, "_client", lambda: client)
        return client

    return install


def test_disabled_without_api_key(db, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(ai, "_client", lambda: pytest.fail("Claude should not be called"))
    assert answer(db, "Which suppliers sell electronics?").engine == "rules"


def test_claude_filters_run_the_database_query(db, use_claude):
    client = use_claude(tool_input={"target": "products", "categories": ["Packaging"], "cheapest": True})
    result = answer(db, "I need the least expensive stuff to ship parcels in")

    assert result.engine == "claude"
    assert [p.name for p in result.products][0] == "Compostable Mailer Bag"
    tool = client.calls[0]["tools"][0]
    assert "Packaging" in tool["input_schema"]["properties"]["categories"]["items"]["enum"]
    assert client.calls[0]["tool_choice"] == {"type": "tool", "name": "search_catalogue"}


def test_claude_supplier_search(db, use_claude):
    use_claude(tool_input={"target": "suppliers", "product_terms": ["monitors"]})
    result = answer(db, "Who could get me a screen for my desk?")
    assert [s.name for s in result.suppliers] == ["Brightline Electronics"]


def test_values_not_in_database_are_ignored(db, use_claude):
    use_claude(tool_input={
        "target": "suppliers",
        "categories": ["Packaging", "Weapons"],
        "suppliers": ["Made Up Corp"],
        "countries": ["Atlantis"],
    })
    result = answer(db, "packaging suppliers")
    assert {s.name for s in result.suppliers} == {"BoxCraft Packaging", "GreenWrap Solutions"}


def test_help_target(db, use_claude):
    use_claude(tool_input={"target": "help"})
    result = answer(db, "thanks a lot!")
    assert result.intent == "help"
    assert result.engine == "claude"


@pytest.mark.parametrize("tool_input", [{"target": "delete everything"}, {}])
def test_invalid_output_falls_back_to_rules(db, use_claude, tool_input):
    use_claude(tool_input=tool_input)
    result = answer(db, "Which suppliers sell electronics?")
    assert result.engine == "rules"
    assert {s.name for s in result.suppliers} == {"Northwind Components", "Brightline Electronics"}


def test_api_error_falls_back_to_rules(db, use_claude):
    use_claude(error=RuntimeError("network down"))
    result = answer(db, "Cheapest packaging products")
    assert result.engine == "rules"
    assert result.products[0].name == "Compostable Mailer Bag"
