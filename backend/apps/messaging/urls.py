from django.urls import path
from .views import ConversationListCreateView, ConversationMessageAudioView, ConversationMessageCreateView, ConversationMessageMediaView, ConversationReadView, VoiceCallDetailView, VoiceCallIceServersView, VoiceCallListCreateView, VoiceCallSignalsView

urlpatterns = [
    path("calls/ice-servers/", VoiceCallIceServersView.as_view(), name="voice-call-ice-servers"),
    path("calls/", VoiceCallListCreateView.as_view(), name="voice-call-list-create"),
    path("calls/<int:call_id>/", VoiceCallDetailView.as_view(), name="voice-call-detail"),
    path("calls/<int:call_id>/signals/", VoiceCallSignalsView.as_view(), name="voice-call-signals"),
    path("conversations/", ConversationListCreateView.as_view(), name="conversation-list-create"),
    path("conversations/<int:conversation_id>/read/", ConversationReadView.as_view(), name="conversation-read"),
    path(
        "conversations/<int:conversation_id>/messages/<int:message_id>/audio/",
        ConversationMessageAudioView.as_view(),
        name="conversation-message-audio",
    ),
    path(
        "conversations/<int:conversation_id>/messages/<int:message_id>/<str:media_type>/",
        ConversationMessageMediaView.as_view(),
        name="conversation-message-media",
    ),
    path(
        "conversations/<int:conversation_id>/messages/",
        ConversationMessageCreateView.as_view(),
        name="conversation-messages",
    ),
]
