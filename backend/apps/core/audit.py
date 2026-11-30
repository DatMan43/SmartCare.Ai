from django.contrib.admin.models import ADDITION, CHANGE, DELETION, LogEntry
from django.contrib.contenttypes.models import ContentType


def record_admin_action(request, obj, action, message):
    LogEntry.objects.create(
        user=request.user,
        content_type=ContentType.objects.get_for_model(obj, for_concrete_model=False),
        object_id=str(obj.pk),
        object_repr=f"{obj._meta.verbose_name.title()} #{obj.pk}"[:200],
        action_flag=action,
        change_message=message,
    )


def record_admin_add(request, obj):
    record_admin_action(request, obj, ADDITION, "Created through the administrator API.")


def record_admin_change(request, obj):
    record_admin_action(request, obj, CHANGE, "Changed through the administrator API.")


def record_admin_delete(request, obj):
    record_admin_action(request, obj, DELETION, "Deleted through the administrator API.")
