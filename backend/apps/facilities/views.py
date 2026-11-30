from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User
from .models import Facility
from .serializers import FacilityAccountSerializer, FacilitySerializer

class FacilityAccountView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _facility(self, request):
        if request.user.role != User.Role.FACILITY:
            return None
        try:
            return request.user.managed_facility
        except Facility.DoesNotExist:
            return None

    def get(self, request):
        facility = self._facility(request)
        if not facility:
            return Response({"detail": "Facility account required."}, status=status.HTTP_403_FORBIDDEN)
        return Response(FacilityAccountSerializer(facility).data)

    def patch(self, request):
        facility = self._facility(request)
        if not facility:
            return Response({"detail": "Facility account required."}, status=status.HTTP_403_FORBIDDEN)
        serializer = FacilityAccountSerializer(facility, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

class FacilityListView(generics.ListAPIView):
    serializer_class = FacilitySerializer
    permission_classes = [permissions.AllowAny]
    def get_queryset(self):
        qs = Facility.objects.filter(active=True, verified=True)
        search = self.request.query_params.get("search", "").strip()
        location = self.request.query_params.get("location", "").strip()
        facility_type = self.request.query_params.get("type", "").strip()
        if search:
            qs = qs.filter(Q(name__icontains=search) | Q(facility_type__icontains=search) | Q(address__icontains=search) | Q(location__icontains=search))
        if location:
            qs = qs.filter(location__icontains=location)
        if facility_type:
            qs = qs.filter(facility_type=facility_type)
        return qs.order_by("name")
