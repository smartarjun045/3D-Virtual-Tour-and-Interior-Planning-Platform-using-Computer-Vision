"""Account-bound property access. Only reviewed snapshots enter the shared catalogue."""

from contextlib import contextmanager
import hashlib
import json
import os
import secrets
import time
from datetime import date
from functools import lru_cache
from pathlib import Path
from typing import Literal

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import (
    delete,
    JSON,
    Column,
    ForeignKey,
    Integer,
    String,
    create_engine,
    func,
    or_,
    select,
    update,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, declarative_base

router = APIRouter(prefix="/api/workspace")
Base = declarative_base()
passwords = PasswordHasher()
PASSWORD_MIN = 8
Role = Literal["buyer", "builder", "owner"]


def uid():
    return secrets.token_hex(16)


class Account(Base):
    __tablename__ = "planner_accounts"
    id = Column(String, primary_key=True, default=uid)
    identity = Column(String, nullable=False, unique=True)
    email = Column(String, nullable=False)
    name = Column(String, nullable=False)
    role = Column(String, nullable=False)
    password = Column(String)

    @property
    def admin(self):
        # Never match a client-supplied email address or a display name.
        if self.identity.startswith("google:"):
            emails = {
                e.strip().casefold()
                for e in os.getenv("ADMIN_GOOGLE_EMAILS", "").split(",")
                if e.strip()
            }
            return self.email.casefold() in emails
        allowed = os.getenv("ADMIN_GITHUB_ID", "").strip()
        return allowed.isdecimal() and self.identity == "github:" + allowed

    def profile(self):
        return dict(
            id=self.id,
            name=self.name,
            email=self.email,
            initials="".join(w[0].upper() for w in self.name.split()[:2]),
            provider=getattr(self, "sign_in_provider", self.identity.split(":")[0]),
            linkedAdmin=bool(getattr(self, "linked_id", None)),
            role="admin" if self.admin else self.role,
        )


class AdminLink(Base):
    """Explicitly provisioned, one-to-one links between verified identities."""
    __tablename__ = "planner_admin_links"
    google_id = Column(ForeignKey(Account.id), primary_key=True)
    github_id = Column(ForeignKey(Account.id), nullable=False, unique=True)


def workspace_owner(db, identity):
    # Link by pinned internal IDs only. Email equality cannot establish a link.
    if not identity.admin:
        return identity
    link = db.scalar(select(AdminLink).where(or_(
        AdminLink.google_id == identity.id, AdminLink.github_id == identity.id
    )))
    if not link:
        return identity
    google = db.get(Account, link.google_id)
    github = db.get(Account, link.github_id)
    if not (google.identity.startswith("google:") and google.admin
            and github.identity.startswith("github:") and github.admin
            and google.email.casefold() == github.email.casefold()):
        return identity
    github.linked_id = google.id
    github.sign_in_provider = identity.identity.split(":")[0]
    return github


class Login(Base):
    __tablename__ = "planner_sessions"
    digest = Column(String, primary_key=True)
    user_id = Column(ForeignKey(Account.id), nullable=False)
    expires = Column(Integer, nullable=False)


class AdminPassword(Base):
    __tablename__ = "planner_admin_passwords"
    account = Column(ForeignKey(Account.id), primary_key=True)
    username = Column(String, nullable=False, unique=True)
    email = Column(String, nullable=False, unique=True)
    encoded = Column(String, nullable=False)
    failures = Column(Integer, nullable=False, default=0)
    retry_at = Column(Integer, nullable=False, default=0)


class SetupGrant(Base):
    __tablename__ = "planner_password_grants"
    account = Column(ForeignKey(Account.id), primary_key=True)
    session_digest = Column(String, nullable=False)
    expires = Column(Integer, nullable=False)


class Listing(Base):
    __tablename__ = "planner_properties"
    id = Column(String, primary_key=True, default=uid)
    owner = Column(ForeignKey(Account.id), index=True)
    details = Column(JSON, nullable=False)
    live = Column(JSON(none_as_null=True))
    pending = Column(JSON(none_as_null=True))
    review_id = Column(String)
    decision = Column(String)
    reviewed_by = Column(ForeignKey(Account.id))

    def visible_to(self, user):
        own = user.id == self.owner
        status = (
            "published"
            if self.live is not None
            else "review"
            if self.review_id
            else "draft"
        )
        result = dict(
            self.details,
            id=self.id,
            owned=own,
            verified=self.live is not None,
            status=status,
            approvedLayout=self.live,
        )
        if own or user.admin:
            result.update(
                reviewId=self.review_id,
                decision=self.decision,
                pendingLayout=self.pending,
            )
        return result


class ReviewEvent(Base):
    __tablename__ = "planner_review_events"
    id = Column(Integer, primary_key=True)
    listing = Column(ForeignKey(Listing.id), nullable=False)
    review = Column(String, index=True, nullable=False)
    actor = Column(ForeignKey(Account.id), nullable=False)
    action = Column(String, nullable=False)
    at = Column(Integer, default=lambda: int(time.time()), nullable=False)


class Saved(Base):
    __tablename__ = "planner_designs"
    id = Column(String, primary_key=True)
    owner = Column(ForeignKey(Account.id), nullable=False, index=True)
    property_id = Column(String, nullable=False)
    data = Column(JSON, nullable=False)


@lru_cache
def database(url):
    engine = create_engine(url, pool_pre_ping=True)
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        if not db.scalar(select(Listing.id).limit(1)):
            for item in json.loads(
                Path(__file__).with_name("starter_properties.json").read_text()
            ):
                public = item.pop("status") == "published"
                item.pop("verified")
                db.add(
                    Listing(
                        id=item.pop("id"),
                        details=item,
                        live={} if public else None,
                        pending=None if public else {},
                        review_id=None if public else uid(),
                    )
                )
            try:
                db.commit()
            except IntegrityError:
                db.rollback()  # Concurrent first start.
    return engine


def session():
    url = os.getenv("DATABASE_URL", "")
    if url.startswith(("postgres://", "postgresql://")):
        url = "postgresql+psycopg://" + url.split("://", 1)[1]
    if os.getenv("RENDER") and not url.startswith("postgresql+psycopg://"):
        raise HTTPException(503, "A persistent workspace database is required.")
    with Session(database(url or "sqlite:///planner.sqlite3")) as db:
        yield db


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def issue(db, user, *, social=False):
    db.flush()
    # Keep the actual sign-in identity on the session for revocation checks.
    identity_id = user.id
    user = workspace_owner(db, user)
    token = secrets.token_urlsafe(32)
    db.add(
        Login(digest=digest(token), user_id=identity_id, expires=int(time.time()) + 86400)
    )
    target = user if user.admin else None
    if social and user.identity.startswith("google:") and not user.admin and user.email.lower().endswith("@gmail.com"):
        # Google controls Gmail addresses. Never trust a third-party email
        # on a provider profile to recover an unrelated local account.
        target = db.scalar(select(Account).where(Account.identity == "email:" + user.email.lower()))
    if social and target:
        # Only the most recent verified provider session can enrol or rotate.
        grant = db.get(SetupGrant, target.id)
        if grant is None:
            grant = SetupGrant(account=target.id)
            db.add(grant)
        grant.session_digest = digest(token)
        grant.expires = int(time.time()) + 600
    db.commit()
    return {"user": user.profile(), "token": token}


def current_user(authorization: str = Header(""), db: Session = Depends(session)):
    login = (
        db.get(Login, digest(authorization[7:]))
        if authorization.startswith("Bearer ")
        else None
    )
    if not login or login.expires <= time.time():
        raise HTTPException(401, "Sign in to continue.")
    return workspace_owner(db, db.get(Account, login.user_id))


class Strict(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, allow_inf_nan=False
    )


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=PASSWORD_MIN, max_length=256)


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=100, pattern=r"\S")
    role: Role = "buyer"


