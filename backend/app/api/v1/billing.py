import uuid
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response as RawResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.mount import mount_collection, mount_item
from app.core.deps import Context, get_db, module_access, require_org, require_write
from app.models import (
    BillingSettings,
    CreditNote,
    Customer,
    DocumentSequence,
    InvoicePayment,
    InvoiceTemplate,
    Payment,
    PaymentMethod,
    Product,
    Quotation,
    QuotationItem,
    SalesInvoice,
    SalesInvoiceItem,
    SalesOrder,
    SalesOrderItem,
    SalesReturn,
    TaxGroup,
    TaxGroupRate,
    TaxRate,
)
from app.schemas.generated import (
    CreditNoteRead,
    DocumentSequenceCreate,
    DocumentSequenceRead,
    DocumentSequenceUpdate,
    InvoiceTemplateCreate,
    InvoiceTemplateRead,
    InvoiceTemplateUpdate,
    PaymentMethodCreate,
    PaymentMethodRead,
    PaymentRead,
    QuotationItemRead,
    SalesOrderItemRead,
    QuotationRead,
    SalesInvoiceItemRead,
    SalesInvoiceRead,
    SalesOrderRead,
    SalesReturnRead,
    TaxRateCreate,
    TaxRateRead,
    TaxRateUpdate,
    WarehouseRead,
)
from app.schemas.requests import (
    AllocateInvoices,
    AllocationIn,
    BillingSettingsResponse,
    BillingSettingsUpdateRequest,
    CreditNoteCreateRequest,
    InvoiceCreateBody,
    PaymentCreateRequest,
    QuickInvoiceCreateBody,
    QuickInvoiceProductRead,
    QuotationCreateRequest,
    ReturnCreateRequest,
    SalesOrderCreateRequest,
    TaxGroupCreateRequest,
)
from app.services.common import apply_update, create_model, get_scoped, invoice_sequence, sequence_financial_year, set_status, status_key
from app.services.documents import (
    allocate_customer_payment,
    cancel_invoice,
    complete_return,
    create_credit_note,
    create_invoice,
    create_quotation,
    create_quick_invoice,
    create_return,
    create_sales_order,
    delete_customer_payment,
    delete_quotation,
    delete_sales_order,
    post_invoice,
    quick_invoice_warehouses,
    refund_payment,
    update_sales_invoice,
)
from app.services.pdf import build_invoice_pdf, build_pdf
from app.services.reports import customer_ledger, not_cancelled

router = APIRouter(prefix="/billing", dependencies=[Depends(module_access("billing.read", "billing.write", "billing"))])
P = "billing.write"
QUICK_BILLING_ACCESS = Depends(module_access(P, P, "quick_billing"))

mount_collection(router, name="sequences", path="/sequences", model=DocumentSequence, read=DocumentSequenceRead, create=DocumentSequenceCreate, tag="Billing - Settings & Masters", permission="settings.write")
mount_item(router, name="sequences", path="/sequences", model=DocumentSequence, read=DocumentSequenceRead, update=DocumentSequenceUpdate, tag="Billing - Settings & Masters", permission="settings.write", can_get=False, can_delete=False)
mount_collection(router, name="tax_rates", path="/tax-rates", model=TaxRate, read=TaxRateRead, create=TaxRateCreate, tag="Billing - Settings & Masters", search=("name", "tax_code"), permission="settings.write")
mount_item(router, name="tax_rates", path="/tax-rates", model=TaxRate, read=TaxRateRead, update=TaxRateUpdate, tag="Billing - Settings & Masters", permission="settings.write", can_get=False, can_delete=False)
mount_collection(router, name="payment_methods", path="/payment-methods", model=PaymentMethod, read=PaymentMethodRead, create=PaymentMethodCreate, tag="Billing - Settings & Masters", search=("display_name",), permission="settings.write")
mount_collection(router, name="templates", path="/invoice-templates", model=InvoiceTemplate, read=InvoiceTemplateRead, create=InvoiceTemplateCreate, tag="Billing - Settings & Masters", search=("name",), permission="settings.write")
mount_item(router, name="templates", path="/invoice-templates", model=InvoiceTemplate, read=InvoiceTemplateRead, update=InvoiceTemplateUpdate, tag="Billing - Settings & Masters", permission="settings.write", can_get=False, can_delete=False)


