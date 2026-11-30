from django.contrib import admin
from .models import HealthArticle
@admin.register(HealthArticle)
class HealthArticleAdmin(admin.ModelAdmin):
    list_display = ("title", "category", "published", "updated_at")
    list_filter = ("category", "published")
    search_fields = ("title", "content")