@router.post("/register")
def register(data: Registration, db: Session = Depends(session)):
    email = data.email.lower()
    user = Account(
        identity="email:" + email,
        email=email,
        name=data.name.strip(),
        role=data.role,
        password=passwords.hash(data.password),
    )
    db.add(user)
    try:
        return issue(db, user)
    except IntegrityError:
        raise HTTPException(409, "This email is already registered. Sign in instead.")


class SignIn(Credentials):
    # Keep the wire key for existing clients. Registration still requires email.
    email: str = Field(min_length=1, max_length=254)


class PasswordSetup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,31}$")
    password: str


def matches(encoded, candidate):
    try:
        return passwords.verify(encoded, candidate)
    except VerifyMismatchError:
        return False


@router.post("/login")
def login(data: SignIn, db: Session = Depends(session)):
    key = data.email.strip().lower()
    now = int(time.time())
    # Serialize attempts for both aliases so switching identifiers cannot
    # bypass the cooldown. A password session never receives a setup grant.
    cred = db.scalar(select(AdminPassword).where(
        or_(AdminPassword.username == key, AdminPassword.email == key)
    ).with_for_update())
    if cred and cred.retry_at <= now:
        owner = db.get(Account, cred.account)
        if owner.admin and owner.email.lower() == cred.email:
            if matches(cred.encoded, data.password):
                cred.failures = cred.retry_at = 0
                return issue(db, owner)
            cred.failures += 1
            if cred.failures >= 5:
                cred.retry_at = now + 300
                cred.failures = 0
            db.commit()
    # A separately registered ordinary account never inherits provider rights.
    user = db.scalar(select(Account).where(Account.identity == "email:" + key))
    if user and matches(user.password, data.password):
        return issue(db, user)
    for social in db.scalars(select(Account).where(
            func.lower(Account.email) == key, Account.password.is_not(None),
            ~Account.identity.startswith("email:"))):
        if not social.admin and matches(social.password, data.password):
            return issue(db, social)
    raise HTTPException(401, "Incorrect username, email or password.")


