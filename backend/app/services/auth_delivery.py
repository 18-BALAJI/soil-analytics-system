"""Explicit OTP delivery adapters. Console delivery is development-only."""
import json
import logging
import smtplib
import socket
import ssl
import time
import urllib.parse
import urllib.request
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from fastapi import HTTPException

from backend.app.core.config import settings

logger = logging.getLogger(__name__)

SMTP_ATTEMPT_TIMEOUT_SECONDS = 8


def require_delivery_configured(identifier_type: str) -> None:
    """Validate provider settings before account lookup to avoid account enumeration."""
    if settings.OTP_DELIVERY_PROVIDER.lower() == "console":
        if settings.APP_ENV.lower() == "production":
            raise HTTPException(503, "Console OTP delivery is disabled in production.")
        return
    if identifier_type == "email":
        ready = (
            settings.EMAIL_OTP_PROVIDER.lower() == "smtp"
            and bool(settings.SMTP_HOST)
            and bool(settings.EMAIL_FROM)
            and (not settings.SMTP_USERNAME or bool(settings.SMTP_PASSWORD))
        )
        if not ready:
            raise HTTPException(503, "Email OTP is not configured. Set SMTP_HOST, EMAIL_FROM, and matching SMTP credentials in .env.")
        return
    if identifier_type == "phone":
        ready = settings.SMS_PROVIDER.lower() == "2factor" and bool(settings.SMS_API_KEY)
        if not ready:
            raise HTTPException(503, "SMS OTP is not configured. Set SMS_PROVIDER=2factor and SMS_API_KEY in .env.")
        return
    raise HTTPException(503, "No OTP delivery provider is configured for this identifier.")


def deliver_otp(identifier: str, identifier_type: str, code: str, purpose: str) -> None:
    require_delivery_configured(identifier_type)
    provider = settings.OTP_DELIVERY_PROVIDER.lower()
    if provider == "console":
        if settings.APP_ENV.lower() == "production":
            raise RuntimeError("Console OTP delivery is forbidden in production.")
        logger.warning("Development OTP (console provider): %s", code)
        return
    if identifier_type == "email" and settings.EMAIL_OTP_PROVIDER.lower() == "smtp":
        _send_email(identifier, code, purpose)
        return
    if identifier_type == "phone" and settings.SMS_PROVIDER.lower() == "2factor":
        _send_sms_2factor(identifier, code)
        return
    raise RuntimeError("No matching OTP delivery provider is configured for this identifier.")


def _resolve_smtp_ips(host: str, port: int) -> list[tuple[int, str]]:
    """Resolve SMTP host preferring IPv4 to avoid slow/broken IPv6 routing, with DNS retry."""
    last_exc: Exception | None = None
    for attempt in range(2):
        try:
            ipv4 = [
                (socket.AF_INET, info[4][0])
                for info in socket.getaddrinfo(host, port, socket.AF_INET, socket.SOCK_STREAM)
            ]
        except socket.gaierror as exc:
            last_exc = exc
            ipv4 = []

        if ipv4:
            seen: set[str] = set()
            unique_v4: list[tuple[int, str]] = []
            for item in ipv4:
                if item[1] not in seen:
                    seen.add(item[1])
                    unique_v4.append(item)
            return unique_v4

        if attempt == 0:
            time.sleep(0.35)

    try:
        ipv6 = [
            (socket.AF_INET6, info[4][0])
            for info in socket.getaddrinfo(host, port, socket.AF_INET6, socket.SOCK_STREAM)
        ]
        if ipv6:
            return ipv6
    except socket.gaierror as exc:
        last_exc = exc

    if last_exc is not None:
        raise last_exc
    raise socket.gaierror(f"Could not resolve SMTP host: {host}")


