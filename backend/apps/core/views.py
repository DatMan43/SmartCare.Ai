from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User
from apps.appointments.models import Appointment
from .models import AuditEvent
from apps.chatbot.models import ChatSession
from apps.doctors.models import DoctorProfile
from apps.facilities.models import Facility
from apps.health_information.models import HealthArticle
from apps.symptoms.models import SymptomAssessment
from .audit import record_admin_add, record_admin_change, record_admin_delete
from .permissions import IsAdministrator
from .serializers import AdminAppointmentSerializer, AdminArticleSerializer, AdminDoctorSerializer, AdminFacilitySerializer, AdminUserSerializer

class AdminDashboardView(APIView):
    permission_classes = [IsAdministrator]
    def get(self, request):
        return Response({
            "total_users": User.objects.count(),
            "total_patients": User.objects.filter(role=User.Role.PATIENT).count(),
            "total_doctors": DoctorProfile.objects.count(),
            "verified_doctors": DoctorProfile.objects.filter(verified=True, active=True).count(),
            "total_facilities": Facility.objects.count(),
            "verified_facilities": Facility.objects.filter(verified=True, active=True).count(),
            "pending_facilities": Facility.objects.filter(verified=False, active=True).count(),
            "total_appointments": Appointment.objects.count(),
            "pending_appointments": Appointment.objects.filter(status=Appointment.Status.PENDING).count(),
            "completed_appointments": Appointment.objects.filter(status=Appointment.Status.COMPLETED).count(),
            "symptom_assessments": SymptomAssessment.objects.count(),
            "chat_sessions": ChatSession.objects.count(),
        })

class AdminUserViewSet(viewsets.ModelViewSet):
    serializer_class = AdminUserSerializer
    permission_classes = [IsAdministrator]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        if user.pk == request.user.pk:
            return Response({"detail": "You cannot delete the account you are currently using."}, status=status.HTTP_400_BAD_REQUEST)
        if user.role == User.Role.ADMIN and user.is_active:
            active_admins = User.objects.filter(role=User.Role.ADMIN, is_active=True).count()
            if active_admins <= 1:
                return Response({"detail": "The last active administrator cannot be deleted."}, status=status.HTTP_409_CONFLICT)
        record_admin_delete(request, user)
        return super().destroy(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        user = self.get_object()
        requested_role = request.data.get("role", user.role)
        requested_active = request.data.get("is_active", user.is_active)
        removing_admin_access = user.role == User.Role.ADMIN and user.is_active and (
            requested_role != User.Role.ADMIN or requested_active is False or requested_active == "false"
        )
        if user.pk == request.user.pk and (requested_role != user.role or requested_active is False or requested_active == "false"):
            return Response({"detail": "You cannot remove administrator access from your own account."}, status=status.HTTP_400_BAD_REQUEST)
        if removing_admin_access and User.objects.filter(role=User.Role.ADMIN, is_active=True).count() <= 1:
            return Response({"detail": "The last active administrator cannot be disabled or changed to another role."}, status=status.HTTP_409_CONFLICT)
        return super().partial_update(request, *args, **kwargs)

    def perform_create(self, serializer):
        user = serializer.save()
        record_admin_add(self.request, user)

    def perform_update(self, serializer):
        user = serializer.save()
        record_admin_change(self.request, user)

    def get_queryset(self):
        qs = User.objects.all().order_by("username")
        role = self.request.query_params.get("role", "")
        search = self.request.query_params.get("search", "").strip()
        if role:
            qs = qs.filter(role=role)
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(username__icontains=search) | Q(email__icontains=search) | Q(first_name__icontains=search) | Q(last_name__icontains=search))
        return qs

class AdminDoctorViewSet(viewsets.ModelViewSet):
    serializer_class = AdminDoctorSerializer
    permission_classes = [IsAdministrator]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    def perform_create(self, serializer):
        doctor = serializer.save()
        record_admin_add(self.request, doctor)
    def perform_update(self, serializer):
        doctor = serializer.save()
        record_admin_change(self.request, doctor)
    def perform_destroy(self, instance):
        record_admin_delete(self.request, instance)
        instance.delete()
    def get_queryset(self):
        qs = DoctorProfile.objects.select_related("user", "facility").order_by("user__last_name", "user__first_name")
        search = self.request.query_params.get("search", "").strip()
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(user__username__icontains=search) | Q(user__first_name__icontains=search) | Q(user__last_name__icontains=search) | Q(specialization__icontains=search))
        return qs

class AdminFacilityViewSet(viewsets.ModelViewSet):
    serializer_class = AdminFacilitySerializer
    permission_classes = [IsAdministrator]
    queryset = Facility.objects.all().order_by("name")
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    def perform_create(self, serializer):
        facility = serializer.save()
        record_admin_add(self.request, facility)
    def perform_update(self, serializer):
        facility = serializer.save()
        record_admin_change(self.request, facility)
    def perform_destroy(self, instance):
        record_admin_delete(self.request, instance)
        instance.delete()
    def get_queryset(self):
        qs = super().get_queryset()
        search = self.request.query_params.get("search", "").strip()
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(name__icontains=search) | Q(location__icontains=search) | Q(address__icontains=search))
        return qs

class AdminArticleViewSet(viewsets.ModelViewSet):
    serializer_class = AdminArticleSerializer
    permission_classes = [IsAdministrator]
    queryset = HealthArticle.objects.all()
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    def get_queryset(self):
        qs = super().get_queryset()
        category = self.request.query_params.get("category", "")
        search = self.request.query_params.get("search", "").strip()
        if category:
            qs = qs.filter(category=category)
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(title__icontains=search) | Q(content__icontains=search))
        return qs
    def perform_create(self, serializer):
        article = serializer.save(author=self.request.user)
        record_admin_add(self.request, article)
    def perform_update(self, serializer):
        article = serializer.save()
        record_admin_change(self.request, article)
    def perform_destroy(self, instance):
        record_admin_delete(self.request, instance)
        instance.delete()

class AdminAppointmentViewSet(viewsets.ModelViewSet):
    serializer_class = AdminAppointmentSerializer
    permission_classes = [IsAdministrator]
    queryset = Appointment.objects.select_related("patient", "slot__doctor__user").all()
    http_method_names = ["get", "patch", "head", "options"]
    def list(self, request, *args, **kwargs):
        AuditEvent.objects.create(actor=request.user, action="view_list", resource="admin_appointments")
        return super().list(request, *args, **kwargs)
    def retrieve(self, request, *args, **kwargs):
        AuditEvent.objects.create(actor=request.user, action="view_record", resource="admin_appointment", object_id=str(kwargs.get("pk", ""))[:64])
        return super().retrieve(request, *args, **kwargs)
    def get_queryset(self):
        qs = super().get_queryset()
        appointment_status = self.request.query_params.get("status", "")
        if appointment_status:
            qs = qs.filter(status=appointment_status)
        return qs
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)
    def perform_update(self, serializer):
        appointment = serializer.save()
        record_admin_change(self.request, appointment)