def consume_grant(db, account, authorization):
    consumed = db.execute(delete(SetupGrant).where(
        SetupGrant.account == account,
        SetupGrant.session_digest == digest(authorization[7:]),
        SetupGrant.expires > int(time.time()),
    ))
    if consumed.rowcount != 1:
        raise HTTPException(403, "Verification expired. Please verify again.")


class NewPassword(BaseModel):
    model_config = ConfigDict(extra="forbid")
    password: str = Field(min_length=PASSWORD_MIN, max_length=256)



class EmailReset(Base):
    __tablename__ = "planner_email_resets"
    mailbox = Column(String, primary_key=True)
    sent = Column(Integer, nullable=False)
    expires = Column(Integer, nullable=False)
    attempts = Column(Integer, nullable=False)
    targets = Column(JSON, nullable=False)
    proof = Column(String, unique=True)


class ResetTicket(Base):
    """One verified reset per mailbox, independent of unverified resend requests."""
    __tablename__ = "planner_reset_tickets"
    mailbox = Column(String, primary_key=True)
    proof = Column(String, nullable=False, unique=True)
    expires = Column(Integer, nullable=False)
    targets = Column(JSON, nullable=False)


def clear_recovery(db, mailbox):
    db.execute(delete(EmailReset).where(EmailReset.mailbox == mailbox))
    db.execute(delete(ResetTicket).where(ResetTicket.mailbox == mailbox))


class ResetEmail(Strict):
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class ResetCode(ResetEmail):
    code: str = Field(pattern=r"^[0-9]{6}$")


class ResetFinish(NewPassword):
    ticket: str = Field(min_length=40, max_length=64)
    account: str = Field(max_length=64)


