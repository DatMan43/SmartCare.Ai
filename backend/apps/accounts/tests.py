import re
from contextlib import redirect_stdout
from datetime import timedelta
from io import StringIO
from unittest.mock import Mock, patch

from django.core import mail
from django.core.cache import cache
from django.contrib.auth.hashers import make_password
from django.test import override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient, APITestCase
from rest_framework.authtoken.models import Token

from .models import EmailVerification, PasswordResetCode, PushDevice, User
from apps.facilities.models import Facility


@override_settings(
    DEBUG=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    DEFAULT_FROM_EMAIL="noreply@example.test",
    OTP_LOG_TO_CONSOLE=False,
    RESEND_API_KEY="",
    OTP_FROM_EMAIL="",
)
class AccountApiTests(APITestCase):
    def setUp(self):
        cache.clear()

    def create_registration(self, **overrides):
        data = {
            "username": "amina",
            "email": "amina@example.test",
            "password": "StrongPass!982",
            "confirm_password": "StrongPass!982",
            "first_name": "Amina",
        }
        data.update(overrides)
        return self.client.post("/api/auth/register/", data, format="json")

    def code_from_latest_email(self):
        return re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)

    def test_registration_sends_email_code_and_does_not_authenticate_before_verification(self):
        response = self.create_registration()
        user = User.objects.get(username="amina")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["verification_required"])
        self.assertNotIn("token", response.data)
        self.assertFalse(user.is_active)
        self.assertFalse(user.email_verified)
        self.assertTrue(user.check_password("StrongPass!982"))
        self.assertEqual(mail.outbox[0].to, ["amina@example.test"])
        self.assertEqual(mail.outbox[0].from_email, "noreply@example.test")
        self.assertIn("Your SmartCare AI code is", mail.outbox[0].body)
        self.assertEqual(response.data["code_delivery"], "email")
        self.assertEqual(self.client.post("/api/auth/login/", {"username": "amina", "password": "StrongPass!982"}).status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend", OTP_LOG_TO_CONSOLE=True, RESEND_API_KEY="", OTP_FROM_EMAIL="")
    def test_development_console_prints_code_to_backend_terminal(self):
        output = StringIO()
        with redirect_stdout(output):
            response = self.create_registration()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["code_delivery"], "terminal")
        match = re.search(r"SMARTCARE OTP \(verification\) for amina@example\.test: (\d{6})", output.getvalue())
        self.assertIsNotNone(match)
        verify = self.client.post(
            "/api/auth/verify-email/",
            {"username": "amina", "code": match.group(1)},
            format="json",
        )
        self.assertEqual(verify.status_code, status.HTTP_200_OK)

    def test_email_verification_activates_account_and_issues_token(self):
        self.create_registration()
        response = self.client.post(
            "/api/auth/verify-email/",
            {"username": "amina", "code": self.code_from_latest_email()},
            format="json",
        )
        user = User.objects.get(username="amina")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["token"])
        self.assertEqual(response.data["user"]["role"], User.Role.PATIENT)
        self.assertTrue(user.is_active)
        self.assertTrue(user.email_verified)
        self.assertFalse(EmailVerification.objects.filter(user=user).exists())

    def test_hospital_registration_creates_linked_unverified_facility_account(self):
        response = self.create_registration(
            username="clinicowner",
            email="clinic@example.test",
            role="facility",
            facility_name="Community Clinic",
            facility_type="clinic",
            facility_address="12 Main Street",
            facility_location="Bo",
        )
        user = User.objects.get(username="clinicowner")
        facility = Facility.objects.get(account=user)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(user.role, User.Role.FACILITY)
        self.assertFalse(facility.verified)
        self.assertEqual(facility.name, "Community Clinic")
        self.assertEqual(facility.facility_type, Facility.FacilityType.CLINIC)

    def test_incorrect_and_expired_codes_are_rejected(self):
        self.create_registration()
        user = User.objects.get(username="amina")
        bad = self.client.post("/api/auth/verify-email/", {"username": "amina", "code": "000000"}, format="json")
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        verification = EmailVerification.objects.get(user=user)
        verification.expires_at = timezone.now() - timedelta(seconds=1)
        verification.save(update_fields=["expires_at"])
        expired = self.client.post("/api/auth/verify-email/", {"username": "amina", "code": self.code_from_latest_email()}, format="json")
        self.assertEqual(expired.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.get(username="amina").is_active)

    def test_resend_sends_new_code_and_generic_response_for_unknown_email(self):
        self.create_registration()
        old_code = self.code_from_latest_email()
        response = self.client.post("/api/auth/resend-email-code/", {"email": "amina@example.test"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)
        self.assertNotEqual(self.code_from_latest_email(), old_code)
        unknown = self.client.post("/api/auth/resend-email-code/", {"email": "nobody@example.test"}, format="json")
        self.assertEqual(unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 2)

    @override_settings(
        RESEND_API_KEY="re_test_key",
        OTP_FROM_EMAIL="SmartCare AI <noreply@example.test>",
        OTP_LOG_TO_CONSOLE=False,
    )
    @patch("apps.accounts.email.requests.post")
    def test_resend_provider_request_is_accepted_without_logging_the_code(self, post):
        post.return_value = Mock(ok=True, status_code=200)
        response = self.create_registration()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["code_delivery"], "resend")
        self.assertEqual(post.call_count, 1)
        request = post.call_args.kwargs
        self.assertEqual(request["headers"]["Authorization"], "Bearer re_test_key")
        self.assertEqual(request["json"]["from"], "SmartCare AI <noreply@example.test>")
        self.assertEqual(request["json"]["to"], ["amina@example.test"])
        self.assertRegex(request["json"]["text"], r"\b\d{6}\b")

    @override_settings(
        RESEND_API_KEY="re_test_key",
        OTP_FROM_EMAIL="SmartCare AI <noreply@example.test>",
        OTP_LOG_TO_CONSOLE=False,
    )
    @patch("apps.accounts.email.requests.post")
    def test_resend_provider_failure_does_not_fall_back_to_terminal(self, post):
        post.return_value = Mock(ok=False, status_code=401)
        output = StringIO()
        with redirect_stdout(output):
            response = self.create_registration()
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertNotIn("SMARTCARE OTP", output.getvalue())
        self.assertFalse(User.objects.get(username="amina").is_active)

    @override_settings(RESEND_API_KEY="re_test_key", OTP_FROM_EMAIL="", OTP_LOG_TO_CONSOLE=True)
    def test_partial_resend_configuration_fails_without_console_fallback(self):
        output = StringIO()
        with redirect_stdout(output):
            response = self.create_registration()
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertNotIn("SMARTCARE OTP", output.getvalue())

    def test_registration_creates_unverified_doctor_profile(self):
        response = self.create_registration(username="doctor-aminata", email="doctor@example.test", role="doctor", specialization="General practice")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(username="doctor-aminata")
        self.assertEqual(user.role, User.Role.DOCTOR)
        self.assertFalse(user.is_active)
        self.assertEqual(user.doctor_profile.specialization, "General practice")
        self.assertFalse(user.doctor_profile.verified)

    def test_registration_rejects_admin_role_missing_specialization_and_missing_email(self):
        base = {"username": "newuser", "email": "newuser@example.test", "password": "StrongPass!982", "confirm_password": "StrongPass!982"}
        admin_response = self.client.post("/api/auth/register/", {**base, "role": "admin"}, format="json")
        doctor_response = self.client.post("/api/auth/register/", {**base, "username": "newdoctor", "role": "doctor"}, format="json")
        no_email = self.client.post("/api/auth/register/", {"username": "no-email", "password": "StrongPass!982", "confirm_password": "StrongPass!982"}, format="json")
        mismatch = self.client.post("/api/auth/register/", {**base, "username": "mismatch", "confirm_password": "DifferentPass!987"}, format="json")
        self.assertEqual(admin_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(doctor_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(no_email.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(mismatch.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(username__in=["newuser", "newdoctor", "no-email", "mismatch"]).exists())

    def test_login_rejects_invalid_password(self):
        User.objects.create_user(username="patient", password="StrongPass!982")
        response = self.client.post("/api/auth/login/", {"username": "patient", "password": "incorrect"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_and_logout_revoke_token(self):
        User.objects.create_user(username="patient", password="StrongPass!982")
        login = self.client.post("/api/auth/login/", {"username": "patient", "password": "StrongPass!982"}, format="json")
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {login.data['token']}")
        logout = self.client.post("/api/auth/logout/")
        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_push_device_registration_is_authenticated_validated_and_user_scoped(self):
        user = User.objects.create_user(username="patient", password="StrongPass!982")
        other = User.objects.create_user(username="other", password="StrongPass!982")
        self.client.force_authenticate(user=user)
        token = "ExponentPushToken[device_token_123]"
        registered = self.client.post(
            "/api/auth/push-device/",
            {"token": token, "platform": "ios"},
            format="json",
        )
        self.assertEqual(registered.status_code, status.HTTP_200_OK)
        self.assertTrue(PushDevice.objects.filter(user=user, token=token, platform="ios").exists())
        invalid = self.client.post(
            "/api/auth/push-device/",
            {"token": "not-a-push-token", "platform": "ios"},
            format="json",
        )
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        PushDevice.objects.create(user=other, token="ExpoPushToken[other_device]", platform="android")
        removed = self.client.delete("/api/auth/push-device/", {"token": token}, format="json")
        self.assertEqual(removed.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(PushDevice.objects.filter(user=user).exists())
        self.assertTrue(PushDevice.objects.filter(user=other).exists())

    @patch("apps.accounts.notifications.requests.post")
    def test_push_delivery_uses_generic_message_and_removes_unregistered_device(self, post):
        from .notifications import send_push_notification

        user = User.objects.create_user(username="patient", password="StrongPass!982")
        device = PushDevice.objects.create(user=user, token="ExpoPushToken[device_123]", platform="ios")
        post.return_value = Mock(
            ok=True,
            status_code=200,
            json=Mock(return_value={"data": [{"status": "error", "details": {"error": "DeviceNotRegistered"}}]}),
        )
        send_push_notification(user.id, title="New SmartCare message", body="A new message is waiting.")
        payload = post.call_args.kwargs["json"][0]
        self.assertEqual(payload["to"], device.token)
        self.assertNotIn("symptoms", payload["body"].lower())
        self.assertFalse(PushDevice.objects.filter(pk=device.pk).exists())

    @patch("apps.accounts.notifications.requests.post")
    def test_push_delivery_ignores_malformed_provider_ticket(self, post):
        from .notifications import send_push_notification

        user = User.objects.create_user(username="patient", password="StrongPass!982")
        device = PushDevice.objects.create(user=user, token="ExpoPushToken[device_123]", platform="ios")
        post.return_value = Mock(
            ok=True,
            status_code=200,
            json=Mock(return_value={"data": [None]}),
        )

        send_push_notification(user.id, title="Appointment updated", body="An appointment was updated.")

        self.assertTrue(PushDevice.objects.filter(pk=device.pk).exists())

    def test_password_reset_code_is_hashed_single_use_and_revokes_existing_token(self):
        user = User.objects.create_user(username="reset-user", email="reset@example.test", password="OldPass!982")
        login = self.client.post("/api/auth/login/", {"username": user.username, "password": "OldPass!982"})
        reset_request = self.client.post("/api/auth/password-reset/request/", {"email": user.email}, format="json")
        self.assertEqual(reset_request.status_code, status.HTTP_200_OK)
        self.assertEqual(reset_request.data["code_delivery"], "email")
        self.assertIn("password reset code", mail.outbox[-1].subject.lower())
        code = re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)
        reset = PasswordResetCode.objects.get(user=user)
        self.assertNotEqual(reset.code_hash, code)

        completed = self.client.post("/api/auth/password-reset/confirm/", {
            "email": user.email, "code": code, "password": "NewStrongPass!982", "confirm_password": "NewStrongPass!982",
        }, format="json")
        self.assertEqual(completed.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertTrue(user.check_password("NewStrongPass!982"))
        self.assertFalse(PasswordResetCode.objects.filter(user=user).exists())
        self.assertFalse(Token.objects.filter(user=user).exists())
        self.assertEqual(self.client.post("/api/auth/login/", {"username": user.username, "password": "OldPass!982"}).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.client.post("/api/auth/login/", {"username": user.username, "password": "NewStrongPass!982"}).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.post("/api/auth/password-reset/confirm/", {
            "email": user.email, "code": code, "password": "NextStrongPass!982", "confirm_password": "NextStrongPass!982",
        }, format="json").status_code, status.HTTP_400_BAD_REQUEST)

    def test_password_reset_is_generic_for_unknown_email_and_rejects_bad_or_expired_codes(self):
        unknown = self.client.post("/api/auth/password-reset/request/", {"email": "unknown@example.test"}, format="json")
        self.assertEqual(unknown.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 0)
        user = User.objects.create_user(username="reset-user", email="reset@example.test", password="OldPass!982")
        self.client.post("/api/auth/password-reset/request/", {"email": user.email}, format="json")
        wrong = self.client.post("/api/auth/password-reset/confirm/", {
            "email": user.email, "code": "000000", "password": "NewStrongPass!982", "confirm_password": "NewStrongPass!982",
        }, format="json")
        self.assertEqual(wrong.status_code, status.HTTP_400_BAD_REQUEST)
        reset = PasswordResetCode.objects.get(user=user)
        reset.expires_at = timezone.now() - timedelta(seconds=1)
        reset.save(update_fields=["expires_at"])
        expired = self.client.post("/api/auth/password-reset/confirm/", {
            "email": user.email, "code": re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1),
            "password": "NewStrongPass!982", "confirm_password": "NewStrongPass!982",
        }, format="json")
        self.assertEqual(expired.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(user.check_password("OldPass!982"))

    def test_profile_requires_authentication(self):
        response = self.client.get("/api/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_user_can_update_own_profile_without_changing_role(self):
        user = User.objects.create_user(username="patient", email="patient@example.test", password="StrongPass!982")
        self.client.force_authenticate(user=user)

        response = self.client.patch("/api/auth/me/", {
            "first_name": "Aminata", "last_name": "Kamara", "phone": "+23200000000",
            "location": "Freetown", "date_of_birth": "1995-04-12", "gender": "female",
            "role": User.Role.ADMIN,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertEqual(user.first_name, "Aminata")
        self.assertEqual(user.location, "Freetown")
        self.assertEqual(user.role, User.Role.PATIENT)


@override_settings(AUTH_COOKIE_SECURE=False, AUTH_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=False)
class BrowserCookieAuthenticationTests(APITestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.user = User.objects.create_user(
            username="browser-patient",
            email="browser@example.test",
            password="StrongPass!982",
        )

    def csrf_token(self):
        response = self.client.get("/api/auth/browser/csrf/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("csrftoken", self.client.cookies)
        return response.data["csrfToken"]

    def test_browser_login_sets_httponly_cookie_without_returning_token(self):
        csrf_token = self.csrf_token()

        response = self.client.post(
            "/api/auth/browser/login/",
            {"username": self.user.username, "password": "StrongPass!982"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("token", response.data)
        self.assertEqual(response.data["user"]["username"], self.user.username)
        auth_cookie = response.cookies["smartcare_auth"]
        self.assertTrue(auth_cookie["httponly"])
        self.assertEqual(auth_cookie["samesite"], "Lax")
        self.assertEqual(auth_cookie["path"], "/")
        self.assertFalse(Token.objects.filter(user=self.user).exists())
        self.assertEqual(self.client.get("/api/auth/browser/me/").status_code, status.HTTP_200_OK)

    def test_browser_login_requires_csrf(self):
        response = self.client.post(
            "/api/auth/browser/login/",
            {"username": self.user.username, "password": "StrongPass!982"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(Token.objects.filter(user=self.user).exists())

    def test_browser_email_verification_starts_session_without_issuing_token(self):
        user = User.objects.create_user(
            username="pending-browser",
            email="pending@example.test",
            password="StrongPass!982",
            is_active=False,
        )
        EmailVerification.objects.create(
            user=user,
            code_hash=make_password("123456"),
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        csrf_token = self.csrf_token()

        response = self.client.post(
            "/api/auth/browser/verify-email/",
            {"username": user.username, "code": "123456"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("token", response.data)
        self.assertIn("csrfToken", response.data)
        self.assertFalse(Token.objects.filter(user=user).exists())
        self.assertEqual(self.client.get("/api/auth/browser/me/").status_code, status.HTTP_200_OK)

    def test_cookie_authenticated_mutations_require_csrf(self):
        csrf_token = self.csrf_token()
        login = self.client.post(
            "/api/auth/browser/login/",
            {"username": self.user.username, "password": "StrongPass!982"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        csrf_token = login.data["csrfToken"]

        rejected = self.client.patch("/api/auth/me/", {"first_name": "Aminata"}, format="json")
        accepted = self.client.patch(
            "/api/auth/me/",
            {"first_name": "Aminata"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(rejected.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(accepted.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Aminata")

    def test_browser_profile_requires_session_not_mobile_token(self):
        mobile_token = Token.objects.create(user=self.user)
        response = self.client.get(
            "/api/auth/browser/me/",
            HTTP_AUTHORIZATION=f"Token {mobile_token.key}",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_browser_logout_preserves_mobile_token_and_clears_session_cookie(self):
        csrf_token = self.csrf_token()
        mobile_token = Token.objects.create(user=self.user)
        login = self.client.post(
            "/api/auth/browser/login/",
            {"username": self.user.username, "password": "StrongPass!982"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        csrf_token = login.data["csrfToken"]
        self.assertNotIn("token", login.data)

        logout = self.client.post(
            "/api/auth/browser/logout/",
            {},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )

        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(logout.cookies["smartcare_auth"].value, "")
        self.assertTrue(Token.objects.filter(pk=mobile_token.pk).exists())
        mobile_profile = self.client.get(
            "/api/auth/me/",
            HTTP_AUTHORIZATION=f"Token {mobile_token.key}",
        )
        self.assertEqual(mobile_profile.status_code, status.HTTP_200_OK)
