from django.contrib import admin
from .models import AppointmentSlot

@admin.register(AppointmentSlot)
class AppointmentSlotAdmin(admin.ModelAdmin):
    list_display = ("doctor", "appointment_date", "start_time", "enabled")
    list_filter = ("enabled", "appointment_date")
    search_fields = ("doctor__user__first_name", "doctor__user__last_name")
