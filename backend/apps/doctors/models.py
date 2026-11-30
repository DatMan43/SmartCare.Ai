from django.conf import settings
from django.db import models

class DoctorProfile(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="doctor_profile")
    specialization = models.CharField(max_length=120)
    qualifications = models.TextField(blank=True)
    photo_url = models.URLField(blank=True)
    years_experience = models.PositiveSmallIntegerField(default=0)
    facility = models.ForeignKey("facilities.Facility", null=True, blank=True, on_delete=models.SET_NULL, related_name="doctors")
    professional_description = models.TextField(blank=True)
    availability = models.CharField(max_length=200, blank=True)
    verified = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    def __str__(self):
        return f"{self.user.get_full_name()} — {self.specialization}"
