from rest_framework.permissions import BasePermission
from apps.accounts.models import User

from apps.core.permissions import IsPatient

class IsDoctor(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == User.Role.DOCTOR)
