from django.contrib import admin
from django.urls import include, path
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

@api_view(["GET"])
@permission_classes([AllowAny])
def health(_request):
    return Response({"status": "ok", "service": "SmartCare AI API"})

urlpatterns = [path("", health), path("admin/", admin.site.urls), path("api/health/", health), path("api/auth/", include("apps.accounts.urls")),
    path("api/doctors/", include("apps.doctors.urls")), path("api/facilities/", include("apps.facilities.urls")),
    path("api/assessments/", include("apps.symptoms.urls")), path("api/chat/", include("apps.chatbot.urls")),
    path("api/articles/", include("apps.health_information.urls")), path("api/appointments/", include("apps.appointments.urls")),
        path("api/communications/", include("apps.messaging.urls")),
        path("api/", include("apps.core.urls"))]
