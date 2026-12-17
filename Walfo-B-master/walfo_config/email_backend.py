import os
from email.utils import parseaddr
import requests
from django.core.mail.backends.base import BaseEmailBackend
from django.core.mail.backends.smtp import EmailBackend as SmtpEmailBackend


def _extract_html_body(msg):
    """Return the first text/html alternative from an EmailMultiAlternatives message, if any."""
    for content, mimetype in getattr(msg, 'alternatives', []) or []:
        if mimetype == 'text/html':
            return content
    return None


class UniversalHttpEmailBackend(BaseEmailBackend):
    """
    HTTP-based Email Backend for Render and cloud hosts.
    Bypasses port 25/465/587 blocks by sending via HTTPS (Port 443).
    Supports Brevo (Sendinblue) and Resend APIs, plus SMTP fallback.
    """

    def _send_via_resend(self, api_key, from_email, to_emails, subject, body, html_body):
        sender = os.environ.get('RESEND_FROM_EMAIL', '').strip() or "Walfo <onboarding@resend.dev>"
        payload = {
            "from": sender,
            "to": to_emails,
            "subject": subject,
            "text": body,
        }
        if html_body:
            payload["html"] = html_body
        try:
            resp = requests.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
                timeout=8,
            )
            if resp.status_code in (200, 201, 202):
                print(f"[Email Success via Resend] Sent to {to_emails}")
                return True
            if resp.status_code == 403 and 'onboarding@resend.dev' in sender.lower():
                print(
                    f"[Resend Sandbox Error] Status 403 for {to_emails}: "
                    "onboarding@resend.dev can only deliver to the Resend account owner's email. "
                    "Verify a domain and set RESEND_FROM_EMAIL, or configure BREVO_API_KEY. "
                    f"Details: {resp.text}"
                )
            else:
                print(f"[Resend API Error] Status {resp.status_code}: {resp.text}")
        except Exception as e:
            print(f"[Resend Exception] {e}")
        return False

    def _send_via_brevo(self, api_key, from_email, to_emails, subject, body, html_body):
        brevo_sender_raw = os.environ.get('BREVO_FROM_EMAIL', '').strip() or from_email
        sender_name, sender_email = parseaddr(brevo_sender_raw)
        sender_email = sender_email or brevo_sender_raw
        sender_name = sender_name or "Walfo Vault"

        payload = {
            "sender": {"email": sender_email, "name": sender_name},
            "to": [{"email": t} for t in to_emails],
            "subject": subject,
            "textContent": body,
        }
        if html_body:
            payload["htmlContent"] = html_body
        try:
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "accept": "application/json",
                    "api-key": api_key,
                    "content-type": "application/json",
                },
                json=payload,
                timeout=8,
            )
            if resp.status_code in (200, 201, 202):
                print(f"[Email Success via Brevo] Sent to {to_emails}")
                return True
            print(f"[Brevo API Error] Status {resp.status_code}: {resp.text}")
        except Exception as e:
            print(f"[Brevo Exception] {e}")
        return False

    def _send_via_smtp(self, msg, subject, to_emails):
        try:
            smtp = SmtpEmailBackend(
                host=os.environ.get('EMAIL_HOST', 'smtp.gmail.com'),
                port=int(os.environ.get('EMAIL_PORT', 587)),
                username=os.environ.get('EMAIL_HOST_USER', ''),
                password=os.environ.get('EMAIL_HOST_PASSWORD', '').replace(' ', '').strip(),
                use_tls=True,
                timeout=5,
                alias='smtp',
            )
            return smtp.send_messages([msg]) > 0
        except Exception as smtp_err:
            print(f"[SMTP Warning] Port 587 unreachable on this host: {smtp_err}")
            print(f"[Email Fallback] Failed to deliver email '{subject}' to {len(to_emails)} recipient(s)")
            return False

    def send_messages(self, email_messages):
        if not email_messages:
            return 0

        resend_api_key = os.environ.get('RESEND_API_KEY', '').strip()
        resend_from = os.environ.get('RESEND_FROM_EMAIL', '').strip()
        brevo_api_key = os.environ.get('BREVO_API_KEY', '').strip()
        resend_is_sandbox = not resend_from or 'onboarding@resend.dev' in resend_from.lower()

        sent_count = 0
        for msg in email_messages:
            subject = msg.subject
            body = msg.body
            html_body = _extract_html_body(msg)
            from_email = msg.from_email or os.environ.get('DEFAULT_FROM_EMAIL', 'walfowallet@gmail.com')
            to_emails = msg.to

            # Prefer Brevo over Resend sandbox (onboarding@resend.dev cannot email other users)
            providers = []
            if brevo_api_key and resend_is_sandbox:
                providers.append(lambda: self._send_via_brevo(brevo_api_key, from_email, to_emails, subject, body, html_body))
                if resend_api_key:
                    providers.append(lambda: self._send_via_resend(resend_api_key, from_email, to_emails, subject, body, html_body))
            else:
                if resend_api_key:
                    providers.append(lambda: self._send_via_resend(resend_api_key, from_email, to_emails, subject, body, html_body))
                if brevo_api_key:
                    providers.append(lambda: self._send_via_brevo(brevo_api_key, from_email, to_emails, subject, body, html_body))

            delivered = any(send_fn() for send_fn in providers)
            if not delivered:
                delivered = self._send_via_smtp(msg, subject, to_emails)

            if delivered:
                sent_count += 1

        return sent_count
