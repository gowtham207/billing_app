from logging.config import fileConfig
from pathlib import Path
import sys

from alembic import context
from alembic.util import CommandError
from sqlalchemy import create_engine, pool

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from app.core.config import settings  # noqa: E402
from app.models.base import Base  # noqa: E402

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def include_schema(name: str | None, type_: str, _parent_names: dict) -> bool:
    return type_ != "schema" or name == "app"


def run_migrations_offline() -> None:
    context.configure(dialect_name="postgresql", literal_binds=True, dialect_opts={"paramstyle": "named"})
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    migration_url = settings.migration_url
    if not migration_url:
        raise CommandError(
            "Set MIGRATION_DATABASE_URL to a PostgreSQL migration administrator URL, "
            "or configure POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_HOST, POSTGRES_PORT, and POSTGRES_DB in backend/.env."
        )
    engine = create_engine(migration_url, poolclass=pool.NullPool)
    with engine.begin() as connection:
        # Serialize upgrades before reading the current Alembic revision.
        connection.exec_driver_sql("SELECT pg_advisory_xact_lock(hashtext('billing_app.alembic'))")
        schema, version_exists, can_create = connection.exec_driver_sql(
            "SELECT current_schema(), to_regclass('alembic_version') IS NOT NULL, "
            "has_schema_privilege(current_schema(), 'CREATE')"
        ).one()
        if not version_exists and not can_create:
            raise CommandError(
                f"The migration role cannot create alembic_version in schema {schema or '(no writable schema)'}. "
                "Set MIGRATION_DATABASE_URL to the PostgreSQL migration administrator for this database."
            )
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_schemas=True,
            include_name=include_schema,
        )
        context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
