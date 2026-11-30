from rest_framework.test import APITestCase
from apps.accounts.models import User
from .models import Facility

class FacilityDirectoryTests(APITestCase):
    def test_only_verified_facilities_are_public(self):
        Facility.objects.create(name="Verified Clinic", location="Bo", verified=True)
        Facility.objects.create(name="Unverified record", location="Bo", verified=False)
        response = self.client.get("/api/facilities/?location=Bo")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["name"] for item in response.data], ["Verified Clinic"])

    def test_search_matches_hospital_and_clinic_type(self):
        Facility.objects.create(name="Central Care", facility_type="hospital", verified=True)
        Facility.objects.create(name="Family Care", facility_type="clinic", verified=True)
        hospitals = self.client.get("/api/facilities/?search=hospital")
        clinics = self.client.get("/api/facilities/?search=clinic")
        self.assertEqual([item["name"] for item in hospitals.data], ["Central Care"])
        self.assertEqual([item["name"] for item in clinics.data], ["Family Care"])

    def test_facility_account_can_edit_only_its_own_record(self):
        owner = User.objects.create_user(username="facility-owner", password="StrongPass!982", role=User.Role.FACILITY)
        facility = Facility.objects.create(account=owner, name="Old name", facility_type="clinic", address="Old address", location="Bo", verified=True)
        self.client.force_authenticate(owner)
        response = self.client.patch("/api/facilities/me/", {"name": "Updated name", "latitude": "7.9641", "longitude": "-11.7383"}, format="json")
        facility.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(facility.name, "Updated name")
        self.assertFalse(facility.verified)
        self.assertEqual(str(facility.latitude), "7.964100")

    def test_facility_owner_cannot_self_approve_or_publish(self):
        owner = User.objects.create_user(username="pending-owner", password="StrongPass!982", role=User.Role.FACILITY)
        facility = Facility.objects.create(account=owner, name="Pending Clinic", facility_type="clinic", location="Bo")
        self.client.force_authenticate(owner)

        response = self.client.patch("/api/facilities/me/", {"verified": True, "active": True}, format="json")

        facility.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertFalse(facility.verified)
        self.assertTrue(facility.active)
        self.assertEqual(self.client.get("/api/facilities/").data, [])

    def test_patient_cannot_access_facility_management(self):
        patient = User.objects.create_user(username="ordinary-patient", password="StrongPass!982", role=User.Role.PATIENT)
        self.client.force_authenticate(patient)
        response = self.client.get("/api/facilities/me/")
        self.assertEqual(response.status_code, 403)

    def test_facility_rejects_incomplete_coordinate_pair(self):
        owner = User.objects.create_user(username="coordinates-owner", password="StrongPass!982", role=User.Role.FACILITY)
        Facility.objects.create(account=owner, name="Clinic", facility_type="clinic", location="Bo")
        self.client.force_authenticate(owner)
        response = self.client.patch("/api/facilities/me/", {"latitude": "7.9"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_facility_account_is_not_exposed_in_public_directory(self):
        owner = User.objects.create_user(username="hidden-owner", password="StrongPass!982", role=User.Role.FACILITY)
        Facility.objects.create(account=owner, name="Verified Clinic", location="Bo", verified=True, latitude=7.9, longitude=-11.7)
        response = self.client.get("/api/facilities/")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("account", response.data[0])
        self.assertEqual(response.data[0]["latitude"], "7.900000")
