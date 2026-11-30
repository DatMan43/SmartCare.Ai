from django.urls import path
from .views import FacilityAccountView, FacilityListView
urlpatterns = [path("me/", FacilityAccountView.as_view()), path("", FacilityListView.as_view())]
