import type {
  CheckInTriageResponse,
  ClinicalBrief,
  DoctorToPatientResponse,
  PrescriptionItem,
  SupportedLang,
  UserRole,
} from '@/types/clinical';

export interface SamplePatientScenario {
  readonly id: string;
  readonly label: string;
  readonly badge: string;
  readonly languageCode: SupportedLang;
  readonly defaultRole: UserRole;
  readonly intakeTranscript: string;
  readonly patientConfirmationNative: string;
  readonly clinicalBrief: ClinicalBrief;
  readonly doctorQuestionEnglish: string;
  readonly doctorBridgeTranslation: DoctorToPatientResponse;
  readonly prescriptions: readonly PrescriptionItem[];
  readonly checkInTranscript: string;
  readonly checkInResult: CheckInTriageResponse;
}

export const SAMPLE_PATIENT_SCENARIOS: readonly SamplePatientScenario[] = [
  {
    id: 'sample-ta-hypertension-fever',
    label: 'Sample 1: Tamil Elderly (BP + Fever)',
    badge: 'ta-IN • Improving Loop',
    languageCode: 'ta-IN',
    defaultRole: 'patient',
    intakeTranscript:
      'மூணு நாளா ராத்திரி லேசா காய்ச்சல் இருக்கு, மாடி ஏறும்போது முட்டி வலிக்குது. அசிடிட்டி வருதுன்னு BP மாத்திரைய நிறுத்திட்டேன்',
    patientConfirmationNative:
      'மூன்று நாட்களாக இரவில் லேசான காய்ச்சல், முட்டி வலி மற்றும் அசிடிட்டி காரணமாக BP மாத்திரையை நிறுத்தியதைப் பதிவு செய்துள்ளோம்.',
    clinicalBrief: {
      chiefComplaint: 'Low-grade nocturnal fever and exertional knee pain',
      duration: '3 days',
      currentMedications: [],
      stoppedMedications: [
        {
          name: 'Antihypertensive (BP tablet)',
          reason: 'Patient-reported gastric acidity',
        },
      ],
      evidenceQuotes: [
        {
          clinicalPoint: '3-day night fever & knee pain climbing stairs',
          originalTranscript:
            'மூணு நாளா ராத்திரி லேசா காய்ச்சல் இருக்கு, மாடி ஏறும்போது முட்டி வலிக்குது',
          englishTranslation:
            'Mild fever at night for 3 days, knee hurts when climbing stairs',
        },
        {
          clinicalPoint: 'Stopped BP medication due to acidity',
          originalTranscript:
            'அசிடிட்டி வருதுன்னு BP மாத்திரைய நிறுத்திட்டேன்',
          englishTranslation:
            'I stopped the BP tablet because it was causing acidity',
        },
      ],
      confidenceScore: 0.94,
    },
    doctorQuestionEnglish:
      'Have you noticed any pedal edema or shortness of breath when lying flat?',
    doctorBridgeTranslation: {
      laymanNativeScript:
        'உங்கள் கணுக்காலில் வீக்கம் இருக்கிறதா, அல்லது படுக்கும்போது மூச்சு விட சிரமமாக இருக்கிறதா?',
      laymanTransliteration:
        'Ungal kanukkaalil veekkam irukkiradhaa, allathu padukkumbodhu moochu vida siramamaaga irukkiradhaa?',
      reassuranceNote:
        'Checks for fluid retention and nocturnal dyspnea in warm, everyday Tamil.',
    },
    prescriptions: [
      {
        id: 'rx-ta-1',
        drugName: 'Amlodipine 5mg',
        dosagePattern: '1-0-0',
        foodTiming: 'after_food',
        marker: 'yellow_sun',
        purposeSimple: 'Keeps your blood pressure steady all day',
        sideEffectsSimple: 'Mild ankle swelling or dizziness',
      },
      {
        id: 'rx-ta-2',
        drugName: 'Pantoprazole 40mg',
        dosagePattern: '1-0-0',
        foodTiming: 'before_food',
        marker: 'green_leaf',
        purposeSimple: 'Protects your stomach from acidity',
        sideEffectsSimple: 'Rare mild headache',
      },
      {
        id: 'rx-ta-3',
        drugName: 'Paracetamol 500mg',
        dosagePattern: '0-0-1',
        foodTiming: 'after_food',
        marker: 'blue_moon',
        purposeSimple: 'Reduces night fever and knee discomfort',
        sideEffectsSimple: 'Take only after food; avoid extra doses',
      },
    ],
    checkInTranscript:
      'நேத்து ராத்திரி நீல நிலா மாத்திரை போட்டேன், இப்போ காய்ச்சல் குறைஞ்சிருக்கு, நல்லா தூங்குனேன்.',
    checkInResult: {
      status: 'improving',
      suspectedMedicationMarker: 'blue_moon',
      patientSpokenGuidance:
        'நல்ல முன்னேற்றம்! காலை மஞ்சள் சூரியன் BP மாத்திரையை சாப்பாட்டிற்குப் பிறகு தொடர்ந்து எடுத்துக்கொள்ளுங்கள்.',
      doctorAlertBanner: null,
      shouldPauseDose: false,
      matchedRedFlags: [],
    },
  },
  {
    id: 'sample-hi-redflag-dizziness',
    label: 'Sample 2: Hinglish Red-Flag Escalation',
    badge: 'hi-IN • Red-Flag Alert',
    languageCode: 'hi-IN',
    defaultRole: 'nurse_proxy',
    intakeTranscript:
      'Do din se gale mein dard aur bukhar hai, raat ko neend nahi aati aurBP ki dawai subah li thi.',
    patientConfirmationNative:
      'दो दिन से गले में दर्द और बुखार की जानकारी डॉक्टर के लिए दर्ज कर ली गई है।',
    clinicalBrief: {
      chiefComplaint: 'Sore throat, fever, and disturbed sleep',
      duration: '2 days',
      currentMedications: ['Morning antihypertensive taken'],
      stoppedMedications: [],
      evidenceQuotes: [
        {
          clinicalPoint: 'Sore throat and fever for 2 days',
          originalTranscript: 'Do din se gale mein dard aur bukhar hai',
          englishTranslation: 'Sore throat and fever for two days',
        },
      ],
      confidenceScore: 0.91,
    },
    doctorQuestionEnglish:
      'Any drug allergy history or rash after taking antibiotics before?',
    doctorBridgeTranslation: {
      laymanNativeScript:
        'क्या पहले कभी किसी दवाई से शरीर पर दाने या एलर्जी हुई है?',
      laymanTransliteration:
        'Kya pehle kabhi kisi dawai se shareer par daane ya allergy hui hai?',
      reassuranceNote: 'Screens for prior antibiotic hypersensitivity.',
    },
    prescriptions: [
      {
        id: 'rx-hi-1',
        drugName: 'Cefixime 200mg',
        dosagePattern: '0-0-1',
        foodTiming: 'after_food',
        marker: 'blue_moon',
        purposeSimple: 'Clears your throat infection',
        sideEffectsSimple: 'Stop immediately if skin rash, itching, or dizziness occurs',
      },
      {
        id: 'rx-hi-2',
        drugName: 'Paracetamol 650mg',
        dosagePattern: '1-0-1',
        foodTiming: 'after_food',
        marker: 'yellow_sun',
        purposeSimple: 'Controls fever and throat pain',
        sideEffectsSimple: 'Mild stomach upset if taken empty stomach',
      },
    ],
    checkInTranscript:
      'Kal raat Blue Moon wali goli khane ke baad bahut chakkar aa raha hai aur haath pe laal rash ho gaya hai',
    checkInResult: {
      status: 'red_flag_alert',
      suspectedMedicationMarker: 'blue_moon',
      patientSpokenGuidance:
        'घबराएं नहीं। कृपया नीली चाँद वाली गोली तुरंत रोक दें और अभी अपने डॉक्टर या क्लिनिक से संपर्क करें।',
      doctorAlertBanner:
        'RED FLAG (dizziness, rash) reported after Blue Moon (Cefixime 200mg). Dose paused; immediate clinic callback required.',
      shouldPauseDose: true,
      matchedRedFlags: ['dizziness', 'rash'],
    },
  },
] as const;
