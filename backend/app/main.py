"""FastAPI application: supplier and product endpoints plus the chatbot."""

from contextlib import asynccontextmanager
from decimal import Decimal
from typing import Annotated

import hmac

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from . import chat
from . import config
from .config import CORS_ORIGINS, MAX_QUERY_LENGTH, RATE_LIMIT_PER_MINUTE, SEED_ON_STARTUP
from .database import Base, SessionLocal, engine, get_db
from .models import Product, Supplier
from .ratelimit import RateLimiter
from .schemas import ChatRequest, ChatResponse, ProductOut, SupplierOut
from .seed import seed_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    if SEED_ON_STARTUP:
        with SessionLocal() as db:
            seed_database(db)
    yield


def require_token(request: Request) -> None:
    """Checks the bearer token when API_ACCESS_TOKEN is set; does nothing otherwise."""
    expected = config.API_ACCESS_TOKEN
    if not expected:
        return
    header = request.headers.get("Authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(token.encode(), expected.encode()):
        raise HTTPException(
            status_code=401,
            detail="An access token is required. Ask the server owner for one.",
            headers={"WWW-Authenticate": "Bearer"},
        )


app = FastAPI(
    title="Supplier & Product Chatbot API",
    version="1.0.0",
    description="Ask plain-English questions about suppliers and products, or query them directly.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)



@app.middleware("http")
async def strip_api_prefix(request: Request, call_next):
    """Lets the API also answer under /api/..., as when it is served next to the website on one domain."""
    path = request.scope["path"]
    if path == "/api" or path.startswith("/api/"):
        request.scope["path"] = path[4:] or "/"
    return await call_next(request)


DB = Annotated[Session, Depends(get_db)]

rate_limiter = RateLimiter(RATE_LIMIT_PER_MINUTE)


def limit_chat(request: Request) -> None:
    client = request.client.host if request.client else "unknown"
    allowed, retry_after = rate_limiter.allow(client)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many questions in a short time. Please wait a moment and try again.",
            headers={"Retry-After": str(retry_after)},
        )


def _product_out(product: Product) -> ProductOut:
    return chat._product_out(product)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/suppliers", response_model=list[SupplierOut], dependencies=[Depends(require_token)])
def list_suppliers(
    db: DB,
    category: str | None = None,
    country: str | None = None,
    min_rating: Annotated[Decimal | None, Query(ge=0, le=5)] = None,
):
    stmt = select(Supplier).order_by(Supplier.name)
    if category:
        stmt = stmt.where(func.lower(Supplier.category) == category.lower())
    if country:
        stmt = stmt.where(func.lower(Supplier.country) == country.lower())
    if min_rating is not None:
        stmt = stmt.where(Supplier.rating >= min_rating)
    return list(db.scalars(stmt))


@app.get("/suppliers/{supplier_id}", response_model=SupplierOut, dependencies=[Depends(require_token)])
def get_supplier(supplier_id: int, db: DB):
    supplier = db.get(Supplier, supplier_id)
    if supplier is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    return supplier


@app.get("/suppliers/{supplier_id}/products", response_model=list[ProductOut], dependencies=[Depends(require_token)])
def supplier_products(supplier_id: int, db: DB):
    if db.get(Supplier, supplier_id) is None:
        raise HTTPException(status_code=404, detail="Supplier not found")
    stmt = (
        select(Product)
        .options(joinedload(Product.supplier))
        .where(Product.supplier_id == supplier_id)
        .order_by(Product.name)
    )
    return [_product_out(p) for p in db.scalars(stmt)]


@app.get("/products", response_model=list[ProductOut], dependencies=[Depends(require_token)])
def list_products(
    db: DB,
    brand: str | None = None,
    category: str | None = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    max_price: Annotated[Decimal | None, Query(ge=0)] = None,
    in_stock: bool | None = None,
):
    stmt = select(Product).options(joinedload(Product.supplier)).order_by(Product.name)
    if brand:
        stmt = stmt.where(func.lower(Product.brand) == brand.lower())
    if category:
        stmt = stmt.where(func.lower(Product.category) == category.lower())
    if search:
        stmt = stmt.where(func.lower(Product.name).contains(search.lower()))
    if max_price is not None:
        stmt = stmt.where(Product.unit_price <= max_price)
    if in_stock is not None:
        stmt = stmt.where(Product.in_stock.is_(in_stock))
    return [_product_out(p) for p in db.scalars(stmt)]


@app.get("/products/{product_id}", response_model=ProductOut, dependencies=[Depends(require_token)])
def get_product(product_id: int, db: DB):
    product = db.get(Product, product_id, options=[joinedload(Product.supplier)])
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return _product_out(product)


@app.post("/chat", response_model=ChatResponse, dependencies=[Depends(require_token), Depends(limit_chat)])
def chat_post(request: ChatRequest, db: DB):
    return chat.answer(db, request.query)


@app.get("/chatbot", response_model=ChatResponse, dependencies=[Depends(require_token), Depends(limit_chat)])
def chat_get(db: DB, query: Annotated[str, Query(min_length=1, max_length=MAX_QUERY_LENGTH)]):
    """Same as POST /chat; kept so simple clients can use a GET request."""
    return chat.answer(db, query)
