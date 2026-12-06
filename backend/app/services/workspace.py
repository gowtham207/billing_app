"""Organization appearance and the features an admin can turn on or off."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import BillingSettings, Module, Organization, OrganizationModuleOverride, OrganizationSubscription, PlanModule
from app.models.extras import OrganizationPreference

_COLOR = re.compile(r"^#[0-9A-Fa-f]{6}$")


def features(db: Session, organization_id: uuid.UUID) -> list[dict]:
    modules = list(db.scalars(select(Module).where(Module.is_active.is_(True)).order_by(Module.name)))
    if not modules:
        return [
            {"key": key, "name": name, "enabled": True}
            for key, name in (
                ("crm", "CRM"),
                ("inventory", "Inventory"),
                ("billing", "Billing"),
                ("purchasing", "Purchasing"),
                ("expenses", "Expenses"),
                ("analytics", "Reports"),
                ("settings", "Settings"),
            )
        ]
    subscription = db.scalar(
        select(OrganizationSubscription)
        .where(
            OrganizationSubscription.organization_id == organization_id,
            OrganizationSubscription.subscription_status.in_(("trialing", "active")),
        )
        .order_by(OrganizationSubscription.starts_at.desc())
    )
    if subscription is None:
        enabled = {module.id for module in modules}
    else:
        included = set(db.scalars(select(PlanModule.module_id).where(PlanModule.plan_id == subscription.plan_id)))
        enabled = {module.id for module in modules if module.id in included}
    # Quick billing is enabled only through an explicit organization override.
    enabled.difference_update(module.id for module in modules if module.module_key == "quick_billing")
    now = datetime.now(timezone.utc)
    overrides = db.scalars(
        select(OrganizationModuleOverride).where(OrganizationModuleOverride.organization_id == organization_id)
    )
    for override in overrides:
        expires = override.expires_at
        if expires is not None and expires <= now:
            continue
        if override.is_enabled:
            enabled.add(override.module_id)
        else:
            enabled.discard(override.module_id)
    return [
        {"key": module.module_key, "name": module.name, "enabled": module.id in enabled}
        for module in modules
    ]


def set_feature(db: Session, organization_id: uuid.UUID, module_key: str, enabled: bool) -> None:
    module = db.scalar(select(Module).where(Module.module_key == module_key))
    if module is None:
        raise HTTPException(status_code=404, detail="Unknown feature")
    row = db.get(OrganizationModuleOverride, (organization_id, module.id))
    if row is None:
        db.add(
            OrganizationModuleOverride(
                organization_id=organization_id,
                module_id=module.id,
                is_enabled=enabled,
                reason="Changed from the admin panel",
            )
        )
    else:
        row.is_enabled = enabled
        if module_key == "quick_billing":
            row.expires_at = None
    db.flush()


def appearance(db: Session, organization_id: uuid.UUID) -> dict:
    row = db.get(OrganizationPreference, organization_id)
    if row is None:
        return {"theme": "light", "brand_color": "#2563EB"}
    return {"theme": row.theme, "brand_color": row.brand_color}


def save_appearance(db: Session, organization_id: uuid.UUID, theme: str | None, brand_color: str | None) -> dict:
    if theme is not None and theme not in {"light", "dark"}:
        raise HTTPException(status_code=422, detail="Theme must be light or dark")
    if brand_color is not None and not _COLOR.match(brand_color):
        raise HTTPException(status_code=422, detail="Brand color must be a hex color like #2563EB")
    row = db.get(OrganizationPreference, organization_id)
    if row is None:
        row = OrganizationPreference(organization_id=organization_id)
        db.add(row)
    if theme is not None:
        row.theme = theme
    if brand_color is not None:
        row.brand_color = brand_color.upper()
    db.flush()
    return {"theme": row.theme, "brand_color": row.brand_color}


def billing_defaults(db: Session, organization: Organization) -> dict:
    settings = db.get(BillingSettings, organization.id)
    return {
        "website": organization.website,
        "tax_registration_no": organization.tax_registration_no,
        "default_currency": organization.default_currency,
        "timezone": organization.timezone,
        "tax_inclusive_pricing": bool(settings.tax_inclusive_pricing) if settings else False,
        "allow_partial_payment": bool(settings.allow_partial_payment) if settings else True,
        "default_payment_terms_days": settings.default_payment_terms_days if settings else 0,
        "default_due_days": settings.default_due_days if settings else 0,
    }


def save_billing_defaults(db: Session, organization: Organization, data: dict) -> None:
    for key in ("website", "tax_registration_no"):
        if key in data:
            setattr(organization, key, data[key] or None)
    if data.get("default_currency"):
        currency = str(data["default_currency"]).strip().upper()
        if len(currency) != 3:
            raise HTTPException(status_code=422, detail="Currency must be a 3-letter code")
        organization.default_currency = currency
        data["default_currency"] = currency
    if data.get("timezone"):
        organization.timezone = str(data["timezone"]).strip()
    billing_keys = ("tax_inclusive_pricing", "allow_partial_payment", "default_payment_terms_days", "default_due_days")
    if any(key in data for key in billing_keys):
        settings = db.get(BillingSettings, organization.id)
        if settings is None:
            settings = BillingSettings(organization_id=organization.id, default_currency=organization.default_currency)
            db.add(settings)
        for key in billing_keys:
            if key in data and data[key] is not None:
                setattr(settings, key, data[key])
        if "default_currency" in data and data["default_currency"]:
            settings.default_currency = data["default_currency"]
    db.flush()
