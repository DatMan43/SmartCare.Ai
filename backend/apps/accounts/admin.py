from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("SmartCare profile", {"fields": ("role", "phone", "location", "date_of_birth", "gender", "email_verified")}),)
    list_display = ("username", "email", "first_name", "last_name", "role", "email_verified", "is_active")
    list_filter = ("role", "email_verified", "is_active")
