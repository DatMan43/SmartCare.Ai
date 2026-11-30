from django.conf import settings
from django.db import models

class HealthArticle(models.Model):
    class Category(models.TextChoices):
        MALARIA = "malaria", "Malaria"
        HYPERTENSION = "hypertension", "Hypertension"
        DIABETES = "diabetes", "Diabetes"
        MATERNAL = "maternal", "Maternal health"
        CHILD = "child", "Child health"
        NUTRITION = "nutrition", "Nutrition"
        INFECTIOUS = "infectious", "Infectious diseases"
        PREVENTION = "prevention", "Preventive healthcare"
        OTHER = "other", "Other"
    title = models.CharField(max_length=240)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    content = models.TextField()
    source = models.CharField(max_length=300, blank=True)
    when_to_seek_care = models.TextField(blank=True)
    published = models.BooleanField(default=False)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    class Meta:
        ordering = ["-created_at"]
