from django.urls import path
from .views import ChatMessageCreateView, ChatSessionListView
urlpatterns = [path("sessions/", ChatSessionListView.as_view()), path("sessions/<int:session_id>/messages/", ChatMessageCreateView.as_view())]
