from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q

class Facility(models.Model):
    class FacilityType(models.TextChoices):
        HOSPITAL = "hospital", "Hospital"
        CLINIC = "clinic", "Clinic"
        HEALTH_CENTRE = "health_centre", "Health centre"
        OTHER = "other", "Other"
    name = models.CharField(max_length=200)
    account = models.OneToOneField(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="managed_facility")
    facility_type = models.CharField(max_length=20, choices=FacilityType.choices, default=FacilityType.OTHER)
    address = models.CharField(max_length=250, blank=True)
    location = models.CharField(max_length=120, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True, validators=[MinValueValidator(-90), MaxValueValidator(90)])
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True, validators=[MinValueValidator(-180), MaxValueValidator(180)])
    phone = models.CharField(max_length=40, blank=True)
    services = models.JSONField(default=list, blank=True)
    opening_hours = models.CharField(max_length=200, blank=True)
    emergency_available = models.BooleanField(default=False)
    verified = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    class Meta:
        constraints = [models.CheckConstraint(condition=(Q(latitude__isnull=True, longitude__isnull=True) | Q(latitude__isnull=False, longitude__isnull=False)), name="facility_coordinates_pair")]
    def __str__(self):
        return self.name
