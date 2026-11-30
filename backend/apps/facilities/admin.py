from django.contrib import admin
from .models import Facility
@admin.register(Facility)
class FacilityAdmin(admin.ModelAdmin):
    list_display = ("name", "facility_type", "location", "verified", "active", "emergency_available")
    list_filter = ("facility_type", "verified", "active", "emergency_available")
    search_fields = ("name", "location", "address")