def reset_targets(db, email):
    result = {}
    for identity in db.scalars(select(Account).where(func.lower(Account.email) == email)):
        user = workspace_owner(db, identity)
        # Never promote an email registration to a provider identity.
        result[user.id] = "admin" if user.admin else user.identity.split(":")[0]
    return result


def otp_provider(email, code=None):
    # Only the API communicates with Neon. Never return its session to the browser.
    base = os.environ["RECOVERY_AUTH_URL"].rstrip("/")
    headers = {"Origin": os.getenv("RENDER_EXTERNAL_URL", "https://smartestate-floorplan-api.onrender.com").rstrip("/")}
    try:
        with httpx.Client(timeout=12, headers=headers, transport=httpx.HTTPTransport(retries=1)) as client:
            if code is None:
                response = client.post(base + "/email-otp/send-verification-otp",
                                       json={"email": email, "type": "sign-in"})
                return response.is_success and response.json().get("success") is True
            response = client.post(base + "/sign-in/email-otp", json={"email": email, "otp": code})
            if not response.is_success:
                return False
            data = response.json()
            profile = data.get("user") or {}
            if not data.get("token"):
                return False
            try:
                client.post(base + "/sign-out")
            except httpx.HTTPError:
                pass
            return (profile.get("emailVerified") is True
                    and str(profile.get("email", "")).lower() == email)
    except (httpx.HTTPError, ValueError, AttributeError):
        return False


def deliver_reset(email, mailbox, sent):
    if not otp_provider(email):
        # Permit another request after cooldown. Never log the address or code.
        with contextmanager(session)() as db:
            db.execute(update(EmailReset).where(
                EmailReset.mailbox == mailbox, EmailReset.sent == sent,
                EmailReset.proof.is_(None)).values(expires=0))
            db.commit()


@router.post("/reset/request")
def request_reset(data: ResetEmail, tasks: BackgroundTasks, db: Session = Depends(session)):
    if not os.getenv("RECOVERY_AUTH_URL"):
        raise HTTPException(503, "Email recovery is temporarily unavailable.")
    email = data.email.lower()
    mailbox = digest(email)
    now = int(time.time())
    # Return the same response for unknown addresses and throttled requests.
    reply = {"ok": True}
    row = db.get(EmailReset, mailbox, with_for_update=True)
    if row and row.sent + 60 > now:
        return reply
    targets = reset_targets(db, email)
    if not targets:
        return reply
    if not row:
        row = EmailReset(mailbox=mailbox)
        db.add(row)
    if row.proof and row.expires > now:
        # Preserve an in-flight ticket issued by the previous release.
        db.merge(ResetTicket(mailbox=mailbox, proof=row.proof, expires=row.expires, targets=row.targets))
    row.sent, row.expires, row.attempts = now, now + 300, 3
    row.proof, row.targets = None, targets
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return reply
    tasks.add_task(deliver_reset, email, mailbox, now)
    return reply


@router.post("/reset/verify")
def verify_reset(data: ResetCode, db: Session = Depends(session)):
    email = data.email.lower()
    row = db.get(EmailReset, digest(email), with_for_update=True)
    invalid = HTTPException(400, "Invalid or expired code. Request a new one if needed.")
    if not row or row.proof or row.expires <= time.time() or row.attempts <= 0:
        raise invalid
    row.attempts -= 1
    if not otp_provider(email, data.code) or row.expires <= time.time():
        db.commit()
        raise invalid
    ticket = secrets.token_urlsafe(32)
    # Only another verified code supersedes an existing ticket.
    db.merge(ResetTicket(mailbox=row.mailbox, proof=digest(ticket),
                         expires=int(time.time()) + 300, targets=row.targets))
    row.attempts = row.expires = 0
    choices = [{"id": key, "kind": kind} for key, kind in row.targets.items()]
    db.commit()
    return {"ticket": ticket, "choices": choices}


