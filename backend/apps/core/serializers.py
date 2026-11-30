from django.contrib.auth.password_validation import validate_password as django_validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.authtoken.models import Token
from apps.accounts.models import User
from apps.appointments.models import Appointment
from apps.doctors.models import DoctorProfile
from apps.facilities.models import Facility
from apps.health_information.models import HealthArticle

class AdminUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8, required=False)

    def validate_password(self, value):
        try:
            django_validate_password(value, self.instance)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        return value
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "role", "phone", "location", "date_of_birth", "gender", "is_active", "password")
        read_only_fields = ("id",)
    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "A temporary password is required for a new account."})
        return attrs
    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)
    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        instance = super().update(instance, validated_data)
        if password:
            instance.set_password(password)
            instance.save(update_fields=["password"])
            Token.objects.filter(user=instance).delete()
        return instance

class AdminDoctorSerializer(serializers.ModelSerializer):
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.filter(role=User.Role.DOCTOR))
    name = serializers.SerializerMethodField()
    email = serializers.EmailField(source="user.email", read_only=True)
    location = serializers.CharField(source="user.location", read_only=True)
    class Meta:
        model = DoctorProfile
        fields = ("id", "user", "name", "email", "specialization", "qualifications", "photo_url", "years_experience", "facility", "location", "availability", "professional_description", "verified", "active")
        read_only_fields = ("id", "name", "email", "location")
    def get_name(self, obj):
        return obj.user.get_full_name() or obj.user.username

class AdminFacilitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Facility
        fields = ("id", "account", "name", "facility_type", "address", "location", "latitude", "longitude", "phone", "services", "opening_hours", "emergency_available", "verified", "active")
        read_only_fields = ("id", "account")

    def validate(self, attrs):
        latitude = attrs.get("latitude", self.instance.latitude if self.instance else None)
        longitude = attrs.get("longitude", self.instance.longitude if self.instance else None)
        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError({"latitude": "Enter both map coordinates or leave both blank."})
        return attrs

class AdminArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model = HealthArticle
        fields = ("id", "title", "category", "content", "source", "when_to_seek_care", "published", "author", "created_at", "updated_at")
        read_only_fields = ("id", "author", "created_at", "updated_at")

class AdminAppointmentSerializer(serializers.ModelSerializer):
    patient_name = serializers.SerializerMethodField()
    doctor_name = serializers.SerializerMethodField()
    appointment_date = serializers.DateField(source="slot.appointment_date", read_only=True)
    start_time = serializers.TimeField(source="slot.start_time", read_only=True)
    class Meta:
        model = Appointment
        fields = ("id", "patient", "patient_name", "doctor_name", "slot", "appointment_date", "start_time", "status", "created_at", "updated_at")
        read_only_fields = fields
    def get_patient_name(self, obj):
        return obj.patient.get_full_name() or obj.patient.username
    def get_doctor_name(self, obj):
        user = obj.slot.doctor.user
        return user.get_full_name() or user.username
