from django.urls import path
from .views import AssessmentListCreateView
urlpatterns = [path("", AssessmentListCreateView.as_view())]
