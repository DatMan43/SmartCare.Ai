from django.contrib import admin
from apps.accounts.models import User
from .models import DoctorProfile
@admin.register(DoctorProfile)
class DoctorProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "specialization", "facility", "verified", "active")
    list_filter = ("verified", "active", "specialization")
    search_fields = ("user__first_name", "user__last_name", "specialization")
    def save_model(self, request, obj, form, change):
        obj.user.role = User.Role.DOCTOR
        obj.user.save(update_fields=["role"])
        super().save_model(request, obj, form, change)
