from django.db.models import Q
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import DoctorProfile
from .serializers import DoctorSerializer

class DoctorRecommendationView(APIView):
    permission_classes = [AllowAny]
    def get(self, request):
        category = request.query_params.get("symptom_category", "").strip()
        location = request.query_params.get("location", "").strip()
        available_only = request.query_params.get("available", "").lower() in {"1", "true", "yes"}
        qs = DoctorProfile.objects.filter(active=True, verified=True).select_related("user", "facility")
        if category:
            qs = qs.filter(Q(specialization__icontains=category) | Q(specialization__icontains="general"))
        if location:
            qs = qs.filter(user__location__icontains=location)
        if available_only:
            qs = qs.exclude(availability="")
        results = list(qs.order_by("user__last_name", "user__first_name")[:20])
        return Response({"notice": "Directory matches are informational, not a diagnosis or definitive referral. Contact the provider to confirm services and availability.",
            "results": DoctorSerializer(results, many=True).data})
