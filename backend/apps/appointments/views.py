from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from django.core.exceptions import ObjectDoesNotExist
from django.shortcuts import get_object_or_404
from django.utils import timezone
from apps.accounts.notifications import send_push_notification
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User
from apps.core.models import AuditEvent
from .models import Appointment, AppointmentSlot
from .permissions import IsDoctor
from .serializers import AppointmentSerializer, AppointmentSlotSerializer, SlotCreateSerializer

ACTIVE_STATUSES = (Appointment.Status.PENDING, Appointment.Status.CONFIRMED)

class AppointmentSlotListCreateView(generics.ListCreateAPIView):
    serializer_class = AppointmentSlotSerializer
    def get_permissions(self):
        if self.request.method == "POST":
            return [IsDoctor()]
        return [permissions.AllowAny()]
    def get_queryset(self):
        active_bookings = Appointment.objects.filter(slot_id=OuterRef("pk"), status__in=ACTIVE_STATUSES)
        qs = AppointmentSlot.objects.select_related("doctor__user", "doctor__facility").annotate(booked=Exists(active_bookings))
        if self.request.user.is_authenticated and self.request.user.role == User.Role.DOCTOR and self.request.query_params.get("manage") == "true":
            qs = qs.filter(doctor__user=self.request.user, appointment_date__gte=timezone.localdate())
        else:
            qs = qs.filter(enabled=True, booked=False, appointment_date__gte=timezone.localdate(), doctor__active=True, doctor__verified=True)
        doctor_id = self.request.query_params.get("doctor")
        date = self.request.query_params.get("date")
        if doctor_id:
            qs = qs.filter(doctor_id=doctor_id)
        if date:
            qs = qs.filter(appointment_date=date)
        return qs
    def create(self, request, *args, **kwargs):
        try:
            doctor = request.user.doctor_profile
        except ObjectDoesNotExist:
            return Response({"detail": "A doctor profile is required to publish availability."}, status=status.HTTP_403_FORBIDDEN)
        if not doctor.active or not doctor.verified:
            return Response({"detail": "Only active, verified doctors can publish availability."}, status=status.HTTP_403_FORBIDDEN)
        serializer = SlotCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            slot = serializer.save(doctor=doctor)
        except IntegrityError:
            return Response({"detail": "That date and time already has a slot."}, status=status.HTTP_409_CONFLICT)
        return Response(AppointmentSlotSerializer(slot).data, status=status.HTTP_201_CREATED)

class AppointmentSlotDetailView(APIView):
    permission_classes = [IsDoctor]
    def patch(self, request, slot_id):
        slot = get_object_or_404(AppointmentSlot, pk=slot_id, doctor__user=request.user)
        if not slot.doctor.active or not slot.doctor.verified:
            return Response({"detail": "Only active, verified doctors can manage availability."}, status=status.HTTP_403_FORBIDDEN)
        enabled = request.data.get("enabled")
        if not isinstance(enabled, bool):
            return Response({"detail": "Provide enabled as true or false."}, status=status.HTTP_400_BAD_REQUEST)
        if not enabled and slot.appointments.filter(status__in=ACTIVE_STATUSES).exists():
            return Response({"detail": "This slot has an active appointment and cannot be disabled."}, status=status.HTTP_409_CONFLICT)
        slot.enabled = enabled
        slot.save(update_fields=["enabled"])
        return Response(AppointmentSlotSerializer(slot).data)

