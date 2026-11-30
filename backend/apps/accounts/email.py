import requests
from django.conf import settings
from django.core.mail import send_mail


class EmailDeliveryError(Exception):
    """Raised when the selected email provider does not accept a message."""


def resend_is_configured():
    api_key = settings.RESEND_API_KEY.strip()
    from_email = settings.OTP_FROM_EMAIL.strip()
    if bool(api_key) != bool(from_email):
        raise EmailDeliveryError("Resend requires both RESEND_API_KEY and OTP_FROM_EMAIL.")
    return bool(api_key and from_email)


def delivery_channel():
    if resend_is_configured():
        return "resend"
    return "terminal" if settings.OTP_LOG_TO_CONSOLE else "email"


def send_otp_email(*, recipient, code, purpose):
    """Send an OTP through Resend or the configured local Django email backend.

    Resend is deliberately selected only when both Resend settings are present.
    A partial Resend configuration fails explicitly rather than falling back to
    terminal output and potentially hiding a deployment mistake.
    """
    subject = "Your SmartCare AI verification code" if purpose == "verification" else "Your SmartCare AI password reset code"
    message = (
        f"Your SmartCare AI code is {code}.\n\n"
        "This code expires in 10 minutes and can only be used once.\n\n"
        "If you did not request this, you can ignore this message."
    )

    if resend_is_configured():
        try:
            response = requests.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": settings.OTP_FROM_EMAIL.strip(),
                    "to": [recipient],
                    "subject": subject,
                    "text": message,
                    "html": (
                        f"<p>Your SmartCare AI code is <strong>{code}</strong>.</p>"
                        "<p>This code expires in 10 minutes and can only be used once.</p>"
                        "<p>If you did not request this, you can ignore this message.</p>"
                    ),
                },
                timeout=15,
            )
        except requests.RequestException as exc:
            raise EmailDeliveryError("The Resend email service could not be reached.") from exc
        if not response.ok:
            raise EmailDeliveryError("Resend did not accept the email request.")
        return "resend"

    if not settings.DEBUG and settings.EMAIL_BACKEND != "django.core.mail.backends.console.EmailBackend":
        raise EmailDeliveryError("Configure Resend for non-development email delivery.")

    if settings.OTP_LOG_TO_CONSOLE:
        print(f"SMARTCARE OTP ({purpose}) for {recipient}: {code}", flush=True)
    try:
        send_mail(
            subject=subject,
            message=message,
            from_email=settings.DEFAULT_FROM_EMAIL or "SmartCare AI <noreply@localhost>",
            recipient_list=[recipient],
            fail_silently=False,
        )
    except Exception as exc:
        raise EmailDeliveryError("The development email backend could not send the message.") from exc
    return "terminal" if settings.OTP_LOG_TO_CONSOLE else "email"
