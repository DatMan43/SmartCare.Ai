from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from apps.accounts.models import User
from apps.doctors.models import DoctorProfile
from .models import Appointment, AppointmentSlot

class AppointmentApiTests(APITestCase):
    def setUp(self):
        self.patient = User.objects.create_user(username="patient1", password="SafePass!234")
        self.other_patient = User.objects.create_user(username="patient2", password="SafePass!234")
        self.doctor_user = User.objects.create_user(username="doctor1", password="SafePass!234", role=User.Role.DOCTOR)
        self.doctor = DoctorProfile.objects.create(user=self.doctor_user, specialization="General practice", verified=True)
        self.slot = AppointmentSlot.objects.create(doctor=self.doctor, appointment_date=timezone.localdate() + timedelta(days=1), start_time="09:00")

    def test_patient_can_book_available_slot(self):
        self.client.force_authenticate(user=self.patient)
        response = self.client.post("/api/appointments/", {"slot": self.slot.id, "reason": "Routine consultation"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], Appointment.Status.PENDING)
        self.assertEqual(response.data["patient"], self.patient.id)

    @patch("apps.appointments.views.send_push_notification")
    def test_booking_and_status_changes_schedule_generic_notifications(self, send_push):
        self.client.force_authenticate(user=self.patient)
        with self.captureOnCommitCallbacks(execute=True):
            created = self.client.post(
                "/api/appointments/",
                {"slot": self.slot.id, "reason": "Private appointment reason"},
                format="json",
            )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        send_push.assert_called_once_with(
            self.doctor_user.id,
            title="Appointment request",
            body="A patient has requested an appointment.",
            data={"type": "appointment"},
        )

        appointment_id = created.data["id"]
        send_push.reset_mock()
        self.client.force_authenticate(user=self.doctor_user)
        with self.captureOnCommitCallbacks(execute=True):
            updated = self.client.patch(
                f"/api/appointments/{appointment_id}/status/",
                {"status": "confirmed"},
                format="json",
            )
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        send_push.assert_called_once_with(
            self.patient.id,
            title="Appointment updated",
            body="Your appointment status changed in SmartCare.",
            data={"type": "appointment"},
        )

    def test_active_appointment_prevents_double_booking(self):
        Appointment.objects.create(patient=self.patient, slot=self.slot, reason="First appointment")
        self.client.force_authenticate(user=self.other_patient)
        response = self.client.post("/api/appointments/", {"slot": self.slot.id, "reason": "Second appointment"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)

    def test_patient_can_cancel_and_release_slot(self):
        appointment = Appointment.objects.create(patient=self.patient, slot=self.slot, reason="Routine consultation")
        self.client.force_authenticate(user=self.patient)
        response = self.client.patch(f"/api/appointments/{appointment.id}/status/", {"status": "cancelled"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Appointment.objects.filter(slot=self.slot, status__in=("pending", "confirmed")).exists())

    def test_doctor_can_confirm_then_complete_own_appointment(self):
        appointment = Appointment.objects.create(patient=self.patient, slot=self.slot, reason="Routine consultation")
        self.client.force_authenticate(user=self.doctor_user)
        confirmed = self.client.patch(f"/api/appointments/{appointment.id}/status/", {"status": "confirmed"}, format="json")
        self.assertEqual(confirmed.status_code, status.HTTP_200_OK)
        completed = self.client.patch(f"/api/appointments/{appointment.id}/status/", {"status": "completed"}, format="json")
        self.assertEqual(completed.status_code, status.HTTP_200_OK)
        self.assertEqual(completed.data["status"], Appointment.Status.COMPLETED)

    def test_patient_cannot_read_another_patients_appointment(self):
        appointment = Appointment.objects.create(patient=self.patient, slot=self.slot, reason="Private reason")
        self.client.force_authenticate(user=self.other_patient)
        response = self.client.get("/api/appointments/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, [])
        denied = self.client.patch(f"/api/appointments/{appointment.id}/status/", {"status": "cancelled"}, format="json")
        self.assertEqual(denied.status_code, status.HTTP_404_NOT_FOUND)

    def test_only_doctor_can_publish_availability(self):
        self.client.force_authenticate(user=self.patient)
        response = self.client.post("/api/appointments/slots/", {"appointment_date": str(timezone.localdate() + timedelta(days=2)), "start_time": "10:00"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_unverified_doctor_cannot_manage_existing_slots_or_appointments(self):
        self.doctor.verified = False
        self.doctor.save(update_fields=["verified"])
        appointment = Appointment.objects.create(patient=self.patient, slot=self.slot, reason="Routine consultation")
        self.client.force_authenticate(user=self.doctor_user)

        self.assertEqual(self.client.get("/api/appointments/").data, [])
        self.assertEqual(self.client.patch(f"/api/appointments/slots/{self.slot.id}/", {"enabled": False}, format="json").status_code, 403)
        self.assertEqual(self.client.patch(f"/api/appointments/{appointment.id}/status/", {"status": "confirmed"}, format="json").status_code, 403)

    def test_admin_appointment_management_excludes_patient_reason_and_general_list(self):
        admin = User.objects.create_superuser(username="admin", password="SafePass!234")
        Appointment.objects.create(patient=self.patient, slot=self.slot, reason="Private health details")
        self.client.force_authenticate(user=admin)

        self.assertEqual(self.client.get("/api/appointments/").data, [])
        response = self.client.get("/api/admin/appointments/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("reason", response.data[0])