@router.post("/reset/finish")
def finish_reset(data: ResetFinish, db: Session = Depends(session)):
    proof = digest(data.ticket)
    mailbox = db.scalar(select(ResetTicket.mailbox).where(ResetTicket.proof == proof))
    if mailbox:
        # Acquire locks in the same order as verification.
        db.get(EmailReset, mailbox, with_for_update=True)
        row = db.get(ResetTicket, mailbox, with_for_update=True)
    else:
        row = db.scalar(select(EmailReset).where(EmailReset.proof == proof).with_for_update())
    invalid = HTTPException(400, "Verification expired. Request a new code.")
    if not row or row.proof != proof or row.expires <= time.time() or data.account not in row.targets:
        raise invalid
    account = db.get(Account, data.account, with_for_update=True)
    if not account or digest(account.email.lower()) != row.mailbox:
        raise invalid
    email = account.email.lower()
    if reset_targets(db, email).get(account.id) != row.targets[account.id]:
        raise invalid
    ids = [account.id]
    if getattr(account, "linked_id", None):
        ids.append(account.linked_id)
    password = data.password
    if not password.strip() or len(set(password)) == 1 or password.lower() == email:
        raise HTTPException(400, "Choose a stronger password.")
    # Avoid ambiguous password logins across separate workspaces.
    cred = db.scalar(select(AdminPassword).where(AdminPassword.email == email).with_for_update())
    if (cred and (matches(cred.encoded, password) or password.lower() == cred.username)
            or any(matches(encoded, password) for encoded in db.scalars(
                select(Account.password).where(func.lower(Account.email) == email, Account.password.is_not(None))))):
        raise HTTPException(400, "Choose a different password.")
    if account.admin:
        if cred and cred.account != account.id:
            raise invalid
        if not cred:
            cred = AdminPassword(account=account.id, email=email, username="owner-" + secrets.token_hex(8))
            db.add(cred)
        cred.encoded = passwords.hash(password)
        cred.failures = cred.retry_at = 0
    else:
        account.password = passwords.hash(password)
    db.execute(delete(Login).where(Login.user_id.in_(ids)))
    db.execute(delete(SetupGrant).where(SetupGrant.account.in_(ids)))
    clear_recovery(db, row.mailbox)
    db.commit()
    return {"ok": True}


@router.post("/recover")
def recover(data: NewPassword, authorization: str = Header(""),
            user=Depends(current_user), db: Session = Depends(session)):
    email = user.email.lower()
    if user.admin or not user.identity.startswith("google:") or not email.endswith("@gmail.com"):
        raise HTTPException(403, "Verify the Gmail address used for registration.")
    account = db.scalar(select(Account).where(Account.identity == "email:" + email).with_for_update())
    if not account:
        raise HTTPException(403, "No password account for this address. Continue with Google instead.")
    consume_grant(db, account.id, authorization)
    clear_recovery(db, digest(email))
    if (not data.password.strip() or len(set(data.password)) == 1
            or data.password.lower() == email or matches(account.password, data.password)):
        raise HTTPException(400, "Choose a different password.")
    account.password = passwords.hash(data.password)
    db.execute(delete(Login).where(Login.user_id == account.id))
    db.commit()
    return {"username": email}


@router.get("/admin/password")
def password_status(authorization: str = Header(""), user=Depends(current_user),
                    db: Session = Depends(session)):
    if not user.admin:
        raise HTTPException(403, "Administrator access required.")
    grant = db.get(SetupGrant, user.id)
    own = db.get(AdminPassword, user.id)
    linked = db.scalar(select(AdminPassword).where(AdminPassword.email == user.email.lower()))
    other = linked and linked.account != user.id
    return dict(
        email=user.email,
        username=own.username if own else "",
        provider=user.profile()["provider"],
        linkedAdmin=bool(getattr(user, "linked_id", None)),
        linkedProvider=db.get(Account, linked.account).identity.split(":")[0] if other else None,
        verified=bool(grant and grant.expires > time.time()
                      and grant.session_digest == digest(authorization[7:])),
    )


