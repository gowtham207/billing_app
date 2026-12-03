"""Create a platform admin account using the backend DATABASE_URL."""

import argparse
import sys
from getpass import getpass
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.api.v1.admin import AdminAccountCreate  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models.extras import AdminUser  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True, help="Administrator's full name")
    args = parser.parse_args()

    password = getpass("Password: ")
    if password != getpass("Confirm password: "):
        print("Passwords do not match.", file=sys.stderr)
        return 1

    try:
        account = AdminAccountCreate(email=args.email.strip(), full_name=args.name.strip(), password=password)
    except ValidationError as error:
        for issue in error.errors(include_input=False):
            print(f"{issue['loc'][0]}: {issue['msg']}", file=sys.stderr)
        return 1

    try:
        with SessionLocal.begin() as session:
            session.add(
                AdminUser(
                    email=str(account.email),
                    full_name=account.full_name,
                    password_hash=hash_password(account.password),
                )
            )
    except IntegrityError as error:
        if getattr(error.orig, "sqlstate", None) == "23505":
            print("An admin account with this email already exists.", file=sys.stderr)
            return 1
        print("The database rejected the admin account.", file=sys.stderr)
        return 1
    except SQLAlchemyError as error:
        if getattr(getattr(error, "orig", None), "sqlstate", None) == "42P01":
            print("The admin table is missing. Run the backend Alembic migrations first.", file=sys.stderr)
            return 1
        print("Could not write the admin account. Check DATABASE_URL and its database permissions.", file=sys.stderr)
        return 1

    print(f"Created platform admin {account.email}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
