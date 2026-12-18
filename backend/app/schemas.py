"""Pydantic models for API requests and responses."""

from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .config import MAX_QUERY_LENGTH


class SupplierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    category: str
    country: str
    email: str
    rating: Decimal


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    brand: str
    category: str
    unit_price: Decimal
    currency: str
    in_stock: bool
    supplier_id: int
    supplier_name: str


class ChatRequest(BaseModel):
    query: str = Field(min_length=1, max_length=MAX_QUERY_LENGTH)


class ChatResponse(BaseModel):
    intent: str
    message: str
    engine: Literal["rules", "claude"] = "rules"
    result_type: Literal["suppliers", "products", "none"]
    suppliers: list[SupplierOut] = []
    products: list[ProductOut] = []
