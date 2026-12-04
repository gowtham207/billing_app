import json
import secrets
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import Context, get_db, require_org, require_write
from app.core.security import hash_password
from app.models import MemberBranch, MemberRole, OrganizationMember, Permission, Role, RolePermission, User
from app.schemas.generated import OrganizationMemberRead, OrganizationMemberUpdate, PermissionRead, RoleCreate, RoleRead, RoleUpdate
from app.schemas.requests import IdList, InviteMember
from app.services.auth_service import find_user
from app.services.common import apply_update, create_model, delete_model, get_scoped, paginate

def _settings_feature(db: Session = Depends(get_db), ctx: Context = Depends(require_org)) -> None:
    from app.core.deps import _feature_enabled

    if ctx.organization_id and not _feature_enabled(db, ctx.organization_id, "settings"):
        raise HTTPException(status_code=403, detail="This feature is turned off for the organization")


router = APIRouter(prefix="/access", tags=["Access Control"], dependencies=[Depends(_settings_feature)])


def _role_grants(db: Session, ctx: Context, role_ids) -> None:
    grants = db.scalars(
        select(Permission.permission_key)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .where(RolePermission.organization_id == ctx.organization_id, RolePermission.role_id.in_(role_ids))
        .distinct()
    )
    for grant in grants:
        require_write(ctx, grant)


def _protect_owner_membership(db: Session, ctx: Context, member_id: uuid.UUID) -> None:
    owner = db.scalar(
        select(MemberRole.role_id)
        .join(Role, (Role.id == MemberRole.role_id) & (Role.organization_id == MemberRole.organization_id))
        .where(MemberRole.organization_id == ctx.organization_id, MemberRole.member_id == member_id, Role.role_key == "owner")
    )
    if owner is not None:
        raise HTTPException(status_code=422, detail="The owner membership cannot be disabled or removed")


class MemberStatusBody(BaseModel):
    member_status: str | None = None
    status: str | None = None


