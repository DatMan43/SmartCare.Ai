import logging

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.throttling import ScopedRateThrottle
from apps.core.permissions import IsPatient
from apps.symptoms.safety import DISCLAIMER, EMERGENCY_MESSAGE, detect_emergency
from .models import ChatMessage, ChatSession
from .serializers import ChatSessionSerializer
from .services import AIUnavailable, generate_fallback_reply, generate_reply

logger = logging.getLogger(__name__)

class ChatSessionListView(generics.ListCreateAPIView):
    serializer_class = ChatSessionSerializer
    permission_classes = [IsPatient]
    def get_queryset(self):
        return ChatSession.objects.filter(user=self.request.user).prefetch_related("messages")
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class ChatMessageCreateView(APIView):
    permission_classes = [IsPatient]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "chat"
    def post(self, request, session_id):
        text = str(request.data.get("message", "")).strip()
        if not text or len(text) > 5000:
            return Response({"detail": "Message must contain 1 to 5000 characters."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            session = ChatSession.objects.get(id=session_id, user=request.user)
        except ChatSession.DoesNotExist:
            return Response({"detail": "Chat session not found."}, status=status.HTTP_404_NOT_FOUND)
        ChatMessage.objects.create(session=session, sender=ChatMessage.Sender.USER, message=text)
        if detect_emergency(text):
            answer = EMERGENCY_MESSAGE
        else:
            recent_messages = list(
                session.messages.order_by("-timestamp", "-id")[:12]
            )
            recent_messages.reverse()
            history = [{"role": message.sender, "content": message.message} for message in recent_messages]
            try:
                answer = generate_reply(history)
            except AIUnavailable:
                logger.warning("AI provider unavailable; returning built-in chat guidance.")
                answer = generate_fallback_reply(history)
        assistant = ChatMessage.objects.create(session=session, sender=ChatMessage.Sender.ASSISTANT, message=answer)
        session.save(update_fields=["updated_at"])
        return Response({"message": {"id": assistant.id, "sender": assistant.sender, "message": assistant.message,
            "timestamp": assistant.timestamp, "disclaimer": DISCLAIMER}}, status=status.HTTP_201_CREATED)
