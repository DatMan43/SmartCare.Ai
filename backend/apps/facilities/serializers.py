from rest_framework import serializers
from .models import Facility
class FacilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Facility
        fields = ("id", "name", "facility_type", "address", "location", "latitude", "longitude", "phone", "services", "opening_hours", "emergency_available", "verified", "active")

class FacilityAccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Facility
        fields = ("id", "name", "facility_type", "address", "location", "latitude", "longitude", "phone", "services", "opening_hours", "emergency_available", "verified", "active")
        read_only_fields = ("id", "verified", "active")

    def validate(self, attrs):
        latitude = attrs.get("latitude", self.instance.latitude if self.instance else None)
        longitude = attrs.get("longitude", self.instance.longitude if self.instance else None)
        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError({"latitude": "Enter both map coordinates or leave both blank."})
        return attrs

    def update(self, instance, validated_data):
        identity_fields = {"name", "facility_type", "address", "location", "latitude", "longitude"}
        changed_identity = any(getattr(instance, key) != value for key, value in validated_data.items() if key in identity_fields)
        instance = super().update(instance, validated_data)
        if changed_identity:
            instance.verified = False
            instance.save(update_fields=("verified",))
        return instance