@router.get("/members")
def list_members(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    rows = db.execute(
        text(
            """
            SELECT m.id, m.user_id, u.full_name, u.email, m.member_status, m.joined_at,
                   COALESCE(
                     json_agg(json_build_object('id', r.id, 'name', r.name, 'role_key', r.role_key))
                     FILTER (WHERE r.id IS NOT NULL),
                     '[]'
                   ) AS roles
            FROM app.organization_members m
            JOIN app.users u ON u.id = m.user_id
            LEFT JOIN app.member_roles mr
              ON mr.organization_id = m.organization_id AND mr.member_id = m.id
            LEFT JOIN app.roles r
              ON r.organization_id = mr.organization_id AND r.id = mr.role_id
            WHERE m.organization_id = :organization_id AND m.member_status <> 'removed'
            GROUP BY m.id, m.user_id, u.full_name, u.email, m.member_status, m.joined_at
            ORDER BY u.full_name
            """
        ),
        {"organization_id": ctx.organization_id},
    ).mappings().all()
    items = []
    for row in rows:
        roles = row["roles"]
        if isinstance(roles, str):
            roles = json.loads(roles)
        items.append({
            "id": row["id"],
            "user_id": row["user_id"],
            "full_name": row["full_name"],
            "email": row["email"],
            "member_status": row["member_status"],
            "joined_at": row["joined_at"],
            "roles": roles or [],
        })
    return {"items": items, "total": len(items), "page": 1, "page_size": max(len(items), 1)}


@router.post("/members/invite", status_code=201)
def invite_member(body: InviteMember, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    user = find_user(db, str(body.email))
    temporary_password = None
    if user is None:
        temporary_password = secrets.token_urlsafe(9)
        user = User(email=str(body.email), full_name=body.full_name or str(body.email), password_hash=hash_password(temporary_password))
        db.add(user)
        db.flush()
    existing = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == ctx.organization_id,
            OrganizationMember.user_id == user.id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="User is already a member")
    member = create_model(
        db,
        OrganizationMember,
        {"organization_id": ctx.organization_id, "user_id": user.id, "member_status": "active", "joined_at": datetime.now(timezone.utc)},
        ctx,
        "organization_members",
    )
    if body.role_id is not None:
        role = get_scoped(db, Role, body.role_id, ctx.organization_id)
        if role.role_key == "owner":
            raise HTTPException(status_code=422, detail="The owner role stays with the organization owner")
        _role_grants(db, ctx, [role.id])
        db.add(MemberRole(organization_id=ctx.organization_id, member_id=member.id, role_id=role.id, assigned_by=ctx.user.id))
        db.flush()
    payload = {"member": OrganizationMemberRead.model_validate(member)}
    if temporary_password and settings.expose_dev_tokens:
        payload["temporary_password"] = temporary_password
    return payload


@router.get("/members/{id}", response_model=OrganizationMemberRead)
def get_member(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    return get_scoped(db, OrganizationMember, id, ctx.organization_id)


@router.put("/members/{id}", response_model=OrganizationMemberRead)
def update_member(id: uuid.UUID, body: OrganizationMemberUpdate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    member = get_scoped(db, OrganizationMember, id, ctx.organization_id)
    data = body.model_dump(exclude_unset=True)
    if "user_id" in data and data.pop("user_id") != member.user_id:
        raise HTTPException(status_code=422, detail="The member's user cannot be changed")
    if "member_status" in data and data["member_status"] != "active":
        _protect_owner_membership(db, ctx, id)
    return apply_update(db, member, data, ctx)


@router.patch("/members/{id}/status", response_model=OrganizationMemberRead)
def member_status(id: uuid.UUID, body: MemberStatusBody, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    member = get_scoped(db, OrganizationMember, id, ctx.organization_id)
    status = body.member_status or body.status
    if status not in {"invited", "active", "disabled", "removed"}:
        raise HTTPException(status_code=422, detail="Unknown member status")
    if status != "active":
        _protect_owner_membership(db, ctx, id)
    member.member_status = status
    if status == "active" and member.joined_at is None:
        from datetime import datetime, timezone

        member.joined_at = datetime.now(timezone.utc)
    db.flush()
    db.refresh(member)
    return member


@router.delete("/members/{id}", status_code=204)
def remove_member(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    member = get_scoped(db, OrganizationMember, id, ctx.organization_id)
    _protect_owner_membership(db, ctx, id)
    member.member_status = "removed"
    db.flush()
    return Response(status_code=204)


@router.get("/roles")
def list_roles(page: int = 1, page_size: int = 50, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    return paginate(db, Role, ctx.organization_id, page=page, page_size=page_size, search_fields=("name", "role_key"))


@router.post("/roles", response_model=RoleRead, status_code=201)
def create_role(body: RoleCreate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    data = body.model_dump(exclude_unset=True)
    if body.role_key.strip().lower() == "owner":
        raise HTTPException(status_code=422, detail="The owner role is reserved")
    data["is_system"] = False
    data["organization_id"] = ctx.organization_id
    return create_model(db, Role, data, ctx, "roles")


@router.put("/roles/{id}", response_model=RoleRead)
def update_role(id: uuid.UUID, body: RoleUpdate, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    role = get_scoped(db, Role, id, ctx.organization_id)
    data = body.model_dump(exclude_unset=True)
    if role.role_key == "owner" or (body.role_key or "").strip().lower() == "owner" or "is_system" in data:
        raise HTTPException(status_code=422, detail="The owner role and system role flags are reserved")
    return apply_update(db, role, data, ctx)


@router.delete("/roles/{id}", status_code=204)
def delete_role(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    role = get_scoped(db, Role, id, ctx.organization_id)
    if role.is_system or role.role_key == "owner":
        raise HTTPException(status_code=409, detail="This role cannot be deleted")
    delete_model(db, role, ctx)
    return Response(status_code=204)


@router.get("/permissions", response_model=list[PermissionRead])
def list_permissions(db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    return db.scalars(select(Permission).order_by(Permission.permission_key)).all()


def _replace(db: Session, model, ctx: Context, filters: dict, rows: list[dict]):
    stmt = db.query(model)
    for key, value in filters.items():
        stmt = stmt.filter(getattr(model, key) == value)
    stmt.delete()
    for row in rows:
        db.add(model(**row))
    db.flush()


@router.get("/roles/{id}/permissions")
def role_permissions(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    get_scoped(db, Role, id, ctx.organization_id)
    ids = db.scalars(
        select(RolePermission.permission_id).where(RolePermission.organization_id == ctx.organization_id, RolePermission.role_id == id)
    ).all()
    return {"role_id": id, "permission_ids": ids}


@router.put("/roles/{id}/permissions")
def assign_permissions(id: uuid.UUID, body: IdList, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    role = get_scoped(db, Role, id, ctx.organization_id, lock=True)
    if role.role_key == "owner":
        raise HTTPException(status_code=422, detail="The owner role already has all permissions")
    ids = list(dict.fromkeys(body.ids))
    permissions = db.scalars(select(Permission).where(Permission.id.in_(ids))).all()
    if len(permissions) != len(ids):
        raise HTTPException(status_code=404, detail="Permission not found")
    _role_grants(db, ctx, [id])
    for permission in permissions:
        require_write(ctx, permission.permission_key)
    _replace(
        db,
        RolePermission,
        ctx,
        {"organization_id": ctx.organization_id, "role_id": id},
        [{"organization_id": ctx.organization_id, "role_id": id, "permission_id": permission_id} for permission_id in ids],
    )
    return {"role_id": id, "permission_ids": ids}


@router.put("/members/{id}/roles")
def assign_roles(id: uuid.UUID, body: IdList, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    get_scoped(db, OrganizationMember, id, ctx.organization_id, lock=True)
    ids = list(dict.fromkeys(body.ids))
    roles = db.scalars(select(Role.id).where(Role.organization_id == ctx.organization_id, Role.id.in_(ids))).all()
    if len(roles) != len(ids):
        raise HTTPException(status_code=404, detail="Role not found in this organization")
    current = set(db.scalars(select(MemberRole.role_id).where(
        MemberRole.organization_id == ctx.organization_id, MemberRole.member_id == id,
    )))
    _role_grants(db, ctx, current.symmetric_difference(ids))
    owner = db.scalar(select(Role).where(Role.organization_id == ctx.organization_id, Role.role_key == "owner"))
    if owner is not None:
        holds_owner = db.scalar(
            select(MemberRole).where(
                MemberRole.organization_id == ctx.organization_id,
                MemberRole.member_id == id,
                MemberRole.role_id == owner.id,
            )
        )
        if holds_owner is not None and owner.id not in body.ids:
            raise HTTPException(status_code=422, detail="The owner role cannot be removed")
        if owner.id in body.ids and holds_owner is None:
            raise HTTPException(status_code=422, detail="The owner role stays with the organization owner")
    _replace(
        db,
        MemberRole,
        ctx,
        {"organization_id": ctx.organization_id, "member_id": id},
        [{"organization_id": ctx.organization_id, "member_id": id, "role_id": role_id, "assigned_by": ctx.user.id} for role_id in ids],
    )
    return {"member_id": id, "role_ids": ids}


@router.get("/members/{id}/permissions")
def member_permissions(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    get_scoped(db, OrganizationMember, id, ctx.organization_id)
    rows = db.execute(
        __import__("sqlalchemy").text(
            """
            SELECT DISTINCT p.permission_key
            FROM app.member_roles mr
            JOIN app.role_permissions rp
              ON rp.organization_id = mr.organization_id AND rp.role_id = mr.role_id
            JOIN app.permissions p ON p.id = rp.permission_id
            WHERE mr.organization_id = :organization_id AND mr.member_id = :member_id
            ORDER BY p.permission_key
            """
        ),
        {"organization_id": ctx.organization_id, "member_id": id},
    ).all()
    return [row.permission_key for row in rows]


@router.get("/members/{id}/branches")
def member_branches(id: uuid.UUID, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    get_scoped(db, OrganizationMember, id, ctx.organization_id)
    return db.scalars(select(MemberBranch).where(MemberBranch.organization_id == ctx.organization_id, MemberBranch.member_id == id)).all()


@router.put("/members/{id}/branches")
def assign_branches(id: uuid.UUID, body: IdList, db: Session = Depends(get_db), ctx: Context = Depends(require_org)):
    require_write(ctx, "access.manage")
    get_scoped(db, OrganizationMember, id, ctx.organization_id)
    _replace(
        db,
        MemberBranch,
        ctx,
        {"organization_id": ctx.organization_id, "member_id": id},
        [{"organization_id": ctx.organization_id, "member_id": id, "branch_id": branch_id} for branch_id in body.ids],
    )
    return {"member_id": id, "branch_ids": body.ids}
