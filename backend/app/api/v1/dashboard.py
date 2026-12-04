from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.deps import Context, _feature_enabled, get_db, has_permission, require_org, require_write
from app.models import AuditLog, Customer, Lead, Payment, Product, SalesInvoice, StatusHistory
from app.schemas.generated import PaymentRead, SalesInvoiceRead
from app.services.reports import expense_rows, grouped_chart, low_stock, money_float, not_cancelled, overview, profit_loss, purchase_rows, sales_rows, top_customers, top_products

_FEATURE = {
    "billing.read": "billing",
    "crm.read": "crm",
    "inventory.read": "inventory",
    "purchasing.read": "purchasing",
    "expenses.read": "expenses",
    "reports.read": "analytics",
}


def _dashboard_guard(request: Request, db: Session = Depends(get_db), ctx: Context = Depends(require_org)) -> None:
    name = request.url.path.rstrip("/").split("/")[-1]
    permission = _DASHBOARD_READ.get(name, "reports.read")
    require_write(ctx, permission)
    feature = _FEATURE.get(permission)
    if feature and ctx.organization_id and not _feature_enabled(db, ctx.organization_id, feature):
        raise HTTPException(status_code=403, detail="This feature is turned off for the organization")


router = APIRouter(prefix="/dashboard", tags=["Dashboard"], dependencies=[Depends(_dashboard_guard)])

_DASHBOARD_READ = {
    "overview": "billing.read",
    "sales-summary": "billing.read",
    "revenue-summary": "billing.read",
    "profit-summary": "reports.read",
    "expense-summary": "expenses.read",
    "customer-summary": "crm.read",
    "lead-summary": "crm.read",
    "inventory-summary": "inventory.read",
    "low-stock": "inventory.read",
    "top-selling-products": "billing.read",
    "top-customers": "billing.read",
    "recent-invoices": "billing.read",
    "recent-payments": "billing.read",
    "outstanding-payments": "billing.read",
    "sales-chart": "billing.read",
    "purchase-summary": "purchasing.read",
    "purchase-chart": "purchasing.read",
    "cash-flow": "billing.read",
    "activity-feed": "access.manage",
}


def _dump(model, rows):
    return [model.model_validate(row).model_dump(mode="json") for row in rows]


@router.get("/overview")
def dashboard_overview(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    fields = overview(db, ctx.organization_id)
    for permission, keys in {
        "crm.read": ("customers", "leads"),
        "purchasing.read": ("purchases",),
        "expenses.read": ("expenses",),
        "inventory.read": ("products",),
    }.items():
        if not has_permission(ctx, permission) or not _feature_enabled(db, ctx.organization_id, _FEATURE[permission]):
            for key in keys:
                fields.pop(key)
    return fields


@router.get("/sales-summary")
def sales_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = sales_rows(db, ctx.organization_id)
    return {"count": len(rows), "total": sum(row["grand_total"] for row in rows)}


@router.get("/purchase-summary")
def purchase_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = purchase_rows(db, ctx.organization_id)
    return {"count": len(rows), "total": sum(row["grand_total"] for row in rows)}


@router.get("/revenue-summary")
def revenue_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return {"revenue": overview(db, ctx.organization_id)["revenue"]}


@router.get("/profit-summary")
def profit_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return profit_loss(db, ctx.organization_id)


@router.get("/expense-summary")
def expense_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = expense_rows(db, ctx.organization_id)
    return {"count": len(rows), "total": sum(row["amount"] for row in rows)}


@router.get("/customer-summary")
def customer_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    total = db.scalar(select(func.count()).select_from(Customer).where(Customer.organization_id == ctx.organization_id)) or 0
    return {"customers": total}


@router.get("/lead-summary")
def lead_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    total = db.scalar(select(func.count()).select_from(Lead).where(Lead.organization_id == ctx.organization_id)) or 0
    return {"leads": total}


@router.get("/inventory-summary")
def inventory_summary(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    total = db.scalar(select(func.count()).select_from(Product).where(Product.organization_id == ctx.organization_id, Product.is_active.is_(True))) or 0
    return {"products": total, "low_stock": len(low_stock(db, ctx.organization_id))}


@router.get("/low-stock")
def dashboard_low_stock(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return low_stock(db, ctx.organization_id)


@router.get("/top-selling-products")
def top_selling(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return top_products(db, ctx.organization_id)


@router.get("/top-customers")
def highest_customers(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return top_customers(db, ctx.organization_id)


@router.get("/recent-invoices")
def recent_invoices(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(
        select(SalesInvoice)
        .where(SalesInvoice.organization_id == ctx.organization_id, not_cancelled(ctx.organization_id))
        .order_by(SalesInvoice.created_at.desc())
        .limit(10)
    ).all()
    return _dump(SalesInvoiceRead, rows)


@router.get("/recent-payments")
def recent_payments(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(select(Payment).where(Payment.organization_id == ctx.organization_id).order_by(Payment.created_at.desc()).limit(10)).all()
    return _dump(PaymentRead, rows)


@router.get("/outstanding-payments")
def outstanding_payments(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    kept = not_cancelled(ctx.organization_id)
    total = db.scalar(select(func.coalesce(func.sum(SalesInvoice.balance_due), 0)).where(SalesInvoice.organization_id == ctx.organization_id, kept))
    count = db.scalar(
        select(func.count()).select_from(SalesInvoice).where(SalesInvoice.organization_id == ctx.organization_id, SalesInvoice.balance_due > 0, kept)
    ) or 0
    return {"count": count, "outstanding": money_float(total)}


@router.get("/sales-chart")
def sales_chart(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return grouped_chart(db, SalesInvoice, SalesInvoice.grand_total, SalesInvoice.invoice_date, ctx.organization_id, extra=not_cancelled(ctx.organization_id))


@router.get("/purchase-chart")
def purchase_chart(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    from app.models import PurchaseInvoice

    return grouped_chart(db, PurchaseInvoice, PurchaseInvoice.grand_total, PurchaseInvoice.invoice_date, ctx.organization_id)


@router.get("/cash-flow")
def cash_flow(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "purchasing.read")
    if not _feature_enabled(db, ctx.organization_id, "purchasing"):
        raise HTTPException(status_code=403, detail="This feature is turned off for the organization")
    inflow = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.organization_id == ctx.organization_id, Payment.payment_direction == "in")
    )
    outflow = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(Payment.organization_id == ctx.organization_id, Payment.payment_direction == "out")
    )
    return {"inflow": money_float(inflow), "outflow": money_float(outflow)}


@router.get("/activity-feed")
def activity_feed(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    history = db.scalars(
        select(StatusHistory).where(StatusHistory.organization_id == ctx.organization_id).order_by(StatusHistory.changed_at.desc()).limit(20)
    ).all()
    audits = db.scalars(
        select(AuditLog).where(AuditLog.organization_id == ctx.organization_id).order_by(AuditLog.created_at.desc()).limit(20)
    ).all()
    return {
        "status_changes": [
            {"entity_type": row.entity_type, "entity_id": row.entity_id, "changed_at": row.changed_at} for row in history
        ],
        "audit": [{"action": row.action, "entity_type": row.entity_type, "entity_id": row.entity_id, "created_at": row.created_at} for row in audits],
    }
