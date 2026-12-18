"""Turns a plain-English question into a database query and a readable answer.

The parser is rule-based: it looks for suppliers, brands, categories, countries,
product words, prices and keywords such as "cheapest" or "in stock", using the
values that are actually in the database. No external AI service is called, so
the answers are predictable and easy to test.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from .models import Product, Supplier
from .schemas import ChatResponse, ProductOut, SupplierOut

HELP_TEXT = (
    "I can answer questions about suppliers and products. Try:\n"
    "- \"Which suppliers sell electronics?\"\n"
    "- \"Show products from BoxCraft\"\n"
    "- \"Who supplies monitors?\"\n"
    "- \"Cheapest packaging products\"\n"
    "- \"Office supplies under 10 dollars\"\n"
    "- \"Suppliers in India\""
)

SUPPLIER_WORDS = {"supplier", "suppliers", "vendor", "vendors", "who sells", "who supplies", "who makes", "sold by"}
PRODUCT_WORDS = {"product", "products", "items", "item", "catalog", "catalogue", "sell", "sells", "offer", "offers"}
GREETINGS = {"hi", "hello", "hey", "help", "what can you do", "how do i use this"}
STOPWORDS = {
    "a", "an", "and", "any", "are", "all", "by", "can", "do", "does", "for", "from", "find", "get", "give",
    "have", "i", "in", "is", "list", "me", "of", "on", "or", "please", "show", "the", "their", "them",
    "to", "under", "below", "less", "than", "what", "which", "who", "with", "you", "your", "cheapest",
    "cheap", "lowest", "price", "prices", "priced", "cost", "stock", "available", "dollars", "dollar",
    "usd", "sells", "sell", "supplies", "supply", "makes", "make", "sold", "offers", "offer",
    "supplier", "suppliers", "vendor", "vendors", "product", "products", "item", "items", "catalog",
    "catalogue", "best", "top", "rated", "highest", "rating", "there", "we", "my", "our", "about", "tell",
    "hi", "hello", "hey", "help", "how", "use", "this", "thanks", "thank",
}

PRICE_PATTERN = re.compile(r"(?:under|below|less than|cheaper than|<)\s*\$?\s*(\d+(?:\.\d+)?)")


@dataclass
class ParsedQuery:
    text: str
    suppliers: list[Supplier] = field(default_factory=list)
    brands: list[str] = field(default_factory=list)
    categories: list[str] = field(default_factory=list)
    countries: list[str] = field(default_factory=list)
    product_terms: list[str] = field(default_factory=list)
    max_price: Decimal | None = None
    cheapest: bool = False
    in_stock_only: bool = False
    best_rated: bool = False
    asks_for_suppliers: bool = False
    asks_for_products: bool = False
    # Set by the Claude parser: "suppliers", "products" or "help". The rule parser leaves it empty.
    intent_hint: str | None = None


def _normalise(text: str) -> str:
    return " " + re.sub(r"[^a-z0-9.$<\s-]", " ", text.lower()).strip() + " "


def _contains(text: str, phrase: str) -> bool:
    return f" {phrase.lower()} " in text


def _singular(word: str) -> str:
    if word.endswith("ies") and len(word) > 4:
        return word[:-3] + "y"
    if word.endswith("es") and len(word) > 4 and word[-3] in "sxz":
        return word[:-2]
    if word.endswith("s") and not word.endswith("ss") and len(word) > 3:
        return word[:-1]
    return word


def _category_matches(text: str, category: str) -> bool:
    name = category.lower()
    if _contains(text, name):
        return True
    # "electronic" -> Electronics, "tools" -> Industrial Tools, "office" -> Office Supplies
    words = [w for w in name.split() if w not in {"supplies", "materials"}]
    return any(_contains(text, w) or _contains(text, _singular(w)) for w in words if len(w) > 3)


def parse(db: Session, query: str) -> ParsedQuery:
    text = _normalise(query)
    parsed = ParsedQuery(text=text)

    for supplier in db.scalars(select(Supplier)):
        first_word = supplier.name.split()[0].lower()
        if _contains(text, supplier.name.lower()) or _contains(text, first_word):
            parsed.suppliers.append(supplier)

    for (brand,) in db.execute(select(Product.brand).distinct()):
        if _contains(text, brand.lower()) and not any(brand.lower() == s.name.split()[0].lower() for s in parsed.suppliers):
            parsed.brands.append(brand)

    for (category,) in db.execute(select(Product.category).distinct()):
        if _category_matches(text, category):
            parsed.categories.append(category)

    for (country,) in db.execute(select(Supplier.country).distinct()):
        if _contains(text, country.lower()):
            parsed.countries.append(country)

    price = PRICE_PATTERN.search(text)
    if price:
        try:
            parsed.max_price = Decimal(price.group(1))
        except InvalidOperation:
            parsed.max_price = None

    parsed.cheapest = any(_contains(text, w) for w in ("cheapest", "cheap", "lowest price", "lowest"))
    parsed.in_stock_only = any(_contains(text, w) for w in ("in stock", "available"))
    parsed.best_rated = any(_contains(text, w) for w in ("best", "top", "highest rated", "best rated", "rating"))
    parsed.asks_for_suppliers = any(_contains(text, w) for w in SUPPLIER_WORDS)
    parsed.asks_for_products = any(_contains(text, w) for w in PRODUCT_WORDS)

    # Whatever is left over may be part of a product name ("monitors", "drill").
    known = set()
    for supplier in parsed.suppliers:
        known.update(supplier.name.lower().split())
    for value in parsed.brands + parsed.categories + parsed.countries:
        known.update(value.lower().split())
        known.update(_singular(w) for w in value.lower().split())
    for word in text.split():
        word = word.strip(".-$<")
        if len(word) < 3 or word.isdigit() or word in STOPWORDS or word in known or _singular(word) in known:
            continue
        try:
            Decimal(word)
            continue
        except InvalidOperation:
            pass
        parsed.product_terms.append(_singular(word))

    return parsed


def _product_out(product: Product) -> ProductOut:
    return ProductOut(
        id=product.id,
        name=product.name,
        brand=product.brand,
        category=product.category,
        unit_price=product.unit_price,
        currency=product.currency,
        in_stock=product.in_stock,
        supplier_id=product.supplier_id,
        supplier_name=product.supplier.name,
    )


def _money(value: Decimal, currency: str) -> str:
    return f"{value:.2f} {currency}"


def _product_query(parsed: ParsedQuery, use_terms: bool = True):
    stmt = select(Product).options(joinedload(Product.supplier)).join(Product.supplier)
    if parsed.suppliers:
        stmt = stmt.where(Product.supplier_id.in_([s.id for s in parsed.suppliers]))
    if parsed.brands:
        stmt = stmt.where(Product.brand.in_(parsed.brands))
    if parsed.categories:
        stmt = stmt.where(Product.category.in_(parsed.categories))
    if parsed.countries:
        stmt = stmt.where(Supplier.country.in_(parsed.countries))
    if use_terms and parsed.product_terms:
        stmt = stmt.where(or_(*[func.lower(Product.name).contains(term) for term in parsed.product_terms]))
    if parsed.max_price is not None:
        stmt = stmt.where(Product.unit_price <= parsed.max_price)
    if parsed.in_stock_only:
        stmt = stmt.where(Product.in_stock.is_(True))
    return stmt.order_by(Product.unit_price if parsed.cheapest else Product.name)


def _describe_filters(parsed: ParsedQuery) -> str:
    parts = []
    if parsed.categories:
        parts.append(" / ".join(parsed.categories).lower())
    if parsed.brands:
        parts.append("brand " + " / ".join(parsed.brands))
    if parsed.suppliers:
        parts.append("from " + " / ".join(s.name for s in parsed.suppliers))
    if parsed.countries:
        parts.append("in " + " / ".join(parsed.countries))
    if parsed.product_terms:
        parts.append("matching \"" + " ".join(parsed.product_terms) + "\"")
    if parsed.max_price is not None:
        parts.append(f"under {parsed.max_price}")
    if parsed.in_stock_only:
        parts.append("in stock")
    return ", ".join(parts)


def _answer_products(db: Session, parsed: ParsedQuery, intent: str) -> ChatResponse:
    products = list(db.scalars(_product_query(parsed)).unique())
    if not products and parsed.product_terms and (parsed.categories or parsed.brands or parsed.suppliers):
        # Extra words like "items" or "stuff" should not hide real matches.
        products = list(db.scalars(_product_query(parsed, use_terms=False)).unique())
    if parsed.cheapest:
        products = products[:3]

    filters = _describe_filters(parsed)
    if not products:
        return ChatResponse(
            intent=intent,
            message=f"I couldn't find any products {filters}.".replace("  ", " ").replace(" .", "."),
            result_type="none",
        )

    lines = [
        f"- {p.name} ({p.brand}) - {_money(p.unit_price, p.currency)}, "
        f"{'in stock' if p.in_stock else 'out of stock'}, supplied by {p.supplier.name}"
        for p in products
    ]
    heading = "Cheapest" if parsed.cheapest else "Found"
    count = f"{len(products)} product{'s' if len(products) != 1 else ''}"
    message = f"{heading} {count}" + (f" ({filters})" if filters else "") + ":\n" + "\n".join(lines)
    return ChatResponse(
        intent=intent,
        message=message,
        result_type="products",
        products=[_product_out(p) for p in products],
    )


def _answer_suppliers(db: Session, parsed: ParsedQuery, intent: str) -> ChatResponse:
    stmt = select(Supplier)
    if parsed.product_terms or parsed.brands:
        product_filter = select(Product.supplier_id)
        if parsed.product_terms:
            product_filter = product_filter.where(
                or_(*[func.lower(Product.name).contains(term) for term in parsed.product_terms])
            )
        if parsed.brands:
            product_filter = product_filter.where(Product.brand.in_(parsed.brands))
        if parsed.categories:
            product_filter = product_filter.where(Product.category.in_(parsed.categories))
        stmt = stmt.where(Supplier.id.in_(product_filter))
    elif parsed.categories:
        stmt = stmt.where(
            or_(Supplier.category.in_(parsed.categories),
                Supplier.id.in_(select(Product.supplier_id).where(Product.category.in_(parsed.categories))))
        )
    if parsed.countries:
        stmt = stmt.where(Supplier.country.in_(parsed.countries))
    stmt = stmt.order_by(Supplier.rating.desc() if parsed.best_rated else Supplier.name)
    suppliers = list(db.scalars(stmt))
    if parsed.best_rated:
        suppliers = suppliers[:3]

    filters = _describe_filters(parsed)
    if not suppliers:
        return ChatResponse(intent=intent, message=f"I couldn't find any suppliers ({filters}).", result_type="none")

    lines = [f"- {s.name} ({s.category}, {s.country}) - rating {s.rating}, contact {s.email}" for s in suppliers]
    heading = "Top-rated suppliers" if parsed.best_rated else f"Found {len(suppliers)} supplier{'s' if len(suppliers) != 1 else ''}"
    message = heading + (f" ({filters})" if filters else "") + ":\n" + "\n".join(lines)
    return ChatResponse(
        intent=intent,
        message=message,
        result_type="suppliers",
        suppliers=[SupplierOut.model_validate(s) for s in suppliers],
    )


def answer(db: Session, query: str) -> ChatResponse:
    query = query.strip()
    if not query:
        return ChatResponse(intent="empty", message="Please type a question.", result_type="none")

    from . import ai  # local import keeps the AI module optional

    parsed = ai.parse_with_claude(db, query) if ai.is_enabled() else None
    if parsed is not None:
        response = route(db, parsed)
        response.engine = "claude"
        return response
    return route(db, parse(db, query))


def route(db: Session, parsed: ParsedQuery) -> ChatResponse:
    """Decide what the parsed question asks for and run the matching query."""
    text = parsed.text
    has_filter = any([parsed.suppliers, parsed.brands, parsed.categories, parsed.countries,
                      parsed.product_terms, parsed.max_price is not None])

    if parsed.intent_hint == "help":
        return ChatResponse(intent="help", message=HELP_TEXT, result_type="none")
    if parsed.intent_hint == "suppliers":
        return _answer_suppliers(db, parsed, "find_suppliers")
    if parsed.intent_hint == "products":
        intent = "products_from_supplier" if parsed.suppliers else "find_products"
        return _answer_products(db, parsed, intent)

    if any(_contains(text, g) for g in GREETINGS) and not has_filter:
        return ChatResponse(intent="help", message=HELP_TEXT, result_type="none")

    # "Who sells monitors?", "Suppliers in India", "Which suppliers sell electronics?"
    if parsed.asks_for_suppliers and not parsed.suppliers:
        return _answer_suppliers(db, parsed, "find_suppliers")

    # "Products from BoxCraft", "What does IronGate sell?"
    if parsed.suppliers:
        return _answer_products(db, parsed, "products_from_supplier")

    if parsed.best_rated and not parsed.asks_for_products and (parsed.categories or parsed.countries):
        return _answer_suppliers(db, parsed, "find_suppliers")

    if has_filter or parsed.cheapest or parsed.in_stock_only or parsed.asks_for_products:
        if parsed.countries and not (parsed.categories or parsed.brands or parsed.product_terms or parsed.asks_for_products):
            return _answer_suppliers(db, parsed, "find_suppliers")
        result = _answer_products(db, parsed, "find_products")
        if result.result_type == "none" and parsed.product_terms and not (parsed.categories or parsed.brands):
            return ChatResponse(
                intent="unknown",
                message="I couldn't find anything matching that. " + HELP_TEXT,
                result_type="none",
            )
        return result

    return ChatResponse(intent="unknown", message="I'm not sure what you're looking for. " + HELP_TEXT, result_type="none")
