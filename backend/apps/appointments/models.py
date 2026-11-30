from django.conf import settings
from django.db import models
from django.db.models import Q

class AppointmentSlot(models.Model):
    doctor = models.ForeignKey("doctors.DoctorProfile", on_delete=models.CASCADE, related_name="appointment_slots")
    appointment_date = models.DateField()
    start_time = models.TimeField()
    enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["appointment_date", "start_time"]
        constraints = [models.UniqueConstraint(fields=("doctor", "appointment_date", "start_time"), name="unique_doctor_appointment_slot")]
    def __str__(self):
        return f"{self.doctor} — {self.appointment_date} {self.start_time}"

class Appointment(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"
        COMPLETED = "completed", "Completed"
    patient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="appointments")
    slot = models.ForeignKey(AppointmentSlot, on_delete=models.PROTECT, related_name="appointments")
    reason = models.CharField(max_length=2000)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    class Meta:
        ordering = ["slot__appointment_date", "slot__start_time"]
        constraints = [models.UniqueConstraint(fields=("slot",), condition=Q(status__in=("pending", "confirmed")), name="one_active_appointment_per_slot")]
    def __str__(self):
        return f"{self.patient} — {self.slot} ({self.status})"