@router.post("/admin/password")
def save_password(data: PasswordSetup, authorization: str = Header(""),
                  user=Depends(current_user), db: Session = Depends(session)):
    if not user.admin:
        raise HTTPException(403, "Administrator access required.")
    username = data.username.lower()
    email = user.email.lower()
    if not PASSWORD_MIN <= len(data.password) <= 256 or not data.password.strip() or (
        data.password.lower() in (username, email) or len(set(data.password)) == 1
    ):
        raise HTTPException(400, f"Choose a unique password of {PASSWORD_MIN} to 256 characters.")
    consume_grant(db, user.id, authorization)
    clear_recovery(db, digest(email))
    cred = db.get(AdminPassword, user.id, with_for_update=True)
    if not cred:
        cred = AdminPassword(account=user.id)
        db.add(cred)
    elif matches(cred.encoded, data.password):
        raise HTTPException(400, "Choose a different password.")
    cred.username, cred.email = username, email
    cred.encoded = passwords.hash(data.password)
    cred.failures = cred.retry_at = 0
    try:
        account_ids = [user.id]
        if getattr(user, "linked_id", None):
            account_ids.append(user.linked_id)
        db.execute(delete(Login).where(Login.user_id.in_(account_ids),
                                     Login.digest != digest(authorization[7:])))
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Username or verified email already in use. Choose a different username or check the original provider.")
    return {"username": username}


def social_session(provider, subject, name, email, role):
    with contextmanager(session)() as db:
        identity = provider + ":" + str(subject)
        user = db.scalar(select(Account).where(Account.identity == identity))
        if not user:
            user = Account(identity=identity, email=email, name=name, role=role)
            db.add(user)
        else:
            if user.email.lower() != email.lower():
                user.password = None
            user.email = email
            user.name = name
        return issue(db, user, social=True)


class Google(Strict):
    access_token: str = Field(min_length=1, max_length=4096)
    role: Role = "buyer"


@router.post("/google")
def google(data: Google):
    client_id = os.getenv("GOOGLE_CLIENT_ID")
    if not client_id:
        raise HTTPException(503, "Google sign-in is not configured on the server.")
    try:
        with httpx.Client(timeout=10) as client:
            check = client.post(
                "https://oauth2.googleapis.com/tokeninfo",
                data={"access_token": data.access_token},
            )
            check.raise_for_status()
            info = check.json()
            if info.get("aud") != client_id or int(info.get("expires_in", 0)) <= 0:
                raise HTTPException(401, "Google session is invalid.")
            response = client.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": "Bearer " + data.access_token},
            )
            response.raise_for_status()
            profile = response.json()
            if (
                profile.get("email_verified") is not True
                or not profile.get("sub")
                or not profile.get("email")
            ):
                raise HTTPException(401, "Verify your Google email first.")
    except (httpx.HTTPError, ValueError):
        raise HTTPException(401, "Google sign-in failed.")
    return social_session(
        "google",
        profile["sub"],
        profile.get("name") or profile["email"],
        profile["email"],
        data.role,
    )


@router.post("/logout")
def logout(authorization: str = Header(""), db: Session = Depends(session)):
    if authorization.startswith("Bearer "):
        db.query(Login).filter(Login.digest == digest(authorization[7:])).delete()
        db.commit()
    return {"ok": True}


Point = tuple[float, float]


class Wall(Strict):
    start: Point
    end: Point
    thickness: float | None = None


class Room(Strict):
    name: str
    polygon: list[Point] = Field(min_length=3, max_length=1000)
    type: str | None = None
    areaSqFt: float | None = None


class Opening(Strict):
    position: Point
    width: float | None = None
    wall_index: int | None = None
    type: Literal["door", "window"] | None = None


class Blueprint(Strict):
    model_config = ConfigDict(extra="ignore", allow_inf_nan=False)
    rooms: list[Room] = Field(min_length=1, max_length=200)
    walls: list[Wall] = Field(max_length=2000)
    doors: list[Opening] = Field(default_factory=list, max_length=500)
    windows: list[Opening] = Field(default_factory=list, max_length=500)
    plotDimensions: str | None = None
    totalAreaSqFt: float | None = None
    scale: float | None = None
    ai_provider: str | None = None
    ai_model: str | None = None


