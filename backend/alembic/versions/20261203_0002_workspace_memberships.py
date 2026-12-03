"""Resolve workspace memberships with forced tenant row-level security."""

from alembic import op

revision = "0002_workspace_memberships"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        """
        CREATE OR REPLACE FUNCTION app.organizations_for_user(p_user_id uuid)
        RETURNS TABLE (organization_id uuid, member_id uuid, member_status varchar(20))
        LANGUAGE plpgsql
        VOLATILE
        SECURITY DEFINER
        SET search_path = pg_catalog
        AS $$
        DECLARE
            tenant_id uuid;
            previous_tenant text := current_setting('app.current_organization_id', true);
        BEGIN
            FOR tenant_id IN SELECT o.id FROM app.organizations o LOOP
                PERFORM set_config('app.current_organization_id', tenant_id::text, true);
                RETURN QUERY
                    SELECT m.organization_id, m.id, m.member_status
                    FROM app.organization_members m
                    WHERE m.organization_id = tenant_id
                      AND m.user_id = p_user_id
                      AND m.member_status IN ('invited', 'active', 'disabled');
            END LOOP;
            PERFORM set_config('app.current_organization_id', coalesce(previous_tenant, ''), true);
        END;
        $$;
        """
    )


def downgrade() -> None:
    op.execute(
        """
        CREATE OR REPLACE FUNCTION app.organizations_for_user(p_user_id uuid)
        RETURNS TABLE (organization_id uuid, member_id uuid, member_status varchar(20))
        LANGUAGE sql
        STABLE
        SECURITY DEFINER
        SET search_path = app, public
        AS $$
            SELECT m.organization_id, m.id, m.member_status
            FROM app.organization_members m
            WHERE m.user_id = p_user_id
              AND m.member_status IN ('invited', 'active', 'disabled');
        $$;
        """
    )
