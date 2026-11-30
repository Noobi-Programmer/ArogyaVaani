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
  readonly patientName: string;
  readonly patientAge: number;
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
    badge: 'ta-IN • Improving Loop (Preloaded)',
    patientName: 'Lakshmi Narayanan',
    patientAge: 67,
    languageCode: 'ta-IN',
    defaultRole: 'patient',
    intakeTranscript:
      'மூணு நாளா ராத்திரி லேசா காய்ச்சல் இருக்கு, மாடி ஏறும்போது முட்டி வலிக்குது. அசிடிட்டி வருதுன்னு BP மாத்திரைய நிறுத்திட்டேன்',
    patientConfirmationNative:
      'மூன்று நாட்களாக இரவில் லேசான காய்ச்சல், முட்டி வலி மற்றும் அசிடிட்டி காரணமாக BP மாத்திரையை நிறுத்தியதைப் பதிவு செய்துள்ளோம்.',
    clinicalBrief: {
      chiefComplaint: [
        'Low-grade nocturnal fever for 3 days',
        'Knee discomfort when climbing stairs',
        'Patient self-stopped BP tablet due to gastric acidity',
      ],
      historyOfPresentIllness: [
        'Symptoms reported over the past 3 nights.',
        'Reports gastric acidity after taking regular BP medication.',
      ],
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
      suggestedFollowUpQuestions: [
        {
          en: 'Any ankle swelling or breathlessness when lying flat?',
          ta: 'உங்கள் கணுக்காலில் வீக்கம் இருக்கிறதா, அல்லது படுக்கும்போது மூச்சு விட சிரமமாக இருக்கிறதா?',
        },
        {
          en: 'Have you had chest tightness or dizziness when standing up?',
          ta: 'நெஞ்சு இறுக்கமோ அல்லது எழுந்து நிற்கும்போது தலைச்சுற்றலோ இருந்ததா?',
        },
        {
          en: 'Does the acidity happen before or after meals?',
          ta: 'சாப்பாட்டிற்கு முன்பு அசிடிட்டி வருகிறதா அல்லது பின்பு வருகிறதா?',
        },
      ],
    },
    doctorQuestionEnglish:
      'Have you noticed any ankle swelling or shortness of breath when lying flat?',
    doctorBridgeTranslation: {
      laymanNativeScript:
        'உங்கள் கணுக்காலில் வீக்கம் இருக்கிறதா, அல்லது படுக்கும்போது மூச்சு விட சிரமமாக இருக்கிறதா?',
      laymanTransliteration:
        'Ungal kanukkaalil veekkam irukkiradhaa, allathu padukkumbodhu moochu vida siramamaaga irukkiradhaa?',
      reassuranceNote:
        'Checks for fluid retention and breathlessness in warm, everyday Tamil.',
    },
    prescriptions: [
      {
        id: 'rx-ta-1',
        drugName: 'Amlodipine 5mg',
        dosagePattern: '1-0-0',
        foodTiming: 'after_food',
        marker: 'yellow_sun',
        purposeSimple: 'Clinician-confirmed: helps keep blood pressure steady',
        sideEffectsSimple: 'Report ankle swelling or dizziness to clinic',
        clinicianConfirmed: true,
      },
      {
        id: 'rx-ta-2',
        drugName: 'Pantoprazole 40mg',
        dosagePattern: '1-0-0',
        foodTiming: 'before_food',
        marker: 'green_leaf',
        purposeSimple: 'Clinician-confirmed: protects stomach from acidity',
        sideEffectsSimple: 'Report persistent stomach pain to clinic',
        clinicianConfirmed: true,
      },
      {
        id: 'rx-ta-3',
        drugName: 'Paracetamol 500mg',
        dosagePattern: '0-0-1',
        foodTiming: 'after_food',
        marker: 'blue_moon',
        purposeSimple: 'Clinician-confirmed: reduces night fever and knee discomfort',
        sideEffectsSimple: 'Take only as scheduled; ask clinician before extra doses',
        clinicianConfirmed: true,
      },
    ],
    checkInTranscript:
      'நேத்து ராத்திரி நீல நிலா மாத்திரை போட்டேன், இப்போ காய்ச்சல் குறைஞ்சிருக்கு, நல்லா தூங்குனேன்.',
    checkInResult: {
      status: 'improving',
      suspectedMedicationMarker: 'blue_moon',
      patientSpokenGuidance:
        'நல்ல முன்னேற்றம் பதிவு செய்யப்பட்டுள்ளது. மருத்துவர் பரிந்துரைத்தபடியே உங்கள் மருந்துகளைத் தொடரவும்.',
      doctorAlertBanner: null,
      shouldPauseDose: false,
      requiresClinicianReview: false,
      isEmergency: false,
      matchedRedFlags: [],
    },
  },
  {
    id: 'sample-hi-redflag-dizziness',
    label: 'Sample 2: Hinglish Clinician-Review Check-in',
    badge: 'hi-IN • Clinician Review (Preloaded)',
    patientName: 'Ramesh Verma',
    patientAge: 61,
    languageCode: 'hi-IN',
    defaultRole: 'nurse_proxy',
    intakeTranscript:
      'Do din se gale mein dard aur bukhar hai, raat ko neend nahi aati aur BP ki dawai subah li thi.',
    patientConfirmationNative:
      'दो दिन से गले में दर्द और बुखार की जानकारी डॉक्टर के लिए दर्ज कर ली गई है।',
    clinicalBrief: {
      chiefComplaint: [
        'Sore throat and fever for 2 days',
        'Disturbed sleep at night',
        'Morning BP medication reportedly taken',
      ],
      historyOfPresentIllness: [
        '2-day history of throat discomfort and fever.',
        'Nurse proxy assisted intake.',
      ],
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
      suggestedFollowUpQuestions: [
        {
          en: 'Any prior skin rash or allergy after taking medicines?',
          ta: 'क्या पहले कभी किसी दवाई से शरीर पर दाने या एलर्जी हुई है?',
        },
        {
          en: 'Any difficulty swallowing liquids or breathing?',
          ta: 'क्या पानी निगलने या सांस लेने में कोई कठिनाई हो रही है?',
        },
        {
          en: 'Have you measured your temperature or blood pressure today?',
          ta: 'क्या आज आपने अपना बुखार या ब्लड प्रेशर चेक कराया है?',
        },
      ],
    },
    doctorQuestionEnglish:
      'Any drug allergy history or rash after taking medicines before?',
    doctorBridgeTranslation: {
      laymanNativeScript:
        'क्या पहले कभी किसी दवाई से शरीर पर दाने या एलर्जी हुई है?',
      laymanTransliteration:
        'Kya pehle kabhi kisi dawai se shareer par daane ya allergy hui hai?',
      reassuranceNote: 'Screens for prior medicine allergy.',
    },
    prescriptions: [
      {
        id: 'rx-hi-1',
        drugName: 'Cefixime 200mg',
        dosagePattern: '0-0-1',
        foodTiming: 'after_food',
        marker: 'blue_moon',
        purposeSimple: 'Clinician-confirmed: prescribed for throat infection',
        sideEffectsSimple: 'Contact clinic for review if rash or dizziness occurs',
        clinicianConfirmed: true,
      },
      {
        id: 'rx-hi-2',
        drugName: 'Paracetamol 650mg',
        dosagePattern: '1-0-1',
        foodTiming: 'after_food',
        marker: 'yellow_sun',
        markers: ['yellow_sun', 'blue_moon'],
        purposeSimple: 'Clinician-confirmed: prescribed for fever and throat pain',
        sideEffectsSimple: 'Take after food as scheduled',
        clinicianConfirmed: true,
      },
    ],
    checkInTranscript:
      'Kal raat Blue Moon wali goli khane ke baad bahut chakkar aa raha hai aur haath pe laal rash ho gaya hai',
    checkInResult: {
      status: 'clinician_review',
      suspectedMedicationMarker: 'blue_moon',
      patientSpokenGuidance:
        'आपकी तकलीफ़ दर्ज कर ली गई है। कृपया अगली खुराक से पहले अपने डॉक्टर या क्लिनिक से इसकी जांच कराएं।',
      doctorAlertBanner:
        'CLINICIAN REVIEW NEEDED (dizziness, rash) reported alongside Blue Moon (Cefixime 200mg).',
      shouldPauseDose: false,
      requiresClinicianReview: true,
      isEmergency: false,
      matchedRedFlags: ['dizziness', 'rash'],
    },
  },
] as const;