class PropertyInput(Strict):
    title: str = Field(min_length=1, max_length=160)
    city: str
    locality: str
    price: float = Field(ge=0)
    area: float = Field(ge=0)
    beds: int = Field(ge=0)
    baths: int = Field(ge=0)
    type: str
    image: str
    description: str
    blueprintPlan: str | None = None
    rawBlueprint: Blueprint | None = None

    @model_validator(mode="after")
    def normalize_plan(self):
        if self.blueprintPlan and self.blueprintPlan.lstrip().startswith("{"):
            if self.rawBlueprint is None:
                self.rawBlueprint = Blueprint.model_validate_json(self.blueprintPlan)
            self.blueprintPlan = self.rawBlueprint.model_dump_json(exclude_none=True)
        return self


class Furniture(Strict):
    id: str = Field(min_length=1, max_length=160)
    category: Literal[
        "bed",
        "sofa",
        "tv",
        "table",
        "chair",
        "lamp",
        "wardrobe",
        "rug",
        "plant",
        "counter",
        "bath",
        "toilet",
        "shower",
        "desk",
    ]
    name: str = Field(min_length=1, max_length=160)
    roomType: str
    position: tuple[float, float, float] | None = None
    rotation: float | None = None


class Finish(Strict):
    color: str | None = Field(None, pattern=r"^#[a-fA-F0-9]{6}$")
    accent: str | None = Field(None, pattern=r"^#[a-fA-F0-9]{6}$")
    size: float | None = Field(None, gt=0, le=5)
    style: str | None = Field(None, max_length=100)


class Layout(Strict):
    items: list[Furniture] = Field(max_length=500)
    palette: dict[str, Finish] = Field(max_length=5000)

    @model_validator(mode="after")
    def unique_ids(self):
        if len(set(i.id for i in self.items)) != len(self.items):
            raise ValueError("Duplicate furniture identifier.")
        return self


class DesignInput(Strict):
    name: str = Field(min_length=1, max_length=120)
    layout: Layout


def accessible(db, user, property_id):
    item = db.get(Listing, property_id)
    if not item or (item.owner != user.id and not user.admin and item.live is None):
        raise HTTPException(404, "Property not found.")
    return item


@router.get("/admin/activity")
def activity(user=Depends(current_user), db: Session = Depends(session)):
    if not user.admin:
        raise HTTPException(403, "Administrator access required.")
    events = db.execute(
        select(ReviewEvent, Account.name)
        .join(Account, Account.id == ReviewEvent.actor)
        .order_by(ReviewEvent.id.desc()).limit(50)
    )
    return [
        dict(id=e.id, propertyId=e.listing, reviewId=e.review, actor=name, action=e.action, at=e.at)
        for e, name in events
    ]


@router.get("")
def workspace(user=Depends(current_user), db: Session = Depends(session)):
    query = select(Listing)
    if not user.admin:
        query = query.where(or_(Listing.owner == user.id, Listing.live.is_not(None)))
    listings = db.scalars(query).all()
    properties = [p.visible_to(user) for p in listings]
    if user.admin:
        submitted = dict(db.execute(
            select(ReviewEvent.review, ReviewEvent.at)
            .join(Listing, Listing.review_id == ReviewEvent.review)
            .where(ReviewEvent.action == "request")
        ).all())
        for prop in properties:
            prop["submittedAt"] = submitted.get(prop["reviewId"])
    ids = [p.id for p in listings] + ["guided-sample"]
    saved = db.scalars(
        select(Saved).where(Saved.owner == user.id, Saved.property_id.in_(ids))
    )
    return {
        "user": user.profile(),
        "properties": properties,
        "drafts": {
            d.property_id: d.layout
            for d in db.scalars(
                select(Draft).where(Draft.owner == user.id, Draft.property_id.in_(ids))
            )
        },
        "designs": [s.data for s in saved],
    }


