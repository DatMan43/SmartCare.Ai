from rest_framework import generics
from apps.core.permissions import IsPatient
from .models import SymptomAssessment
from .safety import DISCLAIMER, EMERGENCY_MESSAGE, detect_emergency
from .serializers import SymptomAssessmentSerializer

class AssessmentListCreateView(generics.ListCreateAPIView):
    serializer_class = SymptomAssessmentSerializer
    permission_classes = [IsPatient]
    def get_queryset(self):
        return SymptomAssessment.objects.filter(user=self.request.user)
    def perform_create(self, serializer):
        values = serializer.validated_data
        text = " ".join(values["symptoms"] + [values.get("additional_information", "")])
        emergency = detect_emergency(text)
        severity = values["severity"]
        if emergency:
            analysis, recommendation = EMERGENCY_MESSAGE, EMERGENCY_MESSAGE
        else:
            analysis = "Your symptoms have been recorded for preliminary review. This system cannot determine their cause or provide a diagnosis."
            recommendation = ("Seek urgent professional medical evaluation as soon as possible, especially if symptoms worsen." if severity == "severe" else
                "Consider speaking with a qualified healthcare professional, particularly if symptoms persist, worsen, or concern you.")
        serializer.save(user=self.request.user, analysis=f"{analysis} {DISCLAIMER}", recommendation=recommendation, emergency=emergency)
