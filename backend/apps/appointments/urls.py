from django.urls import path
from .views import AppointmentListCreateView, AppointmentSlotDetailView, AppointmentSlotListCreateView, AppointmentStatusView
urlpatterns = [
    path("", AppointmentListCreateView.as_view(), name="appointment-list"),
    path("slots/", AppointmentSlotListCreateView.as_view(), name="appointment-slot-list"),
    path("slots/<int:slot_id>/", AppointmentSlotDetailView.as_view(), name="appointment-slot-detail"),
    path("<int:appointment_id>/status/", AppointmentStatusView.as_view(), name="appointment-status"),
]
