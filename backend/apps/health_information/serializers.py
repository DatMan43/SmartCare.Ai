from rest_framework import serializers
from .models import HealthArticle
class HealthArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model = HealthArticle
        fields = ("id", "title", "category", "content", "source", "when_to_seek_care", "created_at", "updated_at")
