from rest_framework import generics, permissions
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import DoctorProfile
from .serializers import DoctorSerializer, DoctorSelfProfileSerializer

class DoctorListView(generics.ListAPIView):
    serializer_class = DoctorSerializer
    permission_classes = [permissions.AllowAny]
    def get_queryset(self):
        qs = DoctorProfile.objects.filter(active=True, verified=True).select_related("user", "facility")
        search = self.request.query_params.get("search", "").strip()
        specialization = self.request.query_params.get("specialization", "").strip()
        location = self.request.query_params.get("location", "").strip()
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(user__first_name__icontains=search) | Q(user__last_name__icontains=search) | Q(specialization__icontains=search) | Q(user__location__icontains=search))
        if specialization:
            qs = qs.filter(specialization__icontains=specialization)
        if location:
            qs = qs.filter(user__location__icontains=location)
        return qs.order_by("user__last_name", "user__first_name")


class DoctorSelfProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_profile(self, request):
        if request.user.role != "doctor" or not request.user.is_active:
            raise NotFound("Doctor profile not found.")
        try:
            return request.user.doctor_profile
        except DoctorProfile.DoesNotExist as exc:
            raise NotFound("Doctor profile is awaiting administrator setup.") from exc

    def get(self, request):
        return Response(DoctorSerializer(self.get_profile(request)).data)

    def patch(self, request):
        profile = self.get_profile(request)
        serializer = DoctorSelfProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(DoctorSerializer(profile).data)
