from unittest.mock import patch
import requests
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APITestCase
from rest_framework import status
from apps.accounts.models import User
from .models import ChatMessage
from .services import AIUnavailable, generate_reply

class AIServiceTests(SimpleTestCase):
    @override_settings(AI_API_KEY="test-key", AI_BASE_URL="https://provider.invalid/v1", AI_MODEL="test-model")
    @patch("apps.chatbot.services.requests.post")
    def test_provider_quota_error_is_actionable(self, post):
        response = post.return_value
        response.status_code = 429
        response.raise_for_status.side_effect = requests.HTTPError(response=response)
        with self.assertRaises(AIUnavailable) as error:
            generate_reply([{"role": "user", "content": "Hello"}])
        self.assertIn("quota is exhausted", str(error.exception))

class ChatApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="p1", password="SafePass!234")
        self.other = User.objects.create_user(username="p2", password="SafePass!234")
        self.client.force_authenticate(user=self.user)
        self.session = self.client.post("/api/chat/sessions/", {}, format="json").data

    def test_emergency_message_bypasses_llm_and_returns_urgent_guidance(self):
        response = self.client.post(f"/api/chat/sessions/{self.session['id']}/messages/", {"message":"I cannot breathe"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("SEEK EMERGENCY MEDICAL CARE IMMEDIATELY", response.data["message"]["message"])
        self.assertIn("+232 78 684382", response.data["message"]["message"])
        self.assertIn("not an emergency service", response.data["message"]["message"])
        self.assertIn("Do not wait", response.data["message"]["message"])
        self.assertEqual(ChatMessage.objects.filter(session_id=self.session["id"]).count(), 2)

    @patch("apps.chatbot.views.generate_reply", side_effect=AIUnavailable("provider quota exhausted"))
    def test_chat_returns_limited_symptom_guidance_when_live_ai_is_unavailable(self, generate_reply):
        response = self.client.post(
            f"/api/chat/sessions/{self.session['id']}/messages/",
            {"message": "I have a headache"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        answer = response.data["message"]["message"]
        self.assertIn("live AI service is temporarily unavailable", answer)
        self.assertIn("how long", answer)
        self.assertIn("how severe", answer)
        self.assertNotIn("provider quota exhausted", answer)
        self.assertEqual(ChatMessage.objects.filter(session_id=self.session["id"]).count(), 2)
        generate_reply.assert_called_once()

    @patch("apps.chatbot.views.generate_reply")
    def test_emergency_guidance_still_precedes_offline_fallback(self, generate_reply):
        response = self.client.post(
            f"/api/chat/sessions/{self.session['id']}/messages/",
            {"message": "I have severe difficulty breathing"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("SEEK EMERGENCY MEDICAL CARE IMMEDIATELY", response.data["message"]["message"])
        generate_reply.assert_not_called()

    def test_chat_session_is_not_accessible_to_another_patient(self):
        self.client.force_authenticate(user=self.other)
        response = self.client.post(f"/api/chat/sessions/{self.session['id']}/messages/", {"message":"hello"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    @patch("apps.chatbot.views.generate_reply", return_value="A cautious response.")
    def test_chat_sends_only_the_latest_twelve_messages_to_the_ai(self, generate_reply):
        for index in range(14):
            ChatMessage.objects.create(
                session_id=self.session["id"],
                sender=ChatMessage.Sender.USER,
                message=f"Earlier message {index}",
            )

        response = self.client.post(
            f"/api/chat/sessions/{self.session['id']}/messages/",
            {"message": "Latest message"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        history = generate_reply.call_args.args[0]
        self.assertEqual(len(history), 12)
        self.assertEqual(history[-1]["content"], "Latest message")
        self.assertNotIn("Earlier message 0", [item["content"] for item in history])

    def test_non_patient_roles_cannot_create_or_read_chat_sessions(self):
        for role in (User.Role.DOCTOR, User.Role.FACILITY, User.Role.ADMIN):
            with self.subTest(role=role):
                user = User.objects.create_user(username=f"{role}-user", password="SafePass!234", role=role)
                self.client.force_authenticate(user=user)
                self.assertEqual(self.client.get("/api/chat/sessions/").status_code, status.HTTP_403_FORBIDDEN)
                self.assertEqual(self.client.post("/api/chat/sessions/", {}, format="json").status_code, 403)
                self.assertEqual(self.client.post(f"/api/chat/sessions/{self.session['id']}/messages/", {"message": "hello"}, format="json").status_code, 403)
