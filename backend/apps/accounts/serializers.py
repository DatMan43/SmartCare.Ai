from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from apps.doctors.models import DoctorProfile
from apps.facilities.models import Facility
from .models import User

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "role", "phone", "location", "date_of_birth", "gender")
        read_only_fields = ("id", "role")


class PushDeviceRegistrationSerializer(serializers.Serializer):
    token = serializers.RegexField(r"\A(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]\Z", max_length=255)
    platform = serializers.ChoiceField(choices=("ios", "android"))


class PushDeviceDeleteSerializer(serializers.Serializer):
    token = serializers.RegexField(r"\A(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]\Z", max_length=255)


class RegistrationSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=True)
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=(User.Role.PATIENT, User.Role.DOCTOR, User.Role.FACILITY), default=User.Role.PATIENT)
    specialization = serializers.CharField(required=False, allow_blank=True, max_length=120, write_only=True)
    facility_name = serializers.CharField(required=False, allow_blank=True, max_length=200, write_only=True)
    facility_type = serializers.ChoiceField(choices=(Facility.FacilityType.HOSPITAL, Facility.FacilityType.CLINIC), required=False, write_only=True)
    facility_address = serializers.CharField(required=False, allow_blank=True, max_length=250, write_only=True)
    facility_location = serializers.CharField(required=False, allow_blank=True, max_length=120, write_only=True)
    facility_phone = serializers.CharField(required=False, allow_blank=True, max_length=40, write_only=True)
    facility_latitude = serializers.DecimalField(required=False, allow_null=True, min_value=-90, max_value=90, max_digits=9, decimal_places=6, write_only=True)
    facility_longitude = serializers.DecimalField(required=False, allow_null=True, min_value=-180, max_value=180, max_digits=9, decimal_places=6, write_only=True)
    facility_services = serializers.CharField(required=False, allow_blank=True, write_only=True)
    facility_opening_hours = serializers.CharField(required=False, allow_blank=True, max_length=200, write_only=True)

    class Meta:
        model = User
        fields = ("username", "email", "password", "confirm_password", "first_name", "last_name", "phone", "location", "role", "specialization", "facility_name", "facility_type", "facility_address", "facility_location", "facility_phone", "facility_latitude", "facility_longitude", "facility_services", "facility_opening_hours")

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "The passwords do not match."})
        candidate = User(
            username=attrs.get("username", ""),
            email=attrs.get("email", ""),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error
        if attrs["role"] == User.Role.DOCTOR and not attrs.get("specialization", "").strip():
            raise serializers.ValidationError({"specialization": "Specialization is required for doctor accounts."})
        if attrs["role"] == User.Role.FACILITY:
            if not attrs.get("facility_name", "").strip():
                raise serializers.ValidationError({"facility_name": "Enter the hospital or clinic name."})
            if not attrs.get("facility_type"):
                raise serializers.ValidationError({"facility_type": "Choose hospital or clinic."})
            if not attrs.get("facility_address", "").strip() or not attrs.get("facility_location", "").strip():
                raise serializers.ValidationError({"facility_address": "Enter the facility address and location."})
            if (attrs.get("facility_latitude") is None) != (attrs.get("facility_longitude") is None):
                raise serializers.ValidationError({"facility_latitude": "Enter both map coordinates or leave both blank."})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data.pop("role", User.Role.PATIENT)
        validated_data.pop("confirm_password")
        specialization = validated_data.pop("specialization", "").strip()
        facility_values = {key.removeprefix("facility_"): validated_data.pop(key) for key in tuple(validated_data) if key.startswith("facility_")}
        if "type" in facility_values:
            facility_values["facility_type"] = facility_values.pop("type")
        user = User.objects.create_user(**validated_data, role=role, is_active=False, email_verified=False)
        if role == User.Role.DOCTOR:
            DoctorProfile.objects.create(user=user, specialization=specialization, verified=False)
        elif role == User.Role.FACILITY:
            services = facility_values.pop("services", "")
            facility_values["services"] = [service.strip() for service in services.split(",") if service.strip()]
            Facility.objects.create(account=user, verified=False, active=True, **facility_values)
        return user

class VerifyEmailSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    code = serializers.RegexField(regex=r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit code from your email."})


class ResendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.RegexField(regex=r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit reset code."})
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "The passwords do not match."})
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error
        return attrs


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)
    def validate(self, attrs):
        user = authenticate(username=attrs["username"], password=attrs["password"])
        if not user:
            raise serializers.ValidationError("Invalid username or password.")
        attrs["user"] = user
        return attrs
