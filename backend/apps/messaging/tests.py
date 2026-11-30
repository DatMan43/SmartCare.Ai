import tempfile
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from apps.accounts.models import User
from apps.doctors.models import DoctorProfile
from .models import Conversation, Message, VoiceCall, VoiceCallSignal


class DirectMessagingTests(APITestCase):
    def setUp(self):
        self.media_root = tempfile.TemporaryDirectory()
        self.addCleanup(self.media_root.cleanup)
        media_override = override_settings(MEDIA_ROOT=self.media_root.name)
        media_override.enable()
        self.addCleanup(media_override.disable)
        self.patient = User.objects.create_user(
            username="patient-one",
            password="SafePass!234",
            role=User.Role.PATIENT,
        )
        self.other_patient = User.objects.create_user(
            username="patient-two",
            password="SafePass!234",
            role=User.Role.PATIENT,
        )
        self.doctor_user = User.objects.create_user(
            username="doctor-one",
            password="SafePass!234",
            role=User.Role.DOCTOR,
        )
        self.other_doctor_user = User.objects.create_user(
            username="doctor-two",
            password="SafePass!234",
            role=User.Role.DOCTOR,
        )
        self.doctor = DoctorProfile.objects.create(
            user=self.doctor_user,
            specialization="General practice",
            verified=True,
            active=True,
        )
        self.other_doctor = DoctorProfile.objects.create(
            user=self.other_doctor_user,
            specialization="General practice",
            verified=True,
            active=True,
        )
        self.conversation = Conversation.objects.create(
            patient=self.patient,
            doctor=self.doctor,
        )

    def test_patient_can_start_and_reuse_conversation_with_verified_doctor(self):
        self.client.force_authenticate(user=self.patient)
        response = self.client.post(
            "/api/communications/conversations/",
            {"doctor": self.other_doctor.id},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["doctor_id"], self.other_doctor.id)
        reused = self.client.post(
            "/api/communications/conversations/",
            {"doctor": self.other_doctor.id},
            format="json",
        )
        self.assertEqual(reused.status_code, status.HTTP_200_OK)
        self.assertEqual(Conversation.objects.filter(patient=self.patient, doctor=self.other_doctor).count(), 1)

    def test_unverified_doctor_cannot_be_contacted(self):
        self.other_doctor.verified = False
        self.other_doctor.save(update_fields=["verified"])
        self.client.force_authenticate(user=self.patient)
        response = self.client.post(
            "/api/communications/conversations/",
            {"doctor": self.other_doctor.id},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Conversation.objects.count(), 1)

    def test_patient_and_assigned_doctor_can_exchange_private_messages(self):
        self.client.force_authenticate(user=self.patient)
        patient_message = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"body": "I would like to ask about an appointment."},
            format="json",
        )
        self.assertEqual(patient_message.status_code, status.HTTP_201_CREATED)
        self.client.force_authenticate(user=self.doctor_user)
        doctor_message = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"body": "Please describe what times are convenient."},
            format="json",
        )
        self.assertEqual(doctor_message.status_code, status.HTTP_201_CREATED)
        self.client.force_authenticate(user=self.patient)
        listing = self.client.get("/api/communications/conversations/")
        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertEqual(len(listing.data), 1)
        self.assertEqual(len(listing.data[0]["messages"]), 2)
        self.assertEqual(listing.data[0]["messages"][1]["sender"], self.doctor_user.id)

    @patch("apps.messaging.views.send_push_notification")
    def test_new_message_schedules_generic_notification_for_other_participant(self, send_push):
        self.client.force_authenticate(user=self.patient)
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                f"/api/communications/conversations/{self.conversation.id}/messages/",
                {"body": "Private symptom details stay in the conversation."},
                format="json",
            )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        send_push.assert_called_once_with(
            self.doctor_user.id,
            title="New SmartCare message",
            body="You have a new message in your care conversation.",
            data={"type": "message", "conversationId": self.conversation.id},
        )

    def test_conversation_list_returns_the_latest_100_messages_in_order(self):
        Message.objects.bulk_create(
            [
                Message(
                    conversation=self.conversation,
                    sender=self.patient,
                    body=f"Message {index}",
                )
                for index in range(105)
            ]
        )
        self.client.force_authenticate(user=self.patient)

        response = self.client.get("/api/communications/conversations/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        messages = response.data[0]["messages"]
        self.assertEqual(len(messages), 100)
        self.assertEqual(messages[0]["body"], "Message 5")
        self.assertEqual(messages[-1]["body"], "Message 104")
        self.assertEqual(response.data[0]["last_message"]["body"], "Message 104")

    def test_message_delivery_and_read_receipts_progress_like_whatsapp(self):
        self.client.force_authenticate(user=self.patient)
        sent = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"body": "Can you confirm my appointment?"},
            format="json",
        )
        self.assertEqual(sent.data["delivery_status"], "sent")

        self.client.force_authenticate(user=self.doctor_user)
        self.client.get("/api/communications/conversations/")

        self.client.force_authenticate(user=self.patient)
        delivered = self.client.get("/api/communications/conversations/")
        self.assertEqual(delivered.data[0]["messages"][0]["delivery_status"], "delivered")

        self.client.force_authenticate(user=self.doctor_user)
        read = self.client.post(f"/api/communications/conversations/{self.conversation.id}/read/", format="json")
        self.assertEqual(read.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.patient)
        after_read = self.client.get("/api/communications/conversations/")
        self.assertEqual(after_read.data[0]["messages"][0]["delivery_status"], "read")

    def test_voice_notes_can_be_sent_and_played_only_by_conversation_participants(self):
        audio = SimpleUploadedFile("note.webm", b"webm audio bytes", content_type="audio/webm")
        self.client.force_authenticate(user=self.patient)
        sent = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"audio": audio},
            format="multipart",
        )
        self.assertEqual(sent.status_code, status.HTTP_201_CREATED)
        self.assertEqual(sent.data["body"], "")
        audio_path = f"/api{sent.data['audio_url']}"
        self.assertTrue(audio_path)

        self.client.force_authenticate(user=self.other_patient)
        self.assertEqual(self.client.get(audio_path).status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.other_doctor_user)
        self.assertEqual(self.client.get(audio_path).status_code, status.HTTP_404_NOT_FOUND)

        self.client.force_authenticate(user=self.doctor_user)
        playback = self.client.get(audio_path)
        self.assertEqual(playback.status_code, status.HTTP_200_OK)
        self.assertEqual(b"".join(playback.streaming_content), b"webm audio bytes")
        self.assertIn("private", playback["Cache-Control"])

        doctor_audio = SimpleUploadedFile("reply.ogg", b"ogg audio bytes", content_type="audio/ogg")
        reply = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"audio": doctor_audio},
            format="multipart",
        )
        self.assertEqual(reply.status_code, status.HTTP_201_CREATED)
        self.client.force_authenticate(user=self.patient)
        self.assertEqual(self.client.get(f"/api{reply.data['audio_url']}").status_code, status.HTTP_200_OK)

    def test_photo_and_video_uploads_are_private_to_conversation_participants(self):
        self.client.force_authenticate(user=self.patient)
        url = f"/api/communications/conversations/{self.conversation.id}/messages/"
        photo = SimpleUploadedFile("photo.jpg", b"jpeg image bytes", content_type="image/jpeg")
        photo_response = self.client.post(url, {"image": photo}, format="multipart")
        self.assertEqual(photo_response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(photo_response.data["image_url"])

        video = SimpleUploadedFile("clip.mp4", b"mp4 video bytes", content_type="video/mp4")
        video_response = self.client.post(url, {"video": video}, format="multipart")
        self.assertEqual(video_response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(video_response.data["video_url"])

        for media_url, expected_bytes in (
            (photo_response.data["image_url"], b"jpeg image bytes"),
            (video_response.data["video_url"], b"mp4 video bytes"),
        ):
            self.client.force_authenticate(user=self.other_patient)
            self.assertEqual(self.client.get(f"/api{media_url}").status_code, status.HTTP_404_NOT_FOUND)
            self.client.force_authenticate(user=self.doctor_user)
            response = self.client.get(f"/api{media_url}")
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(b"".join(response.streaming_content), expected_bytes)
            self.assertIn("private", response["Cache-Control"])

    def test_photo_and_video_reject_unsupported_types_and_oversized_uploads(self):
        self.client.force_authenticate(user=self.patient)
        url = f"/api/communications/conversations/{self.conversation.id}/messages/"
        bad_photo = SimpleUploadedFile("photo.gif", b"not supported", content_type="image/gif")
        bad_video = SimpleUploadedFile("clip.txt", b"not video", content_type="text/plain")
        large_photo = SimpleUploadedFile("large.jpg", b"0" * (5 * 1024 * 1024 + 1), content_type="image/jpeg")
        large_video = SimpleUploadedFile("large.mp4", b"0" * (25 * 1024 * 1024 + 1), content_type="video/mp4")
        for field, file in (("image", bad_photo), ("video", bad_video), ("image", large_photo), ("video", large_video)):
            with self.subTest(field=field, filename=file.name):
                self.assertEqual(self.client.post(url, {field: file}, format="multipart").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Message.objects.count(), 0)

    def test_mobile_recorder_formats_and_generic_audio_mime_are_accepted(self):
        self.client.force_authenticate(user=self.patient)
        url = f"/api/communications/conversations/{self.conversation.id}/messages/"
        for filename, content_type in (("note.3gp", "audio/3gpp"), ("note.aac", "application/octet-stream"), ("note.m4a", "audio/mp4"), ("recording", "audio/mp4")): 
            with self.subTest(filename=filename):
                audio = SimpleUploadedFile(filename, b"mobile audio bytes", content_type=content_type)
                response = self.client.post(url, {"audio": audio}, format="multipart")
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertTrue(response.data["audio_url"])
                if filename == "recording":
                    stored = Message.objects.get(pk=response.data["id"])
                    self.assertTrue(stored.audio_file.name.endswith(".m4a"))

    def test_voice_note_rejects_unsupported_types_and_oversized_uploads(self):
        self.client.force_authenticate(user=self.patient)
        url = f"/api/communications/conversations/{self.conversation.id}/messages/"
        unsupported = SimpleUploadedFile("note.txt", b"not audio", content_type="text/plain")
        self.assertEqual(self.client.post(url, {"audio": unsupported}, format="multipart").status_code, status.HTTP_400_BAD_REQUEST)
        too_large = SimpleUploadedFile("large.webm", b"0" * (5 * 1024 * 1024 + 1), content_type="audio/webm")
        self.assertEqual(self.client.post(url, {"audio": too_large}, format="multipart").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Message.objects.count(), 0)

    def test_other_patient_and_other_doctor_cannot_read_or_send_messages(self):
        self.client.force_authenticate(user=self.other_patient)
        patient_response = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"body": "Private message"},
            format="json",
        )
        self.assertEqual(patient_response.status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.other_doctor_user)
        doctor_response = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"body": "Private message"},
            format="json",
        )
        self.assertEqual(doctor_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(Message.objects.count(), 0)

    def test_only_patients_can_start_conversations(self):
        self.client.force_authenticate(user=self.doctor_user)
        response = self.client.post(
            "/api/communications/conversations/",
            {"doctor": self.other_doctor.id},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_blank_message_is_rejected(self):
        self.client.force_authenticate(user=self.patient)
        response = self.client.post(
            f"/api/communications/conversations/{self.conversation.id}/messages/",
            {"body": "   "},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Message.objects.count(), 0)

    def test_voice_call_signaling_is_private_and_callee_controls_answer(self):
        self.client.force_authenticate(user=self.patient)
        started = self.client.post("/api/communications/calls/", {"conversation": self.conversation.id, "kind": "video"}, format="json")
        self.assertEqual(started.status_code, status.HTTP_201_CREATED)
        self.assertEqual(started.data["kind"], VoiceCall.Kind.VIDEO)
        call_id = started.data["id"]
        offer = {"type": "offer", "sdp": "test-sdp"}
        self.assertEqual(self.client.post(f"/api/communications/calls/{call_id}/signals/", {"kind": "offer", "payload": offer}, format="json").status_code, status.HTTP_201_CREATED)
        self.client.force_authenticate(user=self.other_patient)
        self.assertEqual(self.client.get(f"/api/communications/calls/{call_id}/signals/").status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.doctor_user)
        received = self.client.get(f"/api/communications/calls/{call_id}/signals/")
        self.assertEqual(received.status_code, status.HTTP_200_OK)
        self.assertEqual(received.data["signals"][0]["payload"], offer)
        answered = self.client.post(f"/api/communications/calls/{call_id}/", {"action": "answer"}, format="json")
        self.assertEqual(answered.status_code, status.HTTP_200_OK)
        self.assertEqual(answered.data["status"], VoiceCall.Status.ACTIVE)
        self.assertEqual(VoiceCallSignal.objects.count(), 1)

    def test_voice_call_kind_is_validated(self):
        self.client.force_authenticate(user=self.patient)
        response = self.client.post("/api/communications/calls/", {"conversation": self.conversation.id, "kind": "screen-share"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(VoiceCall.objects.count(), 0)

    def test_ice_server_configuration_requires_authentication_and_never_returns_shared_secret(self):
        from unittest.mock import patch
        self.client.force_authenticate(user=self.patient)
        with patch.dict("os.environ", {"TURN_SERVER_URLS": "turn:relay.example:3478", "TURN_SHARED_SECRET": "server-only-shared-secret"}):
            response = self.client.get("/api/communications/calls/ice-servers/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data[1]["urls"], ["turn:relay.example:3478"])
        self.assertNotIn("server-only-shared-secret", str(response.data))
        self.assertIn(":", response.data[1]["username"])
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get("/api/communications/calls/ice-servers/").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_only_patient_or_assigned_doctor_can_start_call_and_only_callee_can_decline(self):
        self.client.force_authenticate(user=self.other_patient)
        self.assertEqual(self.client.post("/api/communications/calls/", {"conversation": self.conversation.id}, format="json").status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.patient)
        call = self.client.post("/api/communications/calls/", {"conversation": self.conversation.id}, format="json")
        self.client.force_authenticate(user=self.patient)
        self.assertEqual(self.client.post(f"/api/communications/calls/{call.data['id']}/", {"action": "decline"}, format="json").status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.doctor_user)
        self.assertEqual(self.client.post(f"/api/communications/calls/{call.data['id']}/", {"action": "decline"}, format="json").data["status"], VoiceCall.Status.DECLINED)