def _billing_settings_response(db: Session, row: BillingSettings) -> BillingSettingsResponse:
    sequence = invoice_sequence(db, row.organization_id)
    return BillingSettingsResponse.model_validate({
        **{key: getattr(row, key) for key in BillingSettingsResponse.model_fields if key != "invoice_sequence"},
        "invoice_sequence": {
            "next_number": str(sequence.next_number if sequence else 1),
            "padding": sequence.padding if sequence else 5,
            "reset": "financial_year" if sequence and sequence.reset_period == "yearly" and "{financial_year}" in (row.invoice_number_format or "") else "never",
            "financial_year_start": sequence_financial_year(sequence) if sequence else None,
            "default_pattern": f"{sequence.prefix}{{number}}{sequence.suffix or ''}" if sequence else None,
        },
    })


@router.get("/settings", response_model=BillingSettingsResponse, tags=["Billing - Settings & Masters"])
def get_settings(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    row = db.get(BillingSettings, ctx.organization_id)
    if row is None:
        row = BillingSettings(organization_id=ctx.organization_id)
        db.add(row)
        db.flush()
        db.refresh(row)
    return _billing_settings_response(db, row)


@router.put("/settings", response_model=BillingSettingsResponse, tags=["Billing - Settings & Masters"])
def update_settings(body: BillingSettingsUpdateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "settings.write")
    row = db.get(BillingSettings, ctx.organization_id, with_for_update=True)
    if row is None:
        row = BillingSettings(organization_id=ctx.organization_id)
        db.add(row)
        db.flush()
    updates = body.model_dump(exclude_unset=True, exclude={"logo_data_url", "invoice_template", "invoice_next_number", "invoice_sequence_reset"})
    config_updates = body.model_dump(include={"logo_data_url", "invoice_template"}, exclude_unset=True)
    if config_updates:
        updates["configuration"] = {**updates.get("configuration", row.configuration), **config_updates}
    pattern = updates.get("invoice_number_format", row.invoice_number_format)
    if body.invoice_sequence_reset == "financial_year" and "{financial_year}" not in (pattern or ""):
        raise HTTPException(status_code=422, detail="A financial-year reset requires the financial year in the invoice number")
    if body.invoice_next_number is not None or body.invoice_sequence_reset is not None or "invoice_number_format" in updates:
        sequence = invoice_sequence(
            db, ctx.organization_id, create=bool(pattern) or body.invoice_next_number is not None, lock=True,
        )
        if sequence is not None:
            if body.invoice_sequence_reset == "never" or "{financial_year}" not in (pattern or ""):
                if sequence.reset_period == "yearly":
                    sequence.reset_period = "never"
                    sequence.last_reset_key = None
            elif body.invoice_sequence_reset == "financial_year" or sequence.reset_period == "yearly":
                if sequence.reset_period != "yearly" or body.invoice_next_number is not None:
                    today = date.today()
                    financial_year = today.year - int(today.month < 4)
                    sequence.last_reset_key = f"FY:{max(financial_year, sequence_financial_year(sequence) or 0):04d}"
                sequence.reset_period = "yearly"
            if body.invoice_next_number is not None:
                sequence.next_number = int(body.invoice_next_number)
    return _billing_settings_response(db, apply_update(db, row, updates, ctx))


@router.delete("/settings/logo", response_model=BillingSettingsResponse, tags=["Billing - Settings & Masters"])
def remove_company_logo(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return update_settings(BillingSettingsUpdateRequest(logo_data_url=None), db, ctx)


@router.get("/tax-groups", tags=["Billing - Settings & Masters"])
def list_tax_groups(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return db.scalars(select(TaxGroup).where(TaxGroup.organization_id == ctx.organization_id).order_by(TaxGroup.name)).all()


@router.post("/tax-groups", status_code=201, tags=["Billing - Settings & Masters"])
def create_tax_group(body: TaxGroupCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "settings.write")
    group = create_model(db, TaxGroup, {"organization_id": ctx.organization_id, "name": body.name}, ctx, "tax_groups")
    for index, tax_rate_id in enumerate(body.tax_rate_ids):
        db.add(TaxGroupRate(organization_id=ctx.organization_id, tax_group_id=group.id, tax_rate_id=tax_rate_id, sort_order=index))
    db.flush()
    return group


def _page(rows, page: int, page_size: int):
    start = (page - 1) * page_size
    return {"items": rows[start : start + page_size], "total": len(rows), "page": page, "page_size": page_size}


@router.get("/quotations", tags=["Billing - Quotations & Sales Orders"])
def list_quotations(page: int = 1, page_size: int = 20, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(select(Quotation).where(Quotation.organization_id == ctx.organization_id).order_by(Quotation.created_at.desc())).all()
    return _page(rows, page, page_size)


@router.post("/quotations", response_model=QuotationRead, status_code=201, tags=["Billing - Quotations & Sales Orders"])
def add_quotation(body: QuotationCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return create_quotation(db, ctx, body)


@router.get("/quotations/{id}", response_model=QuotationRead, tags=["Billing - Quotations & Sales Orders"])
def get_quotation(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return get_scoped(db, Quotation, id, ctx.organization_id)


@router.get("/quotations/{id}/items", response_model=list[QuotationItemRead], tags=["Billing - Quotations & Sales Orders"])
def quotation_items(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Quotation, id, ctx.organization_id)
    return db.scalars(select(QuotationItem).where(QuotationItem.organization_id == ctx.organization_id, QuotationItem.quotation_id == id)).all()


@router.put("/quotations/{id}", response_model=QuotationRead, tags=["Billing - Quotations & Sales Orders"])
def update_quotation(id: uuid.UUID, body: QuotationCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    current = get_scoped(db, Quotation, id, ctx.organization_id)
    if status_key(db, current.status_id) not in {None, "draft"}:
        raise HTTPException(status_code=409, detail="Only draft quotations can be edited")
    db.delete(current)
    db.flush()
    return create_quotation(db, ctx, body)


@router.delete("/quotations/{id}", status_code=204, tags=["Billing - Quotations & Sales Orders"])
def remove_quotation(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    delete_quotation(db, ctx, get_scoped(db, Quotation, id, ctx.organization_id))


@router.post("/quotations/{id}/send", response_model=QuotationRead, tags=["Billing - Quotations & Sales Orders"])
def send_quotation(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, Quotation, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="quotation", status_key="sent")


@router.post("/quotations/{id}/accept", response_model=QuotationRead, tags=["Billing - Quotations & Sales Orders"])
def accept_quotation(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, Quotation, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="quotation", status_key="accepted")


@router.post("/quotations/{id}/reject", response_model=QuotationRead, tags=["Billing - Quotations & Sales Orders"])
def reject_quotation(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, Quotation, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="quotation", status_key="rejected")


@router.post("/quotations/{id}/convert-to-order", response_model=SalesOrderRead, tags=["Billing - Quotations & Sales Orders"])
def quotation_to_order(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    quotation = get_scoped(db, Quotation, id, ctx.organization_id)
    order = create_sales_order(db, ctx, quotation, quotation)
    set_status(db, quotation, ctx=ctx, module_key="billing", entity_key="quotation", status_key="accepted")
    return order


@router.get("/orders", tags=["Billing - Quotations & Sales Orders"])
def list_orders(page: int = 1, page_size: int = 20, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(select(SalesOrder).where(SalesOrder.organization_id == ctx.organization_id).order_by(SalesOrder.created_at.desc())).all()
    return _page(rows, page, page_size)


@router.post("/orders", response_model=SalesOrderRead, status_code=201, tags=["Billing - Quotations & Sales Orders"])
def add_order(body: SalesOrderCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return create_sales_order(db, ctx, body)


@router.get("/orders/{id}", response_model=SalesOrderRead, tags=["Billing - Quotations & Sales Orders"])
def get_order(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return get_scoped(db, SalesOrder, id, ctx.organization_id)


@router.get("/orders/{id}/items", response_model=list[SalesOrderItemRead], tags=["Billing - Quotations & Sales Orders"])
def order_items(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, SalesOrder, id, ctx.organization_id)
    return db.scalars(select(SalesOrderItem).where(SalesOrderItem.sales_order_id == id)).all()


@router.put("/orders/{id}", response_model=SalesOrderRead, tags=["Billing - Quotations & Sales Orders"])
def update_order(id: uuid.UUID, body: SalesOrderCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    current = get_scoped(db, SalesOrder, id, ctx.organization_id)
    if status_key(db, current.status_id) not in {None, "draft"}:
        raise HTTPException(status_code=409, detail="Only draft sales orders can be edited")
    db.delete(current)
    db.flush()
    return create_sales_order(db, ctx, body)


@router.delete("/orders/{id}", status_code=204, tags=["Billing - Quotations & Sales Orders"])
def remove_order(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    delete_sales_order(db, ctx, get_scoped(db, SalesOrder, id, ctx.organization_id))


@router.post("/orders/{id}/confirm", response_model=SalesOrderRead, tags=["Billing - Quotations & Sales Orders"])
def confirm_order(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, SalesOrder, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="sales_order", status_key="confirmed")


@router.post("/orders/{id}/cancel", response_model=SalesOrderRead, tags=["Billing - Quotations & Sales Orders"])
def cancel_order(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, SalesOrder, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="sales_order", status_key="cancelled")


@router.post("/orders/{id}/convert-to-invoice", response_model=SalesInvoiceRead, tags=["Billing - Quotations & Sales Orders"])
def order_to_invoice(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    order = get_scoped(db, SalesOrder, id, ctx.organization_id)
    if status_key(db, order.status_id) != "confirmed":
        raise HTTPException(status_code=409, detail="Complete the sales order before creating an invoice")
    invoice = create_invoice(db, ctx, order, order)
    set_status(db, order, ctx=ctx, module_key="billing", entity_key="sales_order", status_key="invoiced")
    return invoice


@router.get("/invoices", tags=["Billing - Invoices & Payments"])
def list_invoices(page: int = 1, page_size: int = 20, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(select(SalesInvoice).where(SalesInvoice.organization_id == ctx.organization_id).order_by(SalesInvoice.created_at.desc())).all()
    return _page(rows, page, page_size)


@router.post("/invoices", response_model=SalesInvoiceRead, status_code=201, tags=["Billing - Invoices & Payments"])
def add_invoice(body: InvoiceCreateBody, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return create_invoice(db, ctx, body)


@router.post("/invoices/quick", response_model=SalesInvoiceRead, status_code=201, tags=["Billing - Invoices & Payments"], dependencies=[QUICK_BILLING_ACCESS])
def add_quick_invoice(body: QuickInvoiceCreateBody, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return create_quick_invoice(db, ctx, body)


@router.get("/invoices/quick/warehouses", response_model=list[WarehouseRead], tags=["Billing - Invoices & Payments"], dependencies=[QUICK_BILLING_ACCESS])
def list_quick_invoice_warehouses(branch_id: uuid.UUID | None = None, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return quick_invoice_warehouses(db, ctx, branch_id)


@router.get("/invoices/quick/products", response_model=list[QuickInvoiceProductRead], tags=["Billing - Invoices & Payments"], dependencies=[QUICK_BILLING_ACCESS])
def list_quick_invoice_products(q: str = Query("", max_length=180), limit: int = Query(15, ge=1, le=100), db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    term = q.strip().lower()
    exact_match = (func.lower(Product.barcode) == term) | (func.lower(Product.sku) == term)
    stmt = select(Product).where(Product.organization_id == ctx.organization_id, Product.is_active.is_(True))
    if term:
        stmt = stmt.where(
            Product.name.icontains(term, autoescape=True)
            | Product.sku.icontains(term, autoescape=True)
            | Product.barcode.icontains(term, autoescape=True)
        ).order_by(func.coalesce(exact_match, False).desc())
    return db.scalars(stmt.order_by(Product.name, Product.id).limit(limit)).all()


@router.get("/invoices/{id}", response_model=SalesInvoiceRead, tags=["Billing - Invoices & Payments"])
def get_invoice(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return get_scoped(db, SalesInvoice, id, ctx.organization_id)


@router.get("/invoices/{id}/items", response_model=list[SalesInvoiceItemRead], tags=["Billing - Invoices & Payments"])
def invoice_items(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, SalesInvoice, id, ctx.organization_id)
    return db.scalars(select(SalesInvoiceItem).where(SalesInvoiceItem.invoice_id == id)).all()


@router.put("/invoices/{id}", response_model=SalesInvoiceRead, tags=["Billing - Invoices & Payments"])
def update_invoice(id: uuid.UUID, body: InvoiceCreateBody, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    current = get_scoped(db, SalesInvoice, id, ctx.organization_id, lock=True)
    return update_sales_invoice(db, ctx, current, body)


@router.post("/invoices/{id}/approve", response_model=SalesInvoiceRead, tags=["Billing - Invoices & Payments"])
def approve_invoice(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, SalesInvoice, id, ctx.organization_id, lock=True), ctx=ctx, module_key="billing", entity_key="sales_invoice", status_key="approved")


@router.post("/invoices/{id}/post", response_model=SalesInvoiceRead, tags=["Billing - Invoices & Payments"])
def post_sales_invoice(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return post_invoice(db, ctx, get_scoped(db, SalesInvoice, id, ctx.organization_id, lock=True))


@router.post("/invoices/{id}/cancel", response_model=SalesInvoiceRead, tags=["Billing - Invoices & Payments"])
def cancel_sales_invoice(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return cancel_invoice(db, ctx, get_scoped(db, SalesInvoice, id, ctx.organization_id, lock=True))


@router.get("/invoices/{id}/pdf", tags=["Billing - Invoices & Payments"])
def invoice_pdf(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    invoice = get_scoped(db, SalesInvoice, id, ctx.organization_id)
    customer = db.get(Customer, invoice.customer_id)
    items = db.scalars(select(SalesInvoiceItem).where(SalesInvoiceItem.invoice_id == invoice.id)).all()
    filename = invoice.invoice_no.replace('"', "").replace("/", "-")
    settings = db.get(BillingSettings, ctx.organization_id)
    config = settings.configuration if settings else {}
    return RawResponse(build_invoice_pdf(
        invoice, customer, items, logo=config.get("logo_data_url"), template=config.get("invoice_template"),
    ), media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="{filename}.pdf"'})


@router.get("/invoices/{id}/payments", tags=["Billing - Invoices & Payments"])
def invoice_payments(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, SalesInvoice, id, ctx.organization_id)
    links = db.scalars(select(InvoicePayment).where(InvoicePayment.organization_id == ctx.organization_id, InvoicePayment.invoice_id == id)).all()
    history = []
    for link in links:
        payment = db.get(Payment, link.payment_id)
        history.append({
            "payment_id": link.payment_id,
            "payment_no": payment.payment_no if payment else "",
            "payment_date": payment.payment_date if payment else None,
            "amount_applied": link.amount_applied,
            "payment_status": payment.payment_status if payment else "",
            "reference_no": payment.reference_no if payment else None,
        })
    return history


@router.get("/invoices/{id}/outstanding", tags=["Billing - Invoices & Payments"])
def invoice_outstanding(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    invoice = get_scoped(db, SalesInvoice, id, ctx.organization_id)
    db.refresh(invoice)
    return {"invoice_id": invoice.id, "grand_total": invoice.grand_total, "amount_paid": invoice.amount_paid, "balance_due": invoice.balance_due}


@router.get("/payments", tags=["Billing - Invoices & Payments"])
def list_payments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    customer_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    ctx: Context = Depends(require_org),
):
    filters = [Payment.organization_id == ctx.organization_id, Payment.payment_direction == "in"]
    if customer_id is not None:
        filters.append(Payment.customer_id == customer_id)
    total = db.scalar(select(func.count()).select_from(Payment).where(*filters))
    rows = db.scalars(
        select(Payment).where(*filters)
        .order_by(Payment.created_at.desc(), Payment.id.desc())
        .offset((page - 1) * page_size).limit(page_size)
    ).all()
    payload = []
    for row in rows:
        data = PaymentRead.model_validate(row).model_dump(mode="json")
        customer = db.get(Customer, row.customer_id) if row.customer_id else None
        data["customer_name"] = customer.display_name if customer else ""
        invoices = []
        for link in db.scalars(select(InvoicePayment).where(InvoicePayment.organization_id == ctx.organization_id, InvoicePayment.payment_id == row.id)).all():
            invoice = db.get(SalesInvoice, link.invoice_id)
            if invoice:
                invoices.append({"id": str(invoice.id), "invoice_no": invoice.invoice_no, "amount_applied": link.amount_applied})
        data["invoices"] = invoices
        payload.append(data)
    return {"items": payload, "total": total, "page": page, "page_size": page_size}


class CustomerPaymentCreate(PaymentCreateRequest):
    invoice_id: uuid.UUID | None = None


@router.post("/payments", response_model=PaymentRead, status_code=201, tags=["Billing - Invoices & Payments"])
def add_payment(body: CustomerPaymentCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    if body.customer_id is None:
        raise HTTPException(status_code=422, detail="customer_id is required")
    if body.invoice_id is not None:
        invoice = get_scoped(db, SalesInvoice, body.invoice_id, ctx.organization_id, lock=True)
        if invoice.customer_id != body.customer_id:
            raise HTTPException(status_code=422, detail="The bill belongs to a different customer")
    payment = record_payment_in(db, ctx, body)
    if body.invoice_id is not None:
        return allocate_customer_payment(db, ctx, payment, [AllocationIn(invoice_id=body.invoice_id, amount=body.amount)])
    return payment


def record_payment_in(db, ctx, body):
    from app.services.documents import record_payment

    return record_payment(db, ctx, direction="in", body=body)


@router.get("/payments/{id}", response_model=PaymentRead, tags=["Billing - Invoices & Payments"])
def get_payment(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return get_scoped(db, Payment, id, ctx.organization_id)


@router.delete("/payments/{id}", status_code=204, tags=["Billing - Invoices & Payments"])
def delete_payment(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    delete_customer_payment(db, ctx, id)
    return RawResponse(status_code=204)


@router.post("/payments/{id}/allocate", tags=["Billing - Invoices & Payments"])
def allocate_payment(id: uuid.UUID, body: AllocateInvoices, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    payment = get_scoped(db, Payment, id, ctx.organization_id)
    allocate_customer_payment(db, ctx, payment, body.allocations)
    return {"payment_id": id}


@router.post("/payments/{id}/refund", response_model=PaymentRead, tags=["Billing - Invoices & Payments"])
def refund(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return refund_payment(db, ctx, get_scoped(db, Payment, id, ctx.organization_id))


@router.get("/customers/{customer_id}/outstanding", tags=["Billing - Invoices & Payments"])
def customer_outstanding(customer_id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, customer_id, ctx.organization_id)
    outstanding, billed = db.execute(
        select(func.coalesce(func.sum(SalesInvoice.balance_due), 0), func.coalesce(func.sum(SalesInvoice.grand_total), 0)).where(
            SalesInvoice.organization_id == ctx.organization_id,
            SalesInvoice.customer_id == customer_id,
            not_cancelled(ctx.organization_id),
        )
    ).one()
    return {"customer_id": customer_id, "outstanding": outstanding, "billed": billed}


@router.get("/customers/{customer_id}/ledger", tags=["Billing - Invoices & Payments"])
def ledger(customer_id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, customer_id, ctx.organization_id)
    return customer_ledger(db, ctx.organization_id, customer_id)


@router.get("/returns", tags=["Billing - Returns & Credit Notes"])
def list_returns(page: int = 1, page_size: int = 20, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(select(SalesReturn).where(SalesReturn.organization_id == ctx.organization_id).order_by(SalesReturn.created_at.desc())).all()
    return _page(rows, page, page_size)


@router.post("/returns", response_model=SalesReturnRead, status_code=201, tags=["Billing - Returns & Credit Notes"])
def add_return(body: ReturnCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return create_return(db, ctx, body)


@router.get("/returns/{id}", response_model=SalesReturnRead, tags=["Billing - Returns & Credit Notes"])
def get_return(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return get_scoped(db, SalesReturn, id, ctx.organization_id)


@router.post("/returns/{id}/approve", response_model=SalesReturnRead, tags=["Billing - Returns & Credit Notes"])
def approve_return(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, SalesReturn, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="sales_return", status_key="approved")


@router.post("/returns/{id}/complete", response_model=SalesReturnRead, tags=["Billing - Returns & Credit Notes"])
def finish_return(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return complete_return(db, ctx, get_scoped(db, SalesReturn, id, ctx.organization_id))


@router.get("/credit-notes", tags=["Billing - Returns & Credit Notes"])
def list_credit_notes(page: int = 1, page_size: int = 20, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.scalars(select(CreditNote).where(CreditNote.organization_id == ctx.organization_id).order_by(CreditNote.created_at.desc())).all()
    return _page(rows, page, page_size)


@router.post("/credit-notes", response_model=CreditNoteRead, status_code=201, tags=["Billing - Returns & Credit Notes"])
def add_credit_note(body: CreditNoteCreateRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return create_credit_note(db, ctx, body)


@router.get("/credit-notes/{id}", response_model=CreditNoteRead, tags=["Billing - Returns & Credit Notes"])
def get_credit_note(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return get_scoped(db, CreditNote, id, ctx.organization_id)


@router.post("/credit-notes/{id}/issue", response_model=CreditNoteRead, tags=["Billing - Returns & Credit Notes"])
def issue_credit_note(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, CreditNote, id, ctx.organization_id), ctx=ctx, module_key="billing", entity_key="credit_note", status_key="issued")
