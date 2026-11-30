from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework.authtoken.models import Token
from django.contrib import admin
from django.contrib.admin.models import CHANGE, LogEntry
from apps.accounts.models import User
from apps.facilities.models import Facility
from apps.health_information.models import HealthArticle
from apps.doctors.models import DoctorProfile
from apps.core.models import AuditEvent

class AdminDashboardTests(APITestCase):
    def test_admin_appointment_reads_are_audited_without_recording_patient_data(self):
        from datetime import timedelta
        from django.utils import timezone
        from apps.appointments.models import Appointment, AppointmentSlot

        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        patient = User.objects.create_user(username="patient", password="SafePass!234")
        doctor_user = User.objects.create_user(username="doctor", password="SafePass!234", role=User.Role.DOCTOR)
        doctor = DoctorProfile.objects.create(user=doctor_user, specialization="General practice", verified=True)
        slot = AppointmentSlot.objects.create(doctor=doctor, appointment_date=timezone.localdate() + timedelta(days=1), start_time="09:00")
        appointment = Appointment.objects.create(patient=patient, slot=slot, reason="Private details")
        self.client.force_authenticate(user=admin)

        listing = self.client.get("/api/admin/appointments/")
        detail = self.client.get(f"/api/admin/appointments/{appointment.pk}/")

        self.assertEqual(listing.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertNotIn("reason", listing.data[0])
        self.assertEqual(list(AuditEvent.objects.values_list("action", "resource", "object_id")), [
            ("view_record", "admin_appointment", str(appointment.pk)),
            ("view_list", "admin_appointments", ""),
        ])
        self.assertFalse(AuditEvent.objects.filter(resource__contains="Private details").exists())

    def test_django_admin_does_not_list_private_health_or_conversation_content(self):
        from apps.appointments.models import Appointment
        from apps.chatbot.models import ChatMessage, ChatSession
        from apps.messaging.models import Conversation, Message, VoiceCall, VoiceCallSignal
        from apps.symptoms.models import SymptomAssessment

        for model in (Appointment, ChatMessage, ChatSession, Conversation, Message, SymptomAssessment, VoiceCall, VoiceCallSignal):
            with self.subTest(model=model.__name__):
                self.assertFalse(admin.site.is_registered(model))

    def test_dashboard_is_forbidden_to_patient(self):
        patient = User.objects.create_user(username="patient", password="SafePass!234")
        self.client.force_authenticate(user=patient)
        response = self.client.get("/api/admin/dashboard/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_dashboard_returns_statistics_to_admin(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        self.client.force_authenticate(user=admin)
        response = self.client.get("/api/admin/dashboard/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("pending_appointments", response.data)
        self.assertIn("chat_sessions", response.data)

    def test_admin_can_manage_facilities_and_articles(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        self.client.force_authenticate(user=admin)
        facility = self.client.post("/api/admin/facilities/", {"name":"Bo Community Clinic", "facility_type":"clinic", "location":"Bo", "services":["Outpatient"], "verified":False}, format="json")
        self.assertEqual(facility.status_code, status.HTTP_201_CREATED)
        verified = self.client.patch(f"/api/admin/facilities/{facility.data['id']}/", {"verified":True}, format="json")
        self.assertTrue(verified.data["verified"])
        article = self.client.post("/api/admin/articles/", {"title":"Health guide", "category":"prevention", "content":"Reviewed information.", "source":"Public health source", "when_to_seek_care":"Contact a professional if concerned."}, format="json")
        self.assertEqual(article.status_code, status.HTTP_201_CREATED)
        published = self.client.patch(f"/api/admin/articles/{article.data['id']}/", {"published":True}, format="json")
        self.assertTrue(published.data["published"])

    def test_admin_can_review_facility_account_save_its_map_pin_and_publish_listing(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        owner = User.objects.create_user(username="facility-owner", password="SafePass!234", role=User.Role.FACILITY)
        facility = Facility.objects.create(
            account=owner,
            name="Community Care Clinic",
            facility_type="clinic",
            location="Freetown",
            address="12 Main Street",
            verified=False,
            active=True,
        )
        self.client.force_authenticate(user=admin)

        pending = self.client.get("/api/admin/facilities/")

        self.assertEqual(pending.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in pending.data], [facility.id])
        self.assertFalse(pending.data[0]["verified"])

        coordinates = self.client.patch(
            f"/api/admin/facilities/{facility.id}/",
            {"latitude": "8.484000", "longitude": "-13.229900"},
            format="json",
        )
        self.assertEqual(coordinates.status_code, status.HTTP_200_OK)
        self.assertEqual(coordinates.data["latitude"], "8.484000")
        self.assertEqual(coordinates.data["longitude"], "-13.229900")

        approved = self.client.patch(
            f"/api/admin/facilities/{facility.id}/",
            {"verified": True},
            format="json",
        )
        self.assertTrue(approved.data["verified"])
        audit_entry = LogEntry.objects.filter(
            user=admin,
            object_id=str(facility.id),
            action_flag=CHANGE,
            content_type__model="facility",
        ).latest("action_time")
        self.assertEqual(audit_entry.object_repr, f"Facility #{facility.id}")
        self.assertNotIn("address", audit_entry.change_message)
        public_listing = self.client.get("/api/facilities/?search=Community%20Care")
        self.assertEqual(public_listing.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in public_listing.data], [facility.id])

    def test_admin_can_create_doctor_account_and_profile(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        self.client.force_authenticate(user=admin)
        account = self.client.post("/api/admin/users/", {"username":"doctor", "password":"DoctorPass!234", "first_name":"Musa", "role":"doctor"}, format="json")
        self.assertEqual(account.status_code, status.HTTP_201_CREATED)
        doctor = self.client.post("/api/admin/doctors/", {"user":account.data["id"], "specialization":"General practice", "verified":False}, format="json")
        self.assertEqual(doctor.status_code, status.HTTP_201_CREATED)
        self.assertEqual(doctor.data["name"], "Musa")
        self.assertEqual(DoctorProfile.objects.count(), 1)
        pending = self.client.get("/api/doctors/?search=Musa")
        self.assertEqual(pending.data, [])
        verified = self.client.patch(f"/api/admin/doctors/{doctor.data['id']}/", {"verified": True}, format="json")
        self.assertTrue(verified.data["verified"])
        listed = self.client.get("/api/doctors/?search=Musa")
        self.assertEqual(len(listed.data), 1)

    def test_admin_can_reset_user_password_securely(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        doctor = User.objects.create_user(username="doctor", password="OldPass!123")
        self.client.force_authenticate(user=admin)

        response = self.client.patch(f"/api/admin/users/{doctor.pk}/", {"password": "NewSafePass!456"}, format="json")

        doctor.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(doctor.check_password("NewSafePass!456"))
        self.assertNotIn("password", response.data)

    def test_admin_password_change_invalidates_existing_auth_tokens(self):
        admin = User.objects.create_superuser(username="admin", password="AdminPass!234")
        patient = User.objects.create_user(username="patient", password="OldPass!123")
        old_token = Token.objects.create(user=patient)
        self.client.force_authenticate(user=admin)

        response = self.client.patch(
            f"/api/admin/users/{patient.pk}/",
            {"password": "NewSafePass!456"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Token.objects.filter(pk=old_token.pk).exists())
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {old_token.key}")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_admin_password_reset_rejects_common_password(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        patient = User.objects.create_user(username="patient", password="OldPass!123")
        self.client.force_authenticate(user=admin)

        response = self.client.patch(f"/api/admin/users/{patient.pk}/", {"password": "password"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        patient.refresh_from_db()
        self.assertTrue(patient.check_password("OldPass!123"))

    def test_admin_can_delete_a_user(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        patient = User.objects.create_user(username="remove-me", password="SafePass!234")
        self.client.force_authenticate(user=admin)

        response = self.client.delete(f"/api/admin/users/{patient.pk}/")

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(User.objects.filter(pk=patient.pk).exists())

    def test_admin_cannot_delete_self_or_last_active_admin(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        self.client.force_authenticate(user=admin)
        self_response = self.client.delete(f"/api/admin/users/{admin.pk}/")
        self.assertEqual(self_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(User.objects.filter(pk=admin.pk).exists())

        staff = User.objects.create_user(username="staff", password="SafePass!234", is_staff=True)
        self.client.force_authenticate(user=staff)
        only_admin_response = self.client.delete(f"/api/admin/users/{admin.pk}/")
        self.assertEqual(only_admin_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(User.objects.filter(pk=admin.pk).exists())
        self.assertTrue(User.objects.filter(pk=staff.pk).exists())

    def test_admin_cannot_disable_or_demote_last_active_admin(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        self.client.force_authenticate(user=admin)

        disable = self.client.patch(f"/api/admin/users/{admin.pk}/", {"is_active": False}, format="json")
        demote = self.client.patch(f"/api/admin/users/{admin.pk}/", {"role": User.Role.PATIENT}, format="json")

        self.assertEqual(disable.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(demote.status_code, status.HTTP_400_BAD_REQUEST)
        admin.refresh_from_db()
        self.assertTrue(admin.is_active)
        self.assertEqual(admin.role, User.Role.ADMIN)

    def test_admin_management_api_is_denied_to_patients(self):
        patient = User.objects.create_user(username="patient", password="SafePass!234")
        self.client.force_authenticate(user=patient)
        for path in ("/api/admin/users/", "/api/admin/doctors/", "/api/admin/facilities/", "/api/admin/articles/", "/api/admin/appointments/"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, status.HTTP_403_FORBIDDEN)
