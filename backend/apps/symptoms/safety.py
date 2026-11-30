EMERGENCY_TERMS = (
    "difficulty breathing", "can't breathe", "cannot breathe", "shortness of breath",
    "chest pain", "unconscious", "loss of consciousness", "passed out", "fainting", "severe bleeding", "bleeding heavily", "heavy bleeding",
    "face drooping", "one-sided weakness", "slurred speech", "stroke", "severe allergic reaction",
    "anaphylaxis", "seizure", "convulsion", "serious trauma", "overdose", "poisoning",
    "severe burn", "blue lips", "not breathing", "cannot wake", "won't wake",
    "heavy bleeding while pregnant", "suicidal", "kill myself", "want to die",
)
EMERGENCY_MESSAGE = "SEEK EMERGENCY MEDICAL CARE IMMEDIATELY. These symptoms may be urgent. Contact local emergency services if available or go to the nearest appropriate healthcare facility now. Do not wait for an online response or directory listing before seeking care. You may also WhatsApp +232 78 684382 for non-emergency support, but this contact is not an emergency service and may not respond immediately; do not delay seeking care."
DISCLAIMER = "This information is for preliminary guidance and does not constitute a medical diagnosis."

def detect_emergency(text):
    normalized = " ".join((text or "").lower().split())
    return any(term in normalized for term in EMERGENCY_TERMS)
