from rest_framework import serializers
from .models import DoctorProfile

class DoctorSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    location = serializers.CharField(source="user.location", read_only=True)
    facility_name = serializers.CharField(source="facility.name", read_only=True, default="")
    class Meta:
        model = DoctorProfile
        fields = ("id", "name", "specialization", "qualifications", "years_experience", "facility", "facility_name", "location", "availability", "professional_description", "verified")
    def get_name(self, obj):
        return obj.user.get_full_name() or obj.user.username


class DoctorSelfProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = DoctorProfile
        fields = ("specialization", "qualifications", "years_experience", "photo_url", "professional_description", "availability")