def _send_via_port(
    message: EmailMessage,
    host: str,
    ip_addr: str,
    port: int,
    tls_context: ssl.SSLContext,
) -> None:
    if port == 465:
        with smtplib.SMTP_SSL(
            timeout=SMTP_ATTEMPT_TIMEOUT_SECONDS,
            context=tls_context,
        ) as smtp:
            smtp._host = host  # Preserve hostname for TLS SNI & cert verification
            smtp.connect(ip_addr, port)
            smtp.ehlo()
            if settings.SMTP_USERNAME:
                smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            smtp.send_message(message)
        return

    with smtplib.SMTP(timeout=SMTP_ATTEMPT_TIMEOUT_SECONDS) as smtp:
        smtp._host = host  # Preserve hostname for TLS SNI & cert verification
        smtp.connect(ip_addr, port)
        smtp.ehlo()
        smtp.starttls(context=tls_context)
        smtp.ehlo()
        if settings.SMTP_USERNAME:
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
        smtp.send_message(message)


def _send_email(address: str, code: str, purpose: str) -> None:
    if not all((settings.SMTP_HOST, settings.EMAIL_FROM)):
        raise RuntimeError("SMTP_HOST and EMAIL_FROM must be configured.")
    if purpose == "register":
        label = "verify your email"
    elif purpose == "password_reset":
        label = "reset your SoilSense AI password"
    else:
        label = "complete your secure sign-in"

    message = EmailMessage()
    message["Subject"] = "Your SoilSense AI verification code"
    message["From"] = settings.EMAIL_FROM
    message["To"] = address
    message["Date"] = formatdate(localtime=True)
    domain = settings.SMTP_HOST or "soilsense.local"
    message["Message-ID"] = make_msgid(domain=domain)
    message.set_content(f"Your SoilSense AI verification code is {code}. It expires in 5 minutes.")
    message.add_alternative(
        "<div style='font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#173b2b'>"
        "<h1>SoilSense AI</h1><p>Use this code to " + label + ":</p>"
        f"<p style='font-size:30px;letter-spacing:8px;font-weight:bold'>{code}</p>"
        "<p>This one-time code expires in 5 minutes. If you did not request it, ignore this email.</p></div>",
        subtype="html",
    )

    host = settings.SMTP_HOST.strip()
    primary_port = int(settings.SMTP_PORT or 465)
    candidate_ports = [primary_port]
    if primary_port == 587:
        candidate_ports.append(465)
    elif primary_port == 465:
        candidate_ports.append(587)

    tls_context = ssl.create_default_context()
    last_error: Exception | None = None

    for port in candidate_ports:
        try:
            targets = _resolve_smtp_ips(host, port)
        except Exception as exc:
            last_error = exc
            continue

        for _family, ip_addr in targets[:2]:
            try:
                _send_via_port(message, host, ip_addr, port, tls_context)
                return
            except (TimeoutError, OSError, smtplib.SMTPException) as exc:
                last_error = exc
                continue

    if last_error is not None:
        raise last_error
    raise RuntimeError("Failed to deliver OTP email.")


def _send_sms_2factor(phone: str, code: str) -> None:
    if not settings.SMS_API_KEY:
        raise RuntimeError("SMS_API_KEY must be configured.")
    # Use 2Factor's documented custom-OTP endpoint so this service retains OTP
    # hashes and performs the authoritative expiry and one-time-use checks.
    url = "https://2factor.in/API/V1/" + urllib.parse.quote(settings.SMS_API_KEY, safe="")
    url += "/SMS/" + urllib.parse.quote(phone.lstrip("+"), safe="") + "/" + code
    request = urllib.request.Request(url, method="POST")
    with urllib.request.urlopen(request, timeout=15) as response:
        if response.status >= 300:
            raise RuntimeError("SMS provider did not accept the OTP delivery request.")
        result = json.loads(response.read().decode("utf-8"))
        if str(result.get("Status", "")).lower() != "success":
            raise RuntimeError("SMS provider did not accept the OTP delivery request.")
