from rest_framework import generics, permissions
from .models import HealthArticle
from .serializers import HealthArticleSerializer

class ArticleListView(generics.ListAPIView):
    serializer_class = HealthArticleSerializer
    permission_classes = [permissions.AllowAny]
    def get_queryset(self):
        qs = HealthArticle.objects.filter(published=True)
        category = self.request.query_params.get("category", "").strip()
        search = self.request.query_params.get("search", "").strip()
        if category:
            qs = qs.filter(category=category)
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(title__icontains=search) | Q(content__icontains=search))
        return qs
