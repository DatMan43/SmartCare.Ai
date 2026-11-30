from rest_framework.permissions import BasePermission
from apps.accounts.models import User

class IsAdministrator(BasePermission):
    message = "Administrator access required."
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == User.Role.ADMIN)


class IsPatient(BasePermission):
    message = "Patient access required."
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == User.Role.PATIENT)
