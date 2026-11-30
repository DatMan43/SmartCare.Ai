import logging

import requests
from django.conf import settings

from .models import PushDevice

logger = logging.getLogger(__name__)
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


def send_push_notification(user_id, *, title, body, data=None):
    devices = list(PushDevice.objects.filter(user_id=user_id))
    for offset in range(0, len(devices), 100):
        batch = devices[offset : offset + 100]
        messages = [
            {
                "to": device.token,
                "title": title,
                "body": body,
                "data": data or {},
                "sound": "default",
                "channelId": "smartcare-updates",
            }
            for device in batch
        ]
        try:
            response = requests.post(
                EXPO_PUSH_URL,
                json=messages,
                headers={"Accept": "application/json", "Content-Type": "application/json"},
                timeout=getattr(settings, "EXPO_PUSH_TIMEOUT", 5),
            )
            response.raise_for_status()
            payload = response.json()
            if not isinstance(payload, dict):
                logger.warning("Expo push service returned an invalid response.")
                continue
            tickets = payload.get("data")
            if not isinstance(tickets, list):
                logger.warning("Expo push service returned an invalid ticket response.")
                continue
            if len(tickets) != len(batch):
                logger.warning("Expo push service returned an unexpected number of push tickets.")
            for device, ticket in zip(batch, tickets):
                if not isinstance(ticket, dict):
                    logger.warning("Expo push service returned a malformed push ticket.")
                    continue
                if ticket.get("status") == "error":
                    details = ticket.get("details") or {}
                    if not isinstance(details, dict):
                        details = {}
                    if details.get("error") == "DeviceNotRegistered":
                        PushDevice.objects.filter(pk=device.pk, token=device.token).delete()
                    else:
                        logger.warning("Expo push delivery failed: %s", ticket.get("message", "Unknown error"))
        except (requests.RequestException, ValueError):
            logger.exception("Could not deliver SmartCare push notifications.")
