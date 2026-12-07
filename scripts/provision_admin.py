"""Create the first administrator from environment-provided credentials."""
import os
import sys

from sqlalchemy.orm import Session

from backend.app.core.database import SessionLocal
from backend.app.core.security import hash_password, password_meets_minimum
from backend.app.models import Role, User


def main() -> int:
    email = os.environ.get("BOOTSTRAP_ADMIN_EMAIL", "").strip().casefold()
    password = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD", "")
    name = os.environ.get("BOOTSTRAP_ADMIN_NAME", "SoilSense Administrator").strip()
    if not email or not password_meets_minimum(password):
        print("Set BOOTSTRAP_ADMIN_EMAIL and a BOOTSTRAP_ADMIN_PASSWORD of at least 5 characters.", file=sys.stderr)
        return 2
    db: Session = SessionLocal()
    try:
        if db.query(User).filter(User.roles.any(Role.name == "ADMIN")).count():
            print("An administrator already exists; refusing to create another bootstrap admin.", file=sys.stderr)
            return 3
        if db.query(User).filter(User.normalized_email == email).first():
            print("That email already belongs to an account.", file=sys.stderr)
            return 4
        role = db.query(Role).filter(Role.name == "ADMIN").one()
        user = User(full_name=name, email=email, normalized_email=email, password_hash=hash_password(password),
                    is_email_verified=True, is_active=True, roles=[role])
        db.add(user)
        db.commit()
        print("Initial administrator created. Sign in with email and complete the configured OTP step.")
        return 0
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
