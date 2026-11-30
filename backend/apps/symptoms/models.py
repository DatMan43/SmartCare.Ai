from django.conf import settings
from django.db import models

class SymptomAssessment(models.Model):
    class Severity(models.TextChoices):
        MILD = "mild", "Mild"
        MODERATE = "moderate", "Moderate"
        SEVERE = "severe", "Severe"
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="assessments")
    symptoms = models.JSONField(default=list)
    duration = models.CharField(max_length=120, blank=True)
    severity = models.CharField(max_length=12, choices=Severity.choices)
    additional_information = models.TextField(blank=True)
    analysis = models.TextField()
    recommendation = models.TextField()
    emergency = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    class Meta:
        ordering = ["-created_at"]
