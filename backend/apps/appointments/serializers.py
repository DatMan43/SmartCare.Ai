from datetime import datetime
from django.utils import timezone
from rest_framework import serializers
from .models import Appointment, AppointmentSlot

class AppointmentSlotSerializer(serializers.ModelSerializer):
    doctor_name = serializers.SerializerMethodField()
    specialization = serializers.CharField(source="doctor.specialization", read_only=True)
    facility_name = serializers.CharField(source="doctor.facility.name", read_only=True, default="")
    booked = serializers.SerializerMethodField()
    class Meta:
        model = AppointmentSlot
        fields = ("id", "doctor", "doctor_name", "specialization", "facility_name", "appointment_date", "start_time", "enabled", "booked")
        read_only_fields = ("id", "doctor", "enabled", "booked")
    def get_doctor_name(self, obj):
        return obj.doctor.user.get_full_name() or obj.doctor.user.username
    def get_booked(self, obj):
        return obj.appointments.filter(status__in=(Appointment.Status.PENDING, Appointment.Status.CONFIRMED)).exists()

class SlotCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppointmentSlot
        fields = ("appointment_date", "start_time")
    def validate(self, attrs):
        appointment_at = datetime.combine(attrs["appointment_date"], attrs["start_time"])
        appointment_at = timezone.make_aware(appointment_at, timezone.get_current_timezone())
        if appointment_at <= timezone.now():
            raise serializers.ValidationError("Availability must be in the future.")
        return attrs

class AppointmentSerializer(serializers.ModelSerializer):
    doctor_id = serializers.IntegerField(source="slot.doctor_id", read_only=True)
    doctor_name = serializers.SerializerMethodField()
    specialization = serializers.CharField(source="slot.doctor.specialization", read_only=True)
    facility_name = serializers.CharField(source="slot.doctor.facility.name", read_only=True, default="")
    appointment_date = serializers.DateField(source="slot.appointment_date", read_only=True)
    start_time = serializers.TimeField(source="slot.start_time", read_only=True)
    patient_name = serializers.SerializerMethodField()
    class Meta:
        model = Appointment
        fields = ("id", "patient", "patient_name", "doctor_id", "doctor_name", "specialization", "facility_name", "slot", "appointment_date", "start_time", "reason", "status", "created_at", "updated_at")
        read_only_fields = fields
    def get_doctor_name(self, obj):
        user = obj.slot.doctor.user
        return user.get_full_name() or user.username
    def get_patient_name(self, obj):
        return obj.patient.get_full_name() or obj.patient.username
