import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.v1.mount import mount_collection, mount_item
from app.core.deps import Context, get_db, module_access, require_org, require_write
from app.models import (
    Activity,
    Customer,
    CustomerAddress,
    CustomerContact,
    CustomerNote,
    CustomerSource,
    CustomerTag,
    InvoicePayment,
    Lead,
    LeadSource,
    Opportunity,
    OrganizationMember,
    StatusGroup,
    StatusHistory,
    WorkflowStep,
    User,
    Payment,
    SalesInvoice,
    StatusDefinition,
    Tag,
)
from app.schemas.generated import (
    ActivityCreate,
    ActivityRead,
    ActivityUpdate,
    CustomerAddressCreate,
    CustomerAddressRead,
    CustomerAddressUpdate,
    CustomerContactCreate,
    CustomerContactRead,
    CustomerContactUpdate,
    CustomerCreate,
    CustomerNoteCreate,
    CustomerNoteRead,
    CustomerRead,
    CustomerSourceCreate,
    CustomerSourceRead,
    CustomerUpdate,
    LeadCreate,
    LeadRead,
    LeadSourceCreate,
    LeadSourceRead,
    LeadUpdate,
    OpportunityCreate,
    OpportunityRead,
    OpportunityUpdate,
    TagCreate,
    TagRead,
    TagUpdate,
)
from app.schemas.base import Page
from app.schemas.requests import AssignRequest, IdList, StatusChange
from app.services.common import create_model, delete_model, get_scoped, get_status, list_where, paginate, set_status
from app.services.documents import convert_lead

router = APIRouter(prefix="/crm", dependencies=[Depends(module_access("crm.read", "crm.write", "crm"))])
P = "crm.write"


