from rest_framework import status
from rest_framework.test import APITestCase
from apps.accounts.models import User
from apps.facilities.models import Facility
from .models import DoctorProfile

class DoctorDirectoryTests(APITestCase):
    def test_only_verified_active_doctors_are_listed(self):
        verified = User.objects.create_user(username="doctor1", first_name="Musa", password="SafePass!234", location="Bo")
        unverified = User.objects.create_user(username="doctor2", first_name="Kadi", password="SafePass!234", location="Bo")
        DoctorProfile.objects.create(user=verified, specialization="General practice", verified=True)
        DoctorProfile.objects.create(user=unverified, specialization="General practice", verified=False)
        response = self.client.get("/api/doctors/?location=Bo")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["name"], "Musa")

    def test_doctor_can_update_only_editable_professional_fields(self):
        user = User.objects.create_user(username="doctor-edit", password="SafePass!234", role=User.Role.DOCTOR)
        profile = DoctorProfile.objects.create(user=user, specialization="General practice", verified=True)
        self.client.force_authenticate(user=user)

        response = self.client.patch("/api/doctors/me/", {
            "specialization": "Pediatrics",
            "qualifications": "MBBS",
            "verified": False,
            "active": False,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        profile.refresh_from_db()
        self.assertEqual(profile.specialization, "Pediatrics")
        self.assertEqual(profile.qualifications, "MBBS")
        self.assertTrue(profile.verified)
        self.assertTrue(profile.active)

    def test_non_doctor_cannot_read_or_update_doctor_profile(self):
        patient = User.objects.create_user(username="patient", password="SafePass!234", role=User.Role.PATIENT)
        self.client.force_authenticate(user=patient)

        response = self.client.patch("/api/doctors/me/", {"specialization": "Cardiology"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