class AppointmentListCreateView(generics.ListAPIView):
    serializer_class = AppointmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    def get_queryset(self):
        qs = Appointment.objects.select_related("patient", "slot__doctor__user", "slot__doctor__facility")
        if self.request.user.role == User.Role.PATIENT:
            return qs.filter(patient=self.request.user)
        if self.request.user.role == User.Role.DOCTOR:
            return qs.filter(slot__doctor__user=self.request.user, slot__doctor__active=True, slot__doctor__verified=True)
        return qs.none()

    def list(self, request, *args, **kwargs):
        if request.user.is_authenticated and request.user.role == User.Role.ADMIN:
            AuditEvent.objects.create(actor=request.user, action="view_list", resource="appointments")
        return super().list(request, *args, **kwargs)

    def post(self, request, *args, **kwargs):
        if request.user.role != User.Role.PATIENT:
            return Response({"detail": "Only patient accounts can book appointments."}, status=status.HTTP_403_FORBIDDEN)
        slot_id = request.data.get("slot")
        reason = str(request.data.get("reason", "")).strip()
        if not reason or len(reason) > 2000:
            return Response({"detail": "Provide an appointment reason of 1 to 2000 characters."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            with transaction.atomic():
                slot = AppointmentSlot.objects.select_for_update().select_related("doctor").get(pk=slot_id)
                if not slot.enabled or not slot.doctor.active or not slot.doctor.verified:
                    return Response({"detail": "This availability is no longer bookable."}, status=status.HTTP_409_CONFLICT)
                if slot.appointment_date < timezone.localdate():
                    return Response({"detail": "Appointments must be booked for a future date."}, status=status.HTTP_400_BAD_REQUEST)
                if Appointment.objects.filter(slot=slot, status__in=ACTIVE_STATUSES).exists():
                    return Response({"detail": "This time was just booked. Please choose another slot."}, status=status.HTTP_409_CONFLICT)
                appointment = Appointment.objects.create(patient=request.user, slot=slot, reason=reason)
        except AppointmentSlot.DoesNotExist:
            return Response({"detail": "Appointment slot not found."}, status=status.HTTP_404_NOT_FOUND)
        except IntegrityError:
            return Response({"detail": "This time was just booked. Please choose another slot."}, status=status.HTTP_409_CONFLICT)
        transaction.on_commit(
            lambda: send_push_notification(
                appointment.slot.doctor.user_id,
                title="Appointment request",
                body="A patient has requested an appointment.",
                data={"type": "appointment"},
            )
        )
        return Response(AppointmentSerializer(appointment).data, status=status.HTTP_201_CREATED)

class AppointmentStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    def patch(self, request, appointment_id):
        appointment = get_object_or_404(Appointment.objects.select_related("patient", "slot__doctor__user", "slot__doctor__facility"), pk=appointment_id)
        new_status = request.data.get("status")
        doctor_user = appointment.slot.doctor.user
        if request.user.role == User.Role.PATIENT and appointment.patient_id == request.user.id:
            allowed = {Appointment.Status.PENDING: {Appointment.Status.CANCELLED}, Appointment.Status.CONFIRMED: {Appointment.Status.CANCELLED}}
        elif request.user.role == User.Role.DOCTOR and doctor_user.id == request.user.id:
            if not appointment.slot.doctor.active or not appointment.slot.doctor.verified:
                return Response({"detail": "Only active, verified doctors can manage appointments."}, status=status.HTTP_403_FORBIDDEN)
            allowed = {Appointment.Status.PENDING: {Appointment.Status.CONFIRMED, Appointment.Status.REJECTED}, Appointment.Status.CONFIRMED: {Appointment.Status.CANCELLED, Appointment.Status.COMPLETED}}
        else:
            return Response({"detail": "You may not manage this appointment."}, status=status.HTTP_404_NOT_FOUND)
        if new_status not in allowed.get(appointment.status, set()):
            return Response({"detail": "That appointment status transition is not allowed."}, status=status.HTTP_400_BAD_REQUEST)
        appointment.status = new_status
        appointment.save(update_fields=["status", "updated_at"])
        recipient_id = appointment.patient_id if request.user.id == doctor_user.id else doctor_user.id
        transaction.on_commit(
            lambda: send_push_notification(
                recipient_id,
                title="Appointment updated",
                body="Your appointment status changed in SmartCare.",
                data={"type": "appointment"},
            )
        )
        return Response(AppointmentSerializer(appointment).data)
