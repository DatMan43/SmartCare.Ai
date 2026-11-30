import mimetypes
import json
import base64
import hashlib
import hmac
import os
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Prefetch, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from apps.accounts.notifications import send_push_notification
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from apps.accounts.models import User
from .models import Conversation, Message, VoiceCall, VoiceCallSignal
from .serializers import (
    ConversationSerializer,
    CreateMessageSerializer,
    MessageSerializer,
    StartConversationSerializer,
)


def conversation_queryset(*, include_recent_messages=False):
    queryset = Conversation.objects.select_related(
        "patient", "doctor__user", "doctor__facility"
    )
    if include_recent_messages:
        queryset = queryset.prefetch_related(
            Prefetch(
                "messages",
                queryset=Message.objects.select_related("sender").order_by("-created_at", "-id")[:100],
                to_attr="recent_messages",
            )
        )
    return queryset


class ConversationListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role == User.Role.PATIENT:
            conversations = conversation_queryset(include_recent_messages=True).filter(patient=request.user)
        elif request.user.role == User.Role.DOCTOR:
            conversations = conversation_queryset(include_recent_messages=True).filter(doctor__user=request.user, doctor__active=True, doctor__verified=True)
        else:
            return Response(
                {"detail": "Only patient and doctor accounts can use direct messaging."},
                status=status.HTTP_403_FORBIDDEN,
            )
        Message.objects.filter(
            conversation__in=conversations,
            delivered_at__isnull=True,
        ).exclude(sender=request.user).update(delivered_at=timezone.now())
        return Response(ConversationSerializer(conversations, many=True, context={"request": request}).data)

    def post(self, request):
        if request.user.role != User.Role.PATIENT:
            return Response(
                {"detail": "Only patients can start a conversation with a doctor."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = StartConversationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        doctor = serializer.validated_data["doctor"]
        conversation, created = Conversation.objects.get_or_create(
            patient=request.user,
            doctor=doctor,
        )
        conversation = conversation_queryset(include_recent_messages=True).get(pk=conversation.pk)
        Message.objects.filter(
            conversation=conversation,
            delivered_at__isnull=True,
        ).exclude(sender=request.user).update(delivered_at=timezone.now())
        return Response(
            ConversationSerializer(conversation, context={"request": request}).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ConversationMessageMediaView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    MEDIA_FIELDS = {"audio": "audio_file", "image": "image_file", "video": "video_file"}
    MEDIA_LABELS = {"audio": "Voice note", "image": "Photo", "video": "Video"}

    def get(self, request, conversation_id, message_id, media_type="audio"):
        if media_type not in self.MEDIA_FIELDS:
            return Response({"detail": "Media not found."}, status=status.HTTP_404_NOT_FOUND)
        conversation = get_object_or_404(
            Conversation.objects.select_related("patient", "doctor__user"),
            pk=conversation_id,
        )
        is_patient = request.user.role == User.Role.PATIENT and conversation.patient_id == request.user.id
        is_assigned_doctor = request.user.role == User.Role.DOCTOR and conversation.doctor.user_id == request.user.id
        is_active_verified_doctor = is_assigned_doctor and conversation.doctor.active and conversation.doctor.verified
        if not (is_patient or is_active_verified_doctor):
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        message = get_object_or_404(Message, pk=message_id, conversation=conversation)
        media = getattr(message, self.MEDIA_FIELDS[media_type])
        if not media:
            return Response({"detail": f"{self.MEDIA_LABELS[media_type]} not found."}, status=status.HTTP_404_NOT_FOUND)
        content_type = mimetypes.guess_type(media.name)[0] or "application/octet-stream"
        response = FileResponse(media.open("rb"), content_type=content_type)
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        response["Content-Disposition"] = "inline"
        return response


class ConversationMessageAudioView(ConversationMessageMediaView):
    def get(self, request, conversation_id, message_id):
        return super().get(request, conversation_id, message_id, "audio")


class ConversationMessageCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "messaging"

    def post(self, request, conversation_id):
        conversation = get_object_or_404(
            conversation_queryset(),
            pk=conversation_id,
        )
        is_patient = request.user.role == User.Role.PATIENT and conversation.patient_id == request.user.id
        is_assigned_doctor = (
            request.user.role == User.Role.DOCTOR
            and conversation.doctor.user_id == request.user.id
            and conversation.doctor.active
            and conversation.doctor.verified
        )
        if not (is_patient or is_assigned_doctor):
            return Response(
                {"detail": "Conversation not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not conversation.doctor.active or not conversation.doctor.verified:
            return Response(
                {"detail": "Messaging with this doctor is currently unavailable."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = CreateMessageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = serializer.save(conversation=conversation, sender=request.user)
        conversation.save(update_fields=["updated_at"])
        recipient_id = conversation.doctor.user_id if is_patient else conversation.patient_id
        transaction.on_commit(
            lambda: send_push_notification(
                recipient_id,
                title="New SmartCare message",
                body="You have a new message in your care conversation.",
                data={"type": "message", "conversationId": conversation.id},
            )
        )
        return Response(
            MessageSerializer(message, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class ConversationReadView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "messaging"

    def post(self, request, conversation_id):
        conversation = get_object_or_404(conversation_queryset(), pk=conversation_id)
        is_patient = request.user.role == User.Role.PATIENT and conversation.patient_id == request.user.id
        is_assigned_doctor = request.user.role == User.Role.DOCTOR and conversation.doctor.user_id == request.user.id
        if not (is_patient or is_assigned_doctor):
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        now = timezone.now()
        conversation.messages.exclude(sender_id=request.user.id).filter(read_at__isnull=True).update(delivered_at=now, read_at=now)
        return Response({"detail": "Conversation marked as read."})


def call_for_user(call_id, user):
    return get_object_or_404(
        VoiceCall.objects.select_related("conversation", "caller", "callee"),
        pk=call_id,
    )


class VoiceCallListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "calls"

    def get(self, request):
        expired = VoiceCall.objects.filter(
            status=VoiceCall.Status.RINGING,
            created_at__lt=timezone.now() - timedelta(seconds=60),
        )
        expired_ids = list(expired.values_list("id", flat=True))
        expired.update(status=VoiceCall.Status.MISSED, ended_at=timezone.now())
        VoiceCallSignal.objects.filter(call_id__in=expired_ids).delete()
        calls = VoiceCall.objects.filter(
            Q(caller=request.user) | Q(callee=request.user),
            status__in=(VoiceCall.Status.RINGING, VoiceCall.Status.ACTIVE),
        ).select_related("caller", "callee", "conversation")
        return Response([self.serialize(call, request.user) for call in calls])

    def post(self, request):
        conversation = get_object_or_404(conversation_queryset(), pk=request.data.get("conversation"))
        caller_is_patient = request.user.role == User.Role.PATIENT and conversation.patient_id == request.user.id
        caller_is_doctor = request.user.role == User.Role.DOCTOR and conversation.doctor.user_id == request.user.id
        if not (caller_is_patient or caller_is_doctor):
            return Response({"detail": "Conversation not found."}, status=status.HTTP_404_NOT_FOUND)
        if not conversation.doctor.active or not conversation.doctor.verified:
            return Response({"detail": "Calling this doctor is currently unavailable."}, status=status.HTTP_403_FORBIDDEN)
        call_kind = request.data.get("kind", VoiceCall.Kind.AUDIO)
        if call_kind not in VoiceCall.Kind.values:
            return Response({"detail": "Choose audio or video calling."}, status=status.HTTP_400_BAD_REQUEST)
        expired = VoiceCall.objects.filter(
            status=VoiceCall.Status.RINGING,
            created_at__lt=timezone.now() - timedelta(seconds=60),
        )
        expired_ids = list(expired.values_list("id", flat=True))
        expired.update(status=VoiceCall.Status.MISSED, ended_at=timezone.now())
        VoiceCallSignal.objects.filter(call_id__in=expired_ids).delete()
        callee = conversation.doctor.user if caller_is_patient else conversation.patient
        with transaction.atomic():
            locked_users = list(User.objects.select_for_update().filter(pk__in=sorted((request.user.id, callee.id))).order_by("pk"))
            participant_ids = [user.id for user in locked_users]
            occupied = VoiceCall.objects.filter(
                (Q(caller_id__in=participant_ids) | Q(callee_id__in=participant_ids)),
                status__in=(VoiceCall.Status.RINGING, VoiceCall.Status.ACTIVE),
            ).exists()
            if occupied:
                return Response({"detail": "You or the other person already have a call in progress."}, status=status.HTTP_409_CONFLICT)
            call = VoiceCall.objects.create(conversation=conversation, caller=request.user, callee=callee, kind=call_kind)
        return Response(self.serialize(call, request.user), status=status.HTTP_201_CREATED)

    @staticmethod
    def serialize(call, user):
        peer = call.callee if call.caller_id == user.id else call.caller
        return {
            "id": call.id,
            "conversation": call.conversation_id,
            "status": call.status,
            "kind": call.kind,
            "incoming": call.callee_id == user.id,
            "peer_name": peer.get_full_name() or peer.username,
            "created_at": call.created_at,
            "answered_at": call.answered_at,
        }


class VoiceCallDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "calls"

    def get(self, request, call_id):
        call = call_for_user(call_id, request.user)
        if request.user.id not in (call.caller_id, call.callee_id):
            return Response({"detail": "Call not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(VoiceCallListCreateView.serialize(call, request.user))

    def post(self, request, call_id):
        call = call_for_user(call_id, request.user)
        if request.user.id not in (call.caller_id, call.callee_id):
            return Response({"detail": "Call not found."}, status=status.HTTP_404_NOT_FOUND)
        action = request.data.get("action")
        if action not in ("answer", "decline", "end"):
            return Response({"detail": "Choose answer, decline, or end."}, status=status.HTTP_400_BAD_REQUEST)
        if action in ("answer", "decline") and request.user.id != call.callee_id:
            return Response({"detail": "Only the invited user can answer or decline."}, status=status.HTTP_403_FORBIDDEN)
        if action == "answer" and call.status == VoiceCall.Status.RINGING:
            call.status = VoiceCall.Status.ACTIVE
            call.answered_at = timezone.now()
            call.save(update_fields=("status", "answered_at"))
        elif action == "decline" and call.status == VoiceCall.Status.RINGING:
            call.status = VoiceCall.Status.DECLINED
            call.ended_at = timezone.now()
            call.save(update_fields=("status", "ended_at"))
        elif action == "end" and call.status in (VoiceCall.Status.RINGING, VoiceCall.Status.ACTIVE):
            call.status = VoiceCall.Status.ENDED
            call.ended_at = timezone.now()
            call.save(update_fields=("status", "ended_at"))
        if call.status in (VoiceCall.Status.DECLINED, VoiceCall.Status.ENDED, VoiceCall.Status.MISSED):
            call.signals.all().delete()
        return Response(VoiceCallListCreateView.serialize(call, request.user))


class VoiceCallSignalsView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "calls"

    def _call(self, call_id, user):
        call = call_for_user(call_id, user)
        if user.id not in (call.caller_id, call.callee_id):
            return None
        return call

    def get(self, request, call_id):
        call = self._call(call_id, request.user)
        if call is None:
            return Response({"detail": "Call not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            after = max(0, int(request.query_params.get("after", "0")))
        except ValueError:
            return Response({"detail": "Signal cursor must be a number."}, status=status.HTTP_400_BAD_REQUEST)
        rows = call.signals.filter(id__gt=after).exclude(sender=request.user).order_by("id")[:100]
        return Response({"status": call.status, "signals": [{"id": row.id, "kind": row.kind, "payload": row.payload} for row in rows]})

    def post(self, request, call_id):
        call = self._call(call_id, request.user)
        if call is None:
            return Response({"detail": "Call not found."}, status=status.HTTP_404_NOT_FOUND)
        if call.status not in (VoiceCall.Status.RINGING, VoiceCall.Status.ACTIVE):
            return Response({"detail": "This call is no longer active."}, status=status.HTTP_409_CONFLICT)
        kind = request.data.get("kind")
        payload = request.data.get("payload")
        if kind not in VoiceCallSignal.Kind.values or not isinstance(payload, dict):
            return Response({"detail": "A valid call signal is required."}, status=status.HTTP_400_BAD_REQUEST)
        if len(json.dumps(payload)) > 16000:
            return Response({"detail": "Call signal is too large."}, status=status.HTTP_400_BAD_REQUEST)
        if kind == VoiceCallSignal.Kind.OFFER and request.user.id != call.caller_id:
            return Response({"detail": "Only the caller may send an offer."}, status=status.HTTP_403_FORBIDDEN)
        if kind == VoiceCallSignal.Kind.ANSWER and request.user.id != call.callee_id:
            return Response({"detail": "Only the invited user may send an answer."}, status=status.HTTP_403_FORBIDDEN)
        row = VoiceCallSignal.objects.create(call=call, sender=request.user, kind=kind, payload=payload)
        return Response({"id": row.id}, status=status.HTTP_201_CREATED)


class VoiceCallIceServersView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "calls"

    def get(self, request):
        if os.getenv("SMARTCARE_LOCAL_CALLS", "True" if settings.DEBUG else "False").lower() == "true":
            return Response([])
        servers = [{"urls": "stun:stun.l.google.com:19302"}]
        turn_urls = [url.strip() for url in os.getenv("TURN_SERVER_URLS", "").split(",") if url.strip()]
        shared_secret = os.getenv("TURN_SHARED_SECRET", "")
        if turn_urls and shared_secret:
            expiry = int((timezone.now() + timedelta(hours=1)).timestamp())
            username = f"{expiry}:{request.user.pk}"
            credential = base64.b64encode(
                hmac.new(shared_secret.encode(), username.encode(), hashlib.sha1).digest()
            ).decode()
            servers.append({"urls": turn_urls, "username": username, "credential": credential})
        return Response(servers)
