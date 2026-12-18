"""Optional Claude mode: turns a free-form question into the same structured
filters the rule-based parser produces.

Claude never writes SQL and never sees the database. It only fills in a small,
fixed set of fields, and every supplier, brand, category and country it returns
must be one that already exists in the database. Anything else is dropped.
If the API key is missing, the package is not installed, or the call fails,
the chatbot quietly falls back to the rule-based parser.
"""

from __future__ import annotations

import logging
import os
from decimal import Decimal, InvalidOperation

from sqlalchemy import select
from sqlalchemy.orm import Session

from .chat import ParsedQuery, _normalise, _singular
from .models import Product, Supplier

log = logging.getLogger(__name__)

MODEL = os.getenv("ANTHROPIC_MODEL", "claude-haiku-5-5")
TIMEOUT_SECONDS = float(os.getenv("ANTHROPIC_TIMEOUT", "10"))

SYSTEM_PROMPT = (
    "You turn questions about a supplier and product catalogue into search filters. "
    "Always call the search_catalogue tool exactly once. Only use values from the allowed lists. "
    "Use target='suppliers' when the user wants companies (who sells, which vendors), "
    "target='products' when they want items, and target='help' for greetings, thanks, "
    "or questions unrelated to suppliers and products. Leave out any filter the user did not ask for."
)


def is_enabled() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))


def _client():
    import anthropic  # optional dependency, only needed in Claude mode

    return anthropic.Anthropic(timeout=TIMEOUT_SECONDS, max_retries=1)


def _vocabulary(db: Session) -> dict[str, list[str]]:
    return {
        "suppliers": sorted(db.scalars(select(Supplier.name))),
        "brands": sorted(set(db.scalars(select(Product.brand)))),
        "categories": sorted(set(db.scalars(select(Product.category)))),
        "countries": sorted(set(db.scalars(select(Supplier.country)))),
    }


def _tool(vocab: dict[str, list[str]]) -> dict:
    def string_list(values: list[str]) -> dict:
        return {"type": "array", "items": {"type": "string", "enum": values}}

    return {
        "name": "search_catalogue",
        "description": "Search the supplier and product catalogue with structured filters.",
        "input_schema": {
            "type": "object",
            "properties": {
                "target": {"type": "string", "enum": ["suppliers", "products", "help"]},
                "suppliers": string_list(vocab["suppliers"]),
                "brands": string_list(vocab["brands"]),
                "categories": string_list(vocab["categories"]),
                "countries": string_list(vocab["countries"]),
                "product_terms": {
                    "type": "array",
                    "items": {"type": "string", "maxLength": 40},
                    "description": "Single words from product names, singular, e.g. 'monitor', 'drill'.",
                },
                "max_price": {"type": "number", "minimum": 0},
                "cheapest": {"type": "boolean"},
                "in_stock_only": {"type": "boolean"},
                "best_rated": {"type": "boolean"},
            },
            "required": ["target"],
        },
    }


def _to_parsed(db: Session, query: str, data: dict, vocab: dict[str, list[str]]) -> ParsedQuery | None:
    target = data.get("target")
    if target not in {"suppliers", "products", "help"}:
        return None

    def allowed(key: str) -> list[str]:
        values = data.get(key) or []
        return [v for v in values if isinstance(v, str) and v in vocab[key]]

    parsed = ParsedQuery(text=_normalise(query), intent_hint=target)
    names = allowed("suppliers")
    if names:
        parsed.suppliers = list(db.scalars(select(Supplier).where(Supplier.name.in_(names))))
    parsed.brands = allowed("brands")
    parsed.categories = allowed("categories")
    parsed.countries = allowed("countries")
    parsed.product_terms = [
        _singular(t.strip().lower()) for t in data.get("product_terms") or []
        if isinstance(t, str) and 2 < len(t.strip()) <= 40
    ][:5]
    if data.get("max_price") is not None:
        try:
            price = Decimal(str(data["max_price"]))
            parsed.max_price = price if price >= 0 else None
        except InvalidOperation:
            parsed.max_price = None
    parsed.cheapest = data.get("cheapest") is True
    parsed.in_stock_only = data.get("in_stock_only") is True
    parsed.best_rated = data.get("best_rated") is True
    return parsed


def parse_with_claude(db: Session, query: str) -> ParsedQuery | None:
    """Returns structured filters from Claude, or None to fall back to the rule parser."""
    try:
        vocab = _vocabulary(db)
        message = _client().messages.create(
            model=MODEL,
            max_tokens=400,
            system=SYSTEM_PROMPT,
            tools=[_tool(vocab)],
            tool_choice={"type": "tool", "name": "search_catalogue"},
            messages=[{"role": "user", "content": query}],
        )
        for block in message.content:
            if getattr(block, "type", None) == "tool_use" and block.name == "search_catalogue":
                return _to_parsed(db, query, dict(block.input), vocab)
    except Exception as error:  # network, auth, missing package, bad output
        log.warning("Claude mode failed, using the rule-based parser instead: %s", error)
    return None
