"""Fictional sample data. Every company, brand and email here is made up."""

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Product, Supplier

SUPPLIERS = [
    # name, category, country, email, rating
    ("Northwind Components", "Electronics", "India", "sales@northwind.example", "4.6"),
    ("Brightline Electronics", "Electronics", "Germany", "orders@brightline.example", "4.2"),
    ("PaperTrail Office Co", "Office Supplies", "India", "hello@papertrail.example", "4.4"),
    ("DeskWorks Supply", "Office Supplies", "United States", "support@deskworks.example", "3.9"),
    ("BoxCraft Packaging", "Packaging", "India", "info@boxcraft.example", "4.7"),
    ("GreenWrap Solutions", "Packaging", "Netherlands", "contact@greenwrap.example", "4.1"),
    ("IronGate Tools", "Industrial Tools", "Japan", "sales@irongate.example", "4.8"),
    ("Steelridge Metals", "Raw Materials", "India", "orders@steelridge.example", "4.3"),
]

PRODUCTS = [
    # name, brand, category, price, currency, in_stock, supplier name
    ("USB-C Charging Cable 1m", "Voltix", "Electronics", "4.50", "USD", True, "Northwind Components"),
    ("Wireless Mouse", "Voltix", "Electronics", "12.90", "USD", True, "Northwind Components"),
    ("24-inch LED Monitor", "Clarity", "Electronics", "139.00", "USD", True, "Brightline Electronics"),
    ("Mechanical Keyboard", "Clarity", "Electronics", "59.00", "USD", False, "Brightline Electronics"),
    ("Industrial Temperature Sensor", "Sensora", "Electronics", "34.75", "USD", True, "Brightline Electronics"),
    ("A4 Copier Paper (500 sheets)", "PaperLeaf", "Office Supplies", "5.20", "USD", True, "PaperTrail Office Co"),
    ("Gel Pen Pack (10)", "PaperLeaf", "Office Supplies", "3.80", "USD", True, "PaperTrail Office Co"),
    ("Ergonomic Office Chair", "SitWell", "Office Supplies", "189.00", "USD", True, "DeskWorks Supply"),
    ("Adjustable Standing Desk", "SitWell", "Office Supplies", "329.00", "USD", False, "DeskWorks Supply"),
    ("Corrugated Shipping Box (Medium)", "BoxCraft", "Packaging", "0.85", "USD", True, "BoxCraft Packaging"),
    ("Bubble Wrap Roll 50m", "BoxCraft", "Packaging", "18.40", "USD", True, "BoxCraft Packaging"),
    ("Compostable Mailer Bag", "EcoSeal", "Packaging", "0.42", "USD", True, "GreenWrap Solutions"),
    ("Paper Packing Tape", "EcoSeal", "Packaging", "2.95", "USD", True, "GreenWrap Solutions"),
    ("Cordless Drill 18V", "Forgeline", "Industrial Tools", "84.00", "USD", True, "IronGate Tools"),
    ("Torque Wrench Set", "Forgeline", "Industrial Tools", "67.50", "USD", True, "IronGate Tools"),
    ("Safety Gloves (Pair)", "Forgeline", "Industrial Tools", "6.25", "USD", True, "IronGate Tools"),
    ("Stainless Steel Sheet 1mm", "Steelridge", "Raw Materials", "42.00", "USD", True, "Steelridge Metals"),
    ("Aluminium Rod 10mm", "Steelridge", "Raw Materials", "11.30", "USD", True, "Steelridge Metals"),
]


def seed_database(db: Session) -> bool:
    """Insert the sample data if the database has no suppliers. Returns True if it seeded."""
    if db.scalar(select(Supplier.id).limit(1)) is not None:
        return False

    by_name: dict[str, Supplier] = {}
    for name, category, country, email, rating in SUPPLIERS:
        supplier = Supplier(name=name, category=category, country=country, email=email, rating=Decimal(rating))
        db.add(supplier)
        by_name[name] = supplier
    db.flush()

    for name, brand, category, price, currency, in_stock, supplier_name in PRODUCTS:
        db.add(
            Product(
                name=name,
                brand=brand,
                category=category,
                unit_price=Decimal(price),
                currency=currency,
                in_stock=in_stock,
                supplier_id=by_name[supplier_name].id,
            )
        )
    db.commit()
    return True
