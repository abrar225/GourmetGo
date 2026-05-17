import logging

from urllib.parse import urlencode

import resend
from django.conf import settings
from django.utils.crypto import get_random_string
from django.urls import reverse
from django.utils.html import escape

logger = logging.getLogger(__name__)


def ensure_email_verification_token(user):
    if user.email_verification_token:
        return user.email_verification_token
    user.email_verification_token = get_random_string(64)
    user.save(update_fields=["email_verification_token"])
    return user.email_verification_token


def build_verification_url(user, request=None):
    ensure_email_verification_token(user)
    path = reverse("accounts:verify-email", args=[user.email_verification_token])
    if request is not None:
        return request.build_absolute_uri(path)

    api_base_url = getattr(settings, "API_BASE_URL", "").rstrip("/")
    if api_base_url:
        return f"{api_base_url}{path}"

    return path


def build_frontend_login_url(path="/login", **params):
    frontend_base_url = getattr(settings, "FRONTEND_BASE_URL", "").rstrip("/")
    if not frontend_base_url:
        return ""

    query = urlencode({key: value for key, value in params.items() if value})
    normalized_path = path if path.startswith("/") else f"/{path}"
    return f"{frontend_base_url}{normalized_path}{f'?{query}' if query else ''}"


def send_verification_email(user, request=None):
    if user.is_email_verified:
        return None

    ensure_email_verification_token(user)
    verification_url = build_verification_url(user, request=request)
    greeting_name = user.first_name or "there"
    subject = "Verify your GourmeGo email"
    text_body = f"""Hi {greeting_name},

Welcome to GourmeGo. Please verify your email address so we can activate your account and keep your orders, payments, and updates secure.

Verify your email:
{verification_url}

If you did not create a GourmeGo account, you can safely ignore this email.

GourmeGo
"""
    html_body = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Verify your GourmeGo email</title>
  </head>
  <body style="margin:0;background:#f6f3ee;font-family:Arial,Helvetica,sans-serif;color:#221914;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f3ee;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #eadfd2;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#111111;color:#ffffff;padding:28px 32px;">
                <div style="font-size:24px;font-weight:700;letter-spacing:.2px;">GourmeGo</div>
                <div style="margin-top:8px;color:#f1d2a7;font-size:14px;">Fresh food, verified account.</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;color:#221914;">Verify your email address</h1>
                <p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#4b4039;">Hi {escape(greeting_name)}, welcome to GourmeGo. Confirm this email so we can activate your account and keep your orders, payments, and updates secure.</p>
                <p style="margin:28px 0;">
                  <a href="{escape(verification_url)}" style="display:inline-block;background:#e4572e;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:8px;">Verify email</a>
                </p>
                <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#6c5f57;">If the button does not work, paste this link into your browser:</p>
                <p style="margin:0;font-size:13px;line-height:1.5;word-break:break-all;color:#8a4b2a;">{escape(verification_url)}</p>
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid #eadfd2;padding:20px 32px;color:#7b6d64;font-size:13px;line-height:1.5;">
                If you did not create a GourmeGo account, you can safely ignore this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
"""

    if not settings.RESEND_API_KEY:
        logger.warning("Resend is not configured — verification email not sent to %s", user.email)
        return None

    resend.api_key = settings.RESEND_API_KEY
    response = resend.Emails.send(
        {
            "from": settings.DEFAULT_FROM_EMAIL,
            "to": [user.email],
            "subject": subject,
            "html": html_body,
            "text": text_body,
        }
    )
    return getattr(response, "id", None)
