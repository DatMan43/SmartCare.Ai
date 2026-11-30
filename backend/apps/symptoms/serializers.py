from rest_framework import serializers
from apps.facilities.models import Facility
from apps.facilities.serializers import FacilitySerializer
from .models import SymptomAssessment

class SymptomAssessmentSerializer(serializers.ModelSerializer):
    suggested_facilities = serializers.SerializerMethodField()
    referral_notice = serializers.SerializerMethodField()
    class Meta:
        model = SymptomAssessment
        fields = ("id", "symptoms", "duration", "severity", "additional_information", "analysis", "recommendation", "emergency", "suggested_facilities", "referral_notice", "created_at")
        read_only_fields = ("id", "analysis", "recommendation", "emergency", "created_at")
    def get_suggested_facilities(self, obj):
        facilities = Facility.objects.filter(active=True, verified=True)
        if obj.emergency:
            facilities = facilities.filter(emergency_available=True)
        location = (obj.user.location or "").strip()
        if location:
            local = facilities.filter(location__icontains=location)
            if local.exists():
                facilities = local
        return FacilitySerializer(facilities.order_by("name")[:5], many=True).data

    def get_referral_notice(self, obj):
        if obj.emergency:
            return "Emergency care takes priority. Directory entries are informational only; do not delay seeking emergency help while checking listings."
        return "Facility listings are informational, not a definitive referral. Contact the facility to confirm location, services, opening hours, and availability."

    def validate_symptoms(self, value):
        if not isinstance(value, list) or not value or any(not isinstance(item, str) or not item.strip() for item in value):
            raise serializers.ValidationError("Provide at least one symptom as text.")
        if len(value) > 30:
            raise serializers.ValidationError("Please provide no more than 30 symptoms.")
        return [item.strip()[:200] for item in value]
