from pathlib import Path

from rest_framework import serializers
from apps.doctors.models import DoctorProfile
from .models import Conversation, Message


class MessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    audio_url = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()
    video_url = serializers.SerializerMethodField()
    delivery_status = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ("id", "sender", "sender_name", "body", "audio_url", "image_url", "video_url", "created_at", "delivery_status")
        read_only_fields = fields

    def get_sender_name(self, obj):
        return obj.sender.get_full_name() or obj.sender.username

    def get_audio_url(self, obj):
        return self._media_url(obj, "audio_file", "audio")

    def get_image_url(self, obj):
        return self._media_url(obj, "image_file", "image")

    def get_video_url(self, obj):
        return self._media_url(obj, "video_file", "video")

    def get_delivery_status(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or obj.sender_id != user.id:
            return "received"
        if obj.read_at:
            return "read"
        if obj.delivered_at:
            return "delivered"
        return "sent"

    def _media_url(self, obj, field_name, media_type):
        if not getattr(obj, field_name):
            return None
        return f"/communications/conversations/{obj.conversation_id}/messages/{obj.id}/{media_type}/"


class ConversationSerializer(serializers.ModelSerializer):
    doctor_id = serializers.IntegerField(read_only=True)
    doctor_name = serializers.SerializerMethodField()
    patient_name = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    messages = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = (
            "id",
            "doctor_id",
            "doctor_name",
            "patient_name",
            "created_at",
            "updated_at",
            "last_message",
            "messages",
        )
        read_only_fields = fields

    def get_doctor_name(self, obj):
        user = obj.doctor.user
        return user.get_full_name() or user.username

    def get_patient_name(self, obj):
        return obj.patient.get_full_name() or obj.patient.username

    def get_last_message(self, obj):
        recent_messages = getattr(obj, "recent_messages", None)
        if recent_messages is not None:
            last = recent_messages[0] if recent_messages else None
        else:
            last = obj.messages.order_by("-created_at", "-id").first()
        return MessageSerializer(last, context=self.context).data if last else None

    def get_messages(self, obj):
        recent_messages = getattr(obj, "recent_messages", None)
        messages = recent_messages if recent_messages is not None else list(
            obj.messages.order_by("-created_at", "-id")[:100]
        )
        messages = list(messages)
        messages.reverse()
        return MessageSerializer(messages, many=True, context=self.context).data


class StartConversationSerializer(serializers.Serializer):
    doctor = serializers.PrimaryKeyRelatedField(
        queryset=DoctorProfile.objects.filter(active=True, verified=True)
    )


class CreateMessageSerializer(serializers.ModelSerializer):
    body = serializers.CharField(required=False, allow_blank=True, max_length=5000)
    audio = serializers.FileField(required=False, write_only=True)
    image = serializers.FileField(required=False, write_only=True)
    video = serializers.FileField(required=False, write_only=True)
    MAX_AUDIO_SIZE = 5 * 1024 * 1024
    MAX_IMAGE_SIZE = 5 * 1024 * 1024
    MAX_VIDEO_SIZE = 25 * 1024 * 1024
    AUDIO_TYPES = {
        ".3gp": {"audio/3gpp", "audio/3gpp2"}, ".aac": {"audio/aac", "audio/x-aac"},
        ".amr": {"audio/amr"}, ".caf": {"audio/x-caf", "audio/caf"},
        ".flac": {"audio/flac", "audio/x-flac"}, ".m4a": {"audio/mp4", "audio/x-m4a"},
        ".mp3": {"audio/mpeg", "audio/mp3"}, ".mp4": {"audio/mp4"},
        ".ogg": {"audio/ogg"}, ".opus": {"audio/opus", "audio/ogg"},
        ".wav": {"audio/wav", "audio/x-wav"}, ".webm": {"audio/webm"},
    }
    IMAGE_TYPES = {
        ".jpg": {"image/jpeg"}, ".jpeg": {"image/jpeg"},
        ".png": {"image/png"}, ".webp": {"image/webp"},
    }
    VIDEO_TYPES = {
        ".3gp": {"video/3gpp", "video/3gpp2"}, ".m4v": {"video/x-m4v", "video/mp4"},
        ".mov": {"video/quicktime"}, ".mp4": {"video/mp4"}, ".webm": {"video/webm"},
    }
    GENERIC_TYPES = {"application/octet-stream", "binary/octet-stream", "application/x-octet-stream"}

    class Meta:
        model = Message
        fields = ("body", "audio", "image", "video")

    def _validate_attachment(self, file, field, allowed_types, size_limit, mime_extensions, label):
        extension = Path(file.name).suffix.lower()
        matching_types = allowed_types.get(extension)
        content_type = (file.content_type or "").split(";")[0].lower()
        if content_type in mime_extensions:
            if matching_types and content_type not in matching_types:
                raise serializers.ValidationError({field: f"The {label} type does not match its filename."})
            if not matching_types:
                extension = mime_extensions[content_type]
                file.name = f"smartcare-{label}{extension}"
        elif content_type in self.GENERIC_TYPES:
            if not matching_types:
                raise serializers.ValidationError({field: f"Choose a supported {label} file."})
        else:
            raise serializers.ValidationError({field: f"Choose a supported {label} file."})
        if file.size > size_limit:
            raise serializers.ValidationError({field: f"{label.capitalize()} files must be {size_limit // (1024 * 1024)} MB or smaller."})

    def validate(self, attrs):
        body = attrs.get("body", "").strip()
        attachments = [(key, attrs.get(key)) for key in ("audio", "image", "video") if attrs.get(key)]
        if not body and not attachments:
            raise serializers.ValidationError("Write a message or attach a voice note, photo, or video.")
        if len(attachments) > 1:
            raise serializers.ValidationError("Attach one media item per message. You can send additional files in separate messages.")
        definitions = {
            "audio": (self.AUDIO_TYPES, self.MAX_AUDIO_SIZE, {
                "audio/aac": ".aac", "audio/3gpp": ".3gp", "audio/3gpp2": ".3gp",
                "audio/amr": ".amr", "audio/caf": ".caf", "audio/x-caf": ".caf",
                "audio/flac": ".flac", "audio/x-flac": ".flac", "audio/mp4": ".m4a",
                "audio/x-m4a": ".m4a", "audio/mpeg": ".mp3", "audio/mp3": ".mp3",
                "audio/ogg": ".ogg", "audio/opus": ".opus", "audio/wav": ".wav",
                "audio/x-wav": ".wav", "audio/webm": ".webm",
            }, "audio"),
            "image": (self.IMAGE_TYPES, self.MAX_IMAGE_SIZE, {
                "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp",
            }, "photo"),
            "video": (self.VIDEO_TYPES, self.MAX_VIDEO_SIZE, {
                "video/3gpp": ".3gp", "video/3gpp2": ".3gp", "video/x-m4v": ".m4v",
                "video/quicktime": ".mov", "video/mp4": ".mp4", "video/webm": ".webm",
            }, "video"),
        }
        for field, file in attachments:
            allowed_types, size_limit, mime_extensions, label = definitions[field]
            self._validate_attachment(file, field, allowed_types, size_limit, mime_extensions, label)
        attrs["body"] = body
        return attrs

    def create(self, validated_data):
        audio = validated_data.pop("audio", None)
        image = validated_data.pop("image", None)
        video = validated_data.pop("video", None)
        return Message.objects.create(audio_file=audio, image_file=image, video_file=video, **validated_data)
