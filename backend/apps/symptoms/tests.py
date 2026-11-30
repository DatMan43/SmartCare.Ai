from rest_framework.test import APITestCase
from rest_framework import status
from apps.accounts.models import User
from apps.facilities.models import Facility
from .models import SymptomAssessment
from .safety import EMERGENCY_MESSAGE, detect_emergency

class EmergencySafetyTests(APITestCase):
    def test_detects_emergency_phrases_case_insensitively(self):
        self.assertTrue(detect_emergency("I have severe difficulty breathing"))
        self.assertTrue(detect_emergency("CHEST PAIN"))
        self.assertTrue(detect_emergency("I may have taken an overdose"))
        self.assertTrue(detect_emergency("I want to kill myself"))
        self.assertFalse(detect_emergency("mild headache for one hour"))

    def test_assessment_is_saved_and_emergency_takes_priority(self):
        user = User.objects.create_user(username="p1", password="SafePass!234")
        self.client.force_authenticate(user=user)
        response = self.client.post("/api/assessments/", {"symptoms":["chest pain"], "duration":"today", "severity":"moderate"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["emergency"])
        self.assertIn(EMERGENCY_MESSAGE, response.data["analysis"])

    def test_emergency_assessment_only_suggests_verified_emergency_facilities(self):
        user = User.objects.create_user(username="patient", password="SafePass!234", location="Bo")
        Facility.objects.create(name="Bo Emergency Centre", location="Bo", verified=True, emergency_available=True)
        Facility.objects.create(name="Bo Clinic", location="Bo", verified=True, emergency_available=False)
        Facility.objects.create(name="Unverified emergency facility", location="Bo", verified=False, emergency_available=True)
        self.client.force_authenticate(user=user)
        response = self.client.post("/api/assessments/", {"symptoms":["chest pain"], "severity":"severe"}, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual([f["name"] for f in response.data["suggested_facilities"]], ["Bo Emergency Centre"])
        self.assertIn("do not delay", response.data["referral_notice"])

    def test_assessment_history_is_scoped_to_current_patient(self):
        first = User.objects.create_user(username="p1", password="SafePass!234")
        second = User.objects.create_user(username="p2", password="SafePass!234")
        SymptomAssessment.objects.create(user=first, symptoms=["headache"], severity="mild", analysis="private", recommendation="consult")
        self.client.force_authenticate(user=second)
        response = self.client.get("/api/assessments/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, [])

    def test_non_patient_roles_cannot_create_or_read_symptom_records(self):
        for role in (User.Role.DOCTOR, User.Role.FACILITY, User.Role.ADMIN):
            with self.subTest(role=role):
                user = User.objects.create_user(username=f"{role}-user", password="SafePass!234", role=role)
                self.client.force_authenticate(user=user)
                self.assertEqual(self.client.get("/api/assessments/").status_code, 403)
                self.assertEqual(self.client.post("/api/assessments/", {"symptoms": ["headache"], "severity": "mild"}, format="json").status_code, 403)
