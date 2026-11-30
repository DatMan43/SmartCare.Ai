import secrets
from datetime import timedelta

from django.contrib.auth import login as auth_login, logout as auth_logout
from django.contrib.auth.hashers import check_password, make_password
from django.conf import settings
from django.middleware.csrf import get_token
from django.db import transaction
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import EmailVerification, PasswordResetCode, PushDevice, User
from .authentication import BrowserSessionAuthentication
from .email import EmailDeliveryError, delivery_channel, send_otp_email
from .serializers import (
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PushDeviceDeleteSerializer,
    PushDeviceRegistrationSerializer,
    RegistrationSerializer,
    ResendOTPSerializer,
    UserSerializer,
    VerifyEmailSerializer,
)


OTP_LIFETIME = timedelta(minutes=10)
OTP_MAX_ATTEMPTS = 5


def otp_delivery_channel():
    return delivery_channel()


def issue_email_code(user):
    code = f"{secrets.randbelow(1_000_000):06d}"
    EmailVerification.objects.update_or_create(
        user=user,
        defaults={"code_hash": make_password(code), "expires_at": timezone.now() + OTP_LIFETIME, "attempts": 0},
    )
    send_otp_email(recipient=user.email, code=code, purpose="verification")


class RegisterView(generics.CreateAPIView):
    serializer_class = RegistrationSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "register"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        try:
            issue_email_code(user)
        except EmailDeliveryError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response(
            {
                "verification_required": True,
                "email": user.email,
                "code_delivery": otp_delivery_channel(),
                "detail": "A verification code has been generated for account verification.",
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyEmailView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "verify_email"
    create_token = True

    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user = User.objects.select_for_update().filter(username=serializer.validated_data["username"]).first()
            verification = EmailVerification.objects.select_for_update().filter(user=user).first() if user else None
            if not user or not verification or user.is_active:
                return Response({"detail": "The code is invalid or expired. Request a new code and try again."}, status=status.HTTP_400_BAD_REQUEST)
            if verification.expires_at <= timezone.now():
                return Response({"detail": "This code has expired. Request a new code and use the latest code for this username."}, status=status.HTTP_400_BAD_REQUEST)
            if verification.attempts >= OTP_MAX_ATTEMPTS:
                return Response({"detail": "Too many incorrect attempts. Request a new code and use the latest code for this username."}, status=status.HTTP_400_BAD_REQUEST)
            if not check_password(serializer.validated_data["code"], verification.code_hash):
                verification.attempts += 1
                verification.save(update_fields=["attempts"])
                return Response({"detail": "That code does not match the latest code for this username. Check the backend terminal, then request a new code if needed."}, status=status.HTTP_400_BAD_REQUEST)
            user.is_active = True
            user.email_verified = True
            user.save(update_fields=["is_active", "email_verified"])
            verification.delete()
            token = Token.objects.get_or_create(user=user)[0] if self.create_token else None
        response_data = {"user": UserSerializer(user).data}
        if token:
            response_data["token"] = token.key
        return Response(response_data)


class ResendEmailCodeView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "resend_email"

    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"], is_active=False).first()
        if user:
            try:
                issue_email_code(user)
            except EmailDeliveryError as exc:
                return Response(
                    {"detail": str(exc)},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        return Response({
            "detail": "If this address has a pending account, a new verification code has been sent.",
            "code_delivery": otp_delivery_channel(),
        })


class PasswordResetRequestView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_request"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"], is_active=True, email_verified=True).first()
        if user:
            code = f"{secrets.randbelow(1_000_000):06d}"
            PasswordResetCode.objects.update_or_create(
                user=user,
                defaults={"code_hash": make_password(code), "expires_at": timezone.now() + OTP_LIFETIME, "attempts": 0},
            )
            try:
                send_otp_email(recipient=user.email, code=code, purpose="password_reset")
            except EmailDeliveryError:
                PasswordResetCode.objects.filter(user=user).delete()
                return Response({"detail": "We could not send a reset code right now. Please try again later."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({"detail": "If an active account uses that email, a password reset code has been sent.", "code_delivery": otp_delivery_channel()})


class PasswordResetConfirmView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "password_reset_confirm"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            user = User.objects.select_for_update().filter(email__iexact=data["email"], is_active=True, email_verified=True).first()
            reset = PasswordResetCode.objects.select_for_update().filter(user=user).first() if user else None
            generic_error = {"detail": "The reset code is invalid or expired. Request a new code and try again."}
            if not reset or reset.expires_at <= timezone.now() or reset.attempts >= OTP_MAX_ATTEMPTS:
                return Response(generic_error, status=status.HTTP_400_BAD_REQUEST)
            if not check_password(data["code"], reset.code_hash):
                reset.attempts += 1
                reset.save(update_fields=["attempts"])
                return Response(generic_error, status=status.HTTP_400_BAD_REQUEST)
            user.set_password(data["password"])
            user.save(update_fields=["password"])
            reset.delete()
            Token.objects.filter(user=user).delete()
        return Response({"detail": "Your password has been reset. Please log in with your new password."})


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        token, _ = Token.objects.get_or_create(user=user)
        return Response({"token": token.key, "user": UserSerializer(user).data})


def finish_browser_auth(request, response, user):
    auth_login(request, user, backend=settings.AUTHENTICATION_BACKENDS[0])
    response.data["csrfToken"] = get_token(request)
    response["Cache-Control"] = "no-store"
    return response


class BrowserCsrfView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def get(self, request):
        response = Response({"csrfToken": get_token(request)})
        response["Cache-Control"] = "no-store"
        return response


@method_decorator(csrf_protect, name="dispatch")
class BrowserLoginView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        response = Response({"user": UserSerializer(user).data})
        return finish_browser_auth(request, response, user)


@method_decorator(csrf_protect, name="dispatch")
class BrowserVerifyEmailView(VerifyEmailView):
    create_token = False

    def post(self, request):
        response = super().post(request)
        if response.status_code != status.HTTP_200_OK:
            return response
        user = User.objects.get(pk=response.data["user"]["id"])
        return finish_browser_auth(request, response, user)


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PushDeviceView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = PushDeviceRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        PushDevice.objects.update_or_create(
            token=serializer.validated_data["token"],
            defaults={"user": request.user, "platform": serializer.validated_data["platform"]},
        )
        return Response({"registered": True}, status=status.HTTP_200_OK)

    def delete(self, request):
        serializer = PushDeviceDeleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        PushDevice.objects.filter(user=request.user, token=serializer.validated_data["token"]).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class BrowserLogoutView(LogoutView):
    authentication_classes = [BrowserSessionAuthentication]

    def post(self, request):
        auth_logout(request)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response["Cache-Control"] = "no-store"
        return response


class BrowserProfileView(ProfileView):
    authentication_classes = [BrowserSessionAuthentication]
