from django.urls import path
from .views import DoctorListView, DoctorSelfProfileView
from .recommendations import DoctorRecommendationView
urlpatterns = [path("", DoctorListView.as_view()), path("me/", DoctorSelfProfileView.as_view()), path("recommendations/", DoctorRecommendationView.as_view())]
