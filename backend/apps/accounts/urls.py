from django.urls import path
from .views import BrowserCsrfView, BrowserLoginView, BrowserLogoutView, BrowserProfileView, BrowserVerifyEmailView, LoginView, LogoutView, PasswordResetConfirmView, PasswordResetRequestView, ProfileView, PushDeviceView, RegisterView, ResendEmailCodeView, VerifyEmailView
urlpatterns = [
    path("browser/csrf/", BrowserCsrfView.as_view()),
    path("browser/login/", BrowserLoginView.as_view()),
    path("browser/verify-email/", BrowserVerifyEmailView.as_view()),
    path("browser/logout/", BrowserLogoutView.as_view()),
    path("browser/me/", BrowserProfileView.as_view()),
    path("register/", RegisterView.as_view()),
    path("verify-email/", VerifyEmailView.as_view()),
    path("resend-email-code/", ResendEmailCodeView.as_view()),
    path("password-reset/request/", PasswordResetRequestView.as_view()),
    path("password-reset/confirm/", PasswordResetConfirmView.as_view()),
    path("login/", LoginView.as_view()),
    path("logout/", LogoutView.as_view()),
    path("me/", ProfileView.as_view()),
    path("push-device/", PushDeviceView.as_view()),
]