@router.get("/activities/my-tasks", tags=["CRM - Opportunities & Activities"])
def my_tasks(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return db.scalars(
        select(Activity).where(
            Activity.organization_id == ctx.organization_id,
            Activity.assigned_to == ctx.user.id,
            Activity.completed_at.is_(None),
        )
    ).all()


@router.get("/activities/upcoming", tags=["CRM - Opportunities & Activities"])
def upcoming(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    return db.scalars(
        select(Activity)
        .where(Activity.organization_id == ctx.organization_id, Activity.completed_at.is_(None), Activity.due_at.is_not(None))
        .order_by(Activity.due_at)
    ).all()


mount_collection(router, name="customers", path="/customers", model=Customer, read=CustomerRead, create=CustomerCreate, tag="CRM - Customers", search=("display_name", "legal_name", "customer_code", "email", "phone", "tax_registration_no"), permission=P)
mount_item(router, name="customers", path="/customers", model=Customer, read=CustomerRead, update=CustomerUpdate, tag="CRM - Customers", permission=P)
mount_collection(router, name="lead_sources", path="/lead-sources", model=LeadSource, read=LeadSourceRead, create=LeadSourceCreate, tag="CRM - Leads", search=("name",), permission=P)
mount_collection(router, name="customer_sources", path="/customer-sources", model=CustomerSource, read=CustomerSourceRead, create=CustomerSourceCreate, tag="CRM - Leads", search=("name",), permission=P)
mount_collection(router, name="leads", path="/leads", model=Lead, read=LeadRead, create=None, tag="CRM - Leads", search=("lead_code", "contact_name", "company_name", "email"), permission=P, include_list=False)
mount_item(router, name="leads", path="/leads", model=Lead, read=LeadRead, update=LeadUpdate, tag="CRM - Leads", permission=P, can_delete=False)
mount_collection(router, name="opportunities", path="/opportunities", model=Opportunity, read=OpportunityRead, create=None, tag="CRM - Opportunities & Activities", search=("title", "opportunity_code"), permission=P)
mount_item(router, name="opportunities", path="/opportunities", model=Opportunity, read=OpportunityRead, update=OpportunityUpdate, tag="CRM - Opportunities & Activities", permission=P)
mount_collection(router, name="activities", path="/activities", model=Activity, read=ActivityRead, create=ActivityCreate, tag="CRM - Opportunities & Activities", search=("subject",), permission=P)
mount_item(router, name="activities", path="/activities", model=Activity, read=ActivityRead, update=ActivityUpdate, tag="CRM - Opportunities & Activities", permission=P)
mount_collection(router, name="tags", path="/tags", model=Tag, read=TagRead, create=TagCreate, tag="CRM - Opportunities & Activities", search=("name",), permission=P)
mount_item(router, name="tags", path="/tags", model=Tag, read=TagRead, update=TagUpdate, tag="CRM - Opportunities & Activities", permission=P, can_get=False)


@router.get("/customers/{id}/contacts", response_model=list[CustomerContactRead], tags=["CRM - Customers"])
def list_contacts(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, id, ctx.organization_id)
    return list_where(db, CustomerContact, ctx.organization_id, customer_id=id)


@router.post("/customers/{id}/contacts", response_model=CustomerContactRead, status_code=201, tags=["CRM - Customers"])
def add_contact(id: uuid.UUID, body: CustomerContactCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    get_scoped(db, Customer, id, ctx.organization_id)
    data = body.model_dump(exclude_unset=True)
    data.update(organization_id=ctx.organization_id, customer_id=id)
    return create_model(db, CustomerContact, data, ctx, "customer_contacts")


@router.put("/customers/{id}/contacts/{contact_id}", response_model=CustomerContactRead, tags=["CRM - Customers"])
def update_contact(id: uuid.UUID, contact_id: uuid.UUID, body: CustomerContactUpdate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    row = get_scoped(db, CustomerContact, contact_id, ctx.organization_id)
    if row.customer_id != id:
        raise HTTPException(status_code=404, detail="Not found")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(row, key, value)
    db.flush()
    db.refresh(row)
    return row


@router.delete("/customers/{id}/contacts/{contact_id}", status_code=204, tags=["CRM - Customers"])
def delete_contact(id: uuid.UUID, contact_id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    row = get_scoped(db, CustomerContact, contact_id, ctx.organization_id)
    db.delete(row)
    db.flush()
    return None


@router.get("/customers/{id}/addresses", response_model=list[CustomerAddressRead], tags=["CRM - Customers"])
def list_addresses(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, id, ctx.organization_id)
    return list_where(db, CustomerAddress, ctx.organization_id, customer_id=id)


def _billing_addresses(db: Session, organization_id: uuid.UUID, customer_id: uuid.UUID) -> list[CustomerAddress]:
    return list_where(db, CustomerAddress, organization_id, customer_id=customer_id, address_type="billing")


@router.post("/customers/{id}/addresses", response_model=CustomerAddressRead, status_code=201, tags=["CRM - Customers"])
def add_address(id: uuid.UUID, body: CustomerAddressCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    get_scoped(db, Customer, id, ctx.organization_id)
    if body.address_type == "billing" and _billing_addresses(db, ctx.organization_id, id):
        raise HTTPException(status_code=409, detail="This customer already has a billing address. Update that address instead of adding another.")
    data = body.model_dump(exclude_unset=True)
    data.update(organization_id=ctx.organization_id, customer_id=id)
    return create_model(db, CustomerAddress, data, ctx, "customer_addresses")


@router.put("/customers/{id}/addresses/{address_id}", response_model=CustomerAddressRead, tags=["CRM - Customers"])
def update_address(id: uuid.UUID, address_id: uuid.UUID, body: CustomerAddressUpdate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    row = get_scoped(db, CustomerAddress, address_id, ctx.organization_id)
    if row.customer_id != id:
        raise HTTPException(status_code=404, detail="Address not found")
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(row, key, value)
    if row.address_type == "billing":
        for extra in _billing_addresses(db, ctx.organization_id, id):
            if extra.id != row.id:
                db.delete(extra)
    db.flush()
    db.refresh(row)
    return row


@router.get("/customers/{id}/notes", response_model=list[CustomerNoteRead], tags=["CRM - Customers"])
def list_notes(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, id, ctx.organization_id)
    return list_where(db, CustomerNote, ctx.organization_id, customer_id=id)


@router.post("/customers/{id}/notes", response_model=CustomerNoteRead, status_code=201, tags=["CRM - Customers"])
def add_note(id: uuid.UUID, body: CustomerNoteCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    get_scoped(db, Customer, id, ctx.organization_id)
    data = body.model_dump(exclude_unset=True)
    data.update(organization_id=ctx.organization_id, customer_id=id, created_by=ctx.user.id)
    return create_model(db, CustomerNote, data, ctx, "customer_notes")


@router.get("/customers/{id}/tags", response_model=list[TagRead], tags=["CRM - Customers"])
def customer_tags(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, id, ctx.organization_id)
    tag_ids = [row.tag_id for row in db.scalars(select(CustomerTag).where(CustomerTag.organization_id == ctx.organization_id, CustomerTag.customer_id == id)).all()]
    if not tag_ids:
        return []
    return db.scalars(select(Tag).where(Tag.id.in_(tag_ids))).all()


@router.put("/customers/{id}/tags", tags=["CRM - Customers"])
def assign_tags(id: uuid.UUID, body: IdList, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    get_scoped(db, Customer, id, ctx.organization_id)
    db.execute(delete(CustomerTag).where(CustomerTag.organization_id == ctx.organization_id, CustomerTag.customer_id == id))
    for tag_id in body.ids:
        db.add(CustomerTag(organization_id=ctx.organization_id, customer_id=id, tag_id=tag_id))
    db.flush()
    return {"customer_id": id, "tag_ids": body.ids}


@router.get("/customers/{id}/transactions", tags=["CRM - Customers"])
def customer_transactions(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    get_scoped(db, Customer, id, ctx.organization_id)
    invoices = db.scalars(select(SalesInvoice).where(SalesInvoice.organization_id == ctx.organization_id, SalesInvoice.customer_id == id)).all()
    payments = db.scalars(select(Payment).where(Payment.organization_id == ctx.organization_id, Payment.customer_id == id)).all()
    return {"invoices": invoices, "payments": payments, "allocations": db.scalars(select(InvoicePayment).where(InvoicePayment.organization_id == ctx.organization_id)).all()}


def _ensure_member(db: Session, ctx: Context, user_id: uuid.UUID | None) -> None:
    if user_id is None:
        return
    member = db.scalar(
        select(OrganizationMember.id).where(
            OrganizationMember.organization_id == ctx.organization_id,
            OrganizationMember.user_id == user_id,
            OrganizationMember.member_status.in_(("active", "invited")),
        )
    )
    if member is None:
        raise HTTPException(status_code=422, detail="Assigned user is not a member of this organization")


def _place_new_leads(db: Session, ctx: Context) -> None:
    missing = db.scalars(
        select(Lead).where(Lead.organization_id == ctx.organization_id, Lead.status_id.is_(None))
    ).all()
    for lead in missing:
        set_status(db, lead, ctx=ctx, module_key="crm", entity_key="lead", status_key="new")


@router.get("/assignees", tags=["CRM - Leads"])
def assignees(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    rows = db.execute(
        select(User.id, User.full_name, User.email)
        .join(OrganizationMember, OrganizationMember.user_id == User.id)
        .where(
            OrganizationMember.organization_id == ctx.organization_id,
            OrganizationMember.member_status.in_(("active", "invited")),
            User.is_active.is_(True),
        )
        .order_by(User.full_name)
    ).all()
    return [{"id": row.id, "full_name": row.full_name, "email": row.email} for row in rows]


@router.get("/leads", response_model=Page[LeadRead], tags=["CRM - Leads"])
def list_leads(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    q: str | None = None,
    db: Session = Depends(get_db),
    ctx: Context = Depends(require_org),
):
    _place_new_leads(db, ctx)
    return paginate(
        db,
        Lead,
        ctx.organization_id,
        page=page,
        page_size=page_size,
        q=q,
        search_fields=("lead_code", "contact_name", "company_name", "email"),
    )


@router.post("/leads", response_model=LeadRead, status_code=201, tags=["CRM - Leads"])
def create_lead(body: LeadCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    data = body.model_dump(exclude_unset=True)
    data["organization_id"] = ctx.organization_id
    _ensure_member(db, ctx, data.get("assigned_to"))
    status_id = data.pop("status_id", None)
    lead = create_model(db, Lead, data, ctx, "leads")
    if status_id:
        status = db.get(StatusDefinition, status_id)
        if status is None or status.organization_id != ctx.organization_id:
            raise HTTPException(status_code=422, detail="Unknown lead stage")
        lead.status_id = status.id
        db.flush()
        db.refresh(lead)
        return lead
    return set_status(db, lead, ctx=ctx, module_key="crm", entity_key="lead", status_key="new")


def _lock_lead(db: Session, ctx: Context, lead_id: uuid.UUID) -> Lead:
    lead = db.scalar(select(Lead).where(Lead.id == lead_id, Lead.organization_id == ctx.organization_id).with_for_update())
    if lead is None:
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead


@router.patch("/leads/{id}/status", response_model=LeadRead, tags=["CRM - Leads"])
def lead_status(id: uuid.UUID, body: StatusChange, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    lead = _lock_lead(db, ctx, id)
    if body.status == "converted":
        if lead.converted_customer_id is None:
            convert_lead(db, ctx, lead)
        return lead
    if lead.converted_customer_id is not None:
        raise HTTPException(status_code=409, detail="A converted lead cannot move to another stage")
    status = get_status(db, ctx.organization_id, "crm", "lead", body.status)
    if lead.status_id != status.id:
        set_status(db, lead, ctx=ctx, module_key="crm", entity_key="lead", status_key=body.status)
        db.add(Activity(
            organization_id=ctx.organization_id,
            activity_type="note",
            subject=f"Lead moved to {status.label}",
            lead_id=lead.id,
            created_by=ctx.user.id,
        ))
    return lead


@router.patch("/leads/{id}/assign", response_model=LeadRead, tags=["CRM - Leads"])
def assign_lead(id: uuid.UUID, body: AssignRequest, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    _ensure_member(db, ctx, body.user_id)
    lead = get_scoped(db, Lead, id, ctx.organization_id)
    lead.assigned_to = body.user_id
    db.flush()
    db.refresh(lead)
    return lead


@router.delete("/leads/{id}", status_code=204, tags=["CRM - Leads"])
def delete_lead(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    lead = get_scoped(db, Lead, id, ctx.organization_id)
    if list_where(db, Opportunity, ctx.organization_id, lead_id=lead.id):
        raise HTTPException(status_code=409, detail="This lead is linked to an opportunity. Delete that deal before deleting the lead.")
    delete_model(db, lead, ctx)
    return None


@router.delete("/lead-stages/{id}", status_code=204, tags=["CRM - Leads"])
def delete_lead_stage(id: uuid.UUID, move_to: uuid.UUID | None = None, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "workflows.manage")
    stage = get_scoped(db, StatusDefinition, id, ctx.organization_id)
    group = get_scoped(db, StatusGroup, stage.status_group_id, ctx.organization_id)
    if group.module_key != "crm" or group.entity_key != "lead":
        raise HTTPException(status_code=422, detail="Only a lead stage can be deleted from the board")
    others = [row for row in list_where(db, StatusDefinition, ctx.organization_id, status_group_id=group.id) if row.id != stage.id and row.is_active]
    if not others:
        raise HTTPException(status_code=409, detail="Keep at least one lead stage")
    target = next((row for row in others if row.id == move_to), None)
    if move_to is not None and target is None:
        raise HTTPException(status_code=422, detail="Choose another lead stage for the leads in this column")
    if target is None:
        target = next((row for row in others if row.is_initial), None) or min(others, key=lambda row: row.sort_order)
    for lead in list_where(db, Lead, ctx.organization_id, status_id=stage.id):
        lead.status_id = target.id
    for row in db.scalars(select(StatusHistory).where(StatusHistory.organization_id == ctx.organization_id, StatusHistory.from_status_id == stage.id)).all():
        row.from_status_id = None
    for row in db.scalars(select(StatusHistory).where(StatusHistory.organization_id == ctx.organization_id, StatusHistory.to_status_id == stage.id)).all():
        row.to_status_id = target.id
    for step in list_where(db, WorkflowStep, ctx.organization_id, status_id=stage.id):
        db.delete(step)
    if stage.is_initial:
        stage.is_initial = False
        db.flush()
        if not any(row.is_initial for row in others):
            target.is_initial = True
    db.delete(stage)
    db.flush()
    return None


@router.post("/leads/{id}/convert", tags=["CRM - Leads"])
def convert(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    lead = _lock_lead(db, ctx, id)
    if lead.converted_customer_id is not None:
        return CustomerRead.model_validate(get_scoped(db, Customer, lead.converted_customer_id, ctx.organization_id))
    customer = convert_lead(db, ctx, lead)
    return CustomerRead.model_validate(customer)


@router.post("/opportunities", response_model=OpportunityRead, status_code=201, tags=["CRM - Opportunities & Activities"])
def create_opportunity(body: OpportunityCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    data = body.model_dump(exclude_unset=True)
    customer_id = data.get("customer_id")
    lead_id = data.get("lead_id")
    if customer_id is None and lead_id is None:
        raise HTTPException(status_code=422, detail="Choose a lead or a customer for this opportunity")
    if customer_id is not None:
        get_scoped(db, Customer, customer_id, ctx.organization_id)
    if lead_id is not None:
        get_scoped(db, Lead, lead_id, ctx.organization_id)
    _ensure_member(db, ctx, data.get("owner_user_id"))
    data["organization_id"] = ctx.organization_id
    stage_id = data.pop("stage_id", None)
    if "expected_value" not in data:
        data["expected_value"] = 0
    opportunity = create_model(db, Opportunity, data, ctx, "opportunities")
    if stage_id:
        status = db.get(StatusDefinition, stage_id)
        if status is None or status.organization_id != ctx.organization_id:
            raise HTTPException(status_code=422, detail="Unknown opportunity stage")
        opportunity.stage_id = status.id
    else:
        opportunity.stage_id = get_status(db, ctx.organization_id, "crm", "opportunity", "prospecting").id
    db.flush()
    db.refresh(opportunity)
    return opportunity


@router.patch("/opportunities/{id}/stage", response_model=OpportunityRead, tags=["CRM - Opportunities & Activities"])
def change_stage(id: uuid.UUID, body: StatusChange, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    return set_status(db, get_scoped(db, Opportunity, id, ctx.organization_id), ctx=ctx, module_key="crm", entity_key="opportunity", status_key=body.status)


@router.patch("/activities/{id}/complete", response_model=ActivityRead, tags=["CRM - Opportunities & Activities"])
def complete_activity(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, P)
    row = get_scoped(db, Activity, id, ctx.organization_id)
    row.completed_at = datetime.now(timezone.utc)
    db.flush()
    db.refresh(row)
    return row