@router.post("/properties")
def create_property(
    data: PropertyInput, user=Depends(current_user), db: Session = Depends(session)
):
    details = data.model_dump(exclude_none=True)
    details.update(
        builder=user.name,
        views=0,
        createdAt=date.today().isoformat(),
        tags=["3D tour"],
        accent="#345549",
    )
    item = Listing(owner=user.id, details=details)
    db.add(item)
    db.commit()
    return item.visible_to(user)


@router.post("/properties/{pid}/designs")
def save_design(
    pid: str,
    data: DesignInput,
    user=Depends(current_user),
    db: Session = Depends(session),
):
    if pid != "guided-sample":
        accessible(db, user, pid)
    key = uid()
    record = dict(
        id=key,
        propertyId=pid,
        name=data.name,
        createdAt=date.today().isoformat(),
        planData=data.layout.model_dump_json(exclude_none=True),
        wallColor="#f5eee4",
        floorColor="#b9855d",
        furniture=[f.name for f in data.layout.items],
    )
    db.add(Saved(id=key, owner=user.id, property_id=pid, data=record))
    db.commit()
    return record


@router.post("/properties/{pid}/request")
def request_review(
    pid: str, data: Layout, user=Depends(current_user), db: Session = Depends(session)
):
    item = accessible(db, user, pid)
    if item.owner != user.id and not user.admin:
        raise HTTPException(
            403, "Only the property owner or administrator may request publication."
        )
    review_id = uid()
    result = db.execute(
        update(Listing)
        .where(Listing.id == pid, Listing.review_id.is_(None))
        .values(
            pending=data.model_dump(exclude_none=True),
            review_id=review_id,
            decision="pending",
        )
    )
    if not result.rowcount:
        raise HTTPException(409, "This property is already awaiting review.")
    event = ReviewEvent(listing=pid, review=review_id, actor=user.id, action="request")
    db.add(event)
    db.commit()
    response = item.visible_to(user)
    if user.admin:
        response["submittedAt"] = event.at
    return response


class Decision(Strict):
    reviewId: str
    action: Literal["approve", "reject"]


@router.post("/properties/{pid}/decision")
def decide(
    pid: str, data: Decision, user=Depends(current_user), db: Session = Depends(session)
):
    if not user.admin:
        raise HTTPException(403, "Administrator approval required.")
    values = dict(
        review_id=None, pending=None, decision=data.action, reviewed_by=user.id
    )
    if data.action == "approve":
        values["live"] = Listing.pending
    result = db.execute(
        update(Listing)
        .where(Listing.id == pid, Listing.review_id == data.reviewId)
        .values(**values)
    )
    if not result.rowcount:
        raise HTTPException(409, "The review has changed. Refresh the workspace.")
    db.add(ReviewEvent(listing=pid, review=data.reviewId, actor=user.id, action=data.action))
    db.commit()
    return db.get(Listing, pid).visible_to(user)


class Draft(Base):
    __tablename__ = "planner_private_layouts"
    owner = Column(ForeignKey(Account.id), primary_key=True)
    property_id = Column(String, primary_key=True)
    layout = Column(JSON, nullable=False)


@router.post("/properties/{pid}/draft")
def save_draft(
    pid: str, data: Layout, user=Depends(current_user), db: Session = Depends(session)
):
    if pid != "guided-sample":
        accessible(db, user, pid)
    if db.bind.dialect.name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert
    else:
        from sqlalchemy.dialects.sqlite import insert
    stmt = insert(Draft).values(
        owner=user.id, property_id=pid, layout=data.model_dump(exclude_none=True)
    )
    db.execute(
        stmt.on_conflict_do_update(
            index_elements=[Draft.owner, Draft.property_id],
            set_={"layout": stmt.excluded.layout},
        )
    )
    db.commit()
    return {"ok": True}
