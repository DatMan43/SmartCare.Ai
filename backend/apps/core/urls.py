from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AdminAppointmentViewSet, AdminArticleViewSet, AdminDashboardView, AdminDoctorViewSet, AdminFacilityViewSet, AdminUserViewSet

router = DefaultRouter()
router.register("admin/users", AdminUserViewSet, basename="admin-users")
router.register("admin/doctors", AdminDoctorViewSet, basename="admin-doctors")
router.register("admin/facilities", AdminFacilityViewSet, basename="admin-facilities")
router.register("admin/articles", AdminArticleViewSet, basename="admin-articles")
router.register("admin/appointments", AdminAppointmentViewSet, basename="admin-appointments")
urlpatterns = [path("admin/dashboard/", AdminDashboardView.as_view(), name="admin-dashboard"), path("", include(router.urls))]
