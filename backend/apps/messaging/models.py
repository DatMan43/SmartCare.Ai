from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver


class Conversation(models.Model):
    patient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="doctor_conversations",
    )
    doctor = models.ForeignKey(
        "doctors.DoctorProfile",
        on_delete=models.CASCADE,
        related_name="patient_conversations",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [
            models.UniqueConstraint(
                fields=("patient", "doctor"),
                name="unique_patient_doctor_conversation",
            ),
        ]

    def __str__(self):
        return f"Conversation: {self.patient} and {self.doctor}"


class Message(models.Model):
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_doctor_messages",
    )
    body = models.TextField(max_length=5000, blank=True)
    audio_file = models.FileField(upload_to="private_voice_notes/", blank=True, null=True)
    image_file = models.FileField(upload_to="private_message_images/", blank=True, null=True)
    video_file = models.FileField(upload_to="private_message_videos/", blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"Message {self.pk} in conversation {self.conversation_id}"


class VoiceCall(models.Model):
    class Kind(models.TextChoices):
        AUDIO = "audio", "Audio"
        VIDEO = "video", "Video"
    class Status(models.TextChoices):
        RINGING = "ringing", "Ringing"
        ACTIVE = "active", "Active"
        DECLINED = "declined", "Declined"
        ENDED = "ended", "Ended"
        MISSED = "missed", "Missed"

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="voice_calls")
    caller = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="outgoing_voice_calls")
    callee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="incoming_voice_calls")
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.AUDIO)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.RINGING)
    created_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=("callee", "status", "created_at"))]


class VoiceCallSignal(models.Model):
    class Kind(models.TextChoices):
        OFFER = "offer", "Offer"
        ANSWER = "answer", "Answer"
        ICE = "ice", "ICE candidate"

    call = models.ForeignKey(VoiceCall, on_delete=models.CASCADE, related_name="signals")
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=8, choices=Kind.choices)
    payload = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        indexes = [models.Index(fields=("call", "id"))]


@receiver(post_delete, sender=Message)
def remove_message_attachments(sender, instance, **kwargs):
    for field_name in ("audio_file", "image_file", "video_file"):
        attachment = getattr(instance, field_name)
        if attachment:
            attachment.delete(save=False)
