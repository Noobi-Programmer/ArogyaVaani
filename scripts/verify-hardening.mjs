import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

async function postJson(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

async function run() {
  // 1. STT mode validation & empty/oversized audio handling
  const badModeForm = new FormData();
  badModeForm.append("mode", "invalid_mode");
  badModeForm.append("file", new Blob(["abc"], { type: "audio/wav" }), "test.wav");
  const badModeRes = await fetch(`${BASE_URL}/api/stt`, {
    method: "POST",
    body: badModeForm,
  });
  assert.equal(badModeRes.status, 400, "Invalid STT mode should return 400");

  const emptyForm = new FormData();
  emptyForm.append("mode", "translate");
  emptyForm.append("file", new Blob([], { type: "audio/wav" }), "empty.wav");
  const emptyRes = await fetch(`${BASE_URL}/api/stt`, {
    method: "POST",
    body: emptyForm,
  });
  assert.equal(emptyRes.status, 400, "Empty audio should return 400");

  // 2. Medicine Q&A with 0 prescriptions -> honest clinic check message
  const zeroRx = await postJson("/api/clinical/medicine-qa", {
    patientQuestionTranscript: "What is this tablet for?",
    languageCode: "ta-IN",
    activePrescriptions: [],
  });
  assert.equal(zeroRx.status, 200);
  assert.equal(zeroRx.json.data.referencedMarker, null);
  assert.match(zeroRx.json.data.answerEnglishSummary, /No prescription/i);

  // 3. Medicine Q&A with multiple prescriptions & ambiguous question -> NO default-first fallback
  const multiRx = [
    {
      id: "rx1",
      drugName: "Amlodipine 5mg",
      dosagePattern: "1-0-0",
      foodTiming: "after_food",
      marker: "yellow_sun",
      purposeSimple: "Blood pressure",
      sideEffectsSimple: "Dizziness",
    },
    {
      id: "rx2",
      drugName: "Cefixime 200mg",
      dosagePattern: "0-0-1",
      foodTiming: "after_food",
      marker: "blue_moon",
      purposeSimple: "Infection",
      sideEffectsSimple: "Rash",
    },
  ];
  const ambigQa = await postJson("/api/clinical/medicine-qa", {
    patientQuestionTranscript: "When should I take my tablet?",
    languageCode: "hi-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(ambigQa.status, 200);
  assert.equal(
    ambigQa.json.data.referencedMarker,
    null,
    "Ambiguous multi-Rx question must not default to prescriptions[0]"
  );

  // 4. Dose-change request -> clinician referral, no dose instruction
  const doseChangeQa = await postJson("/api/clinical/medicine-qa", {
    patientQuestionTranscript: "Can I stop or double my morning tablet?",
    languageCode: "en-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(doseChangeQa.status, 200);
  assert.match(
    doseChangeQa.json.data.answerEnglishSummary,
    /clinician/i,
    "Dose change question must refer to prescribing clinician"
  );

  // 5. Negated symptom ("no chest pain") must NOT trigger positive chest pain alert
  const negatedCheckin = await postJson("/api/clinical/recovery-checkin", {
    patientFeedbackTranscript: "I am feeling better today and have no chest pain or dizziness.",
    languageCode: "en-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(negatedCheckin.status, 200);
  assert.equal(negatedCheckin.json.data.isEmergency, false);
  assert.equal(negatedCheckin.json.data.requiresClinicianReview, false);
  assert.equal(negatedCheckin.json.data.shouldPauseDose, false);

  // 6. Non-emergency adverse symptom -> clinician_review, NOT emergency, shouldPauseDose=false
  const reviewCheckin = await postJson("/api/clinical/recovery-checkin", {
    patientFeedbackTranscript: "I felt mild dizziness and a skin rash after Blue Moon pill.",
    languageCode: "hi-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(reviewCheckin.status, 200);
  assert.equal(reviewCheckin.json.data.status, "clinician_review");
  assert.equal(reviewCheckin.json.data.isEmergency, false);
  assert.equal(reviewCheckin.json.data.requiresClinicianReview, true);
  assert.equal(reviewCheckin.json.data.shouldPauseDose, false);

  // 7. Severe emergency symptom -> emergency status, shouldPauseDose still false
  const emergencyCheckin = await postJson("/api/clinical/recovery-checkin", {
    patientFeedbackTranscript: "I have severe chest pain and cannot breathe right now.",
    languageCode: "ta-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(emergencyCheckin.status, 200);
  assert.equal(emergencyCheckin.json.data.status, "emergency");
  assert.equal(emergencyCheckin.json.data.isEmergency, true);
  assert.equal(emergencyCheckin.json.data.shouldPauseDose, false);
  assert.match(emergencyCheckin.json.data.patientSpokenGuidance, /112/);

  // 8. Check all 4 language branches on doctor-to-patient
  for (const lang of ["ta-IN", "kn-IN", "hi-IN", "en-IN"]) {
    const bridge = await postJson("/api/clinical/doctor-to-patient", {
      doctorQuestionEnglish: "Any ankle swelling?",
      targetLanguageCode: lang,
    });
    assert.equal(bridge.status, 200);
    assert.ok(bridge.json.data.laymanNativeScript.length > 0);
  }

  // 9. Repeated symptom mention where earlier is negated and later is positive -> EMERGENCY
  const repeatedEmergency = await postJson("/api/clinical/recovery-checkin", {
    patientFeedbackTranscript: "No chest pain earlier, but chest pain now.",
    languageCode: "en-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(repeatedEmergency.status, 200);
  assert.equal(repeatedEmergency.json.data.status, "emergency");
  assert.equal(repeatedEmergency.json.data.isEmergency, true);
  assert.equal(repeatedEmergency.json.data.shouldPauseDose, false);
  assert.ok(repeatedEmergency.json.data.matchedRedFlags.includes("chest_pain"));

  // 10. Negation scoped strictly before conjunction ("No dizziness and I have chest pain")
  const conjunctionCheckin = await postJson("/api/clinical/recovery-checkin", {
    patientFeedbackTranscript: "No dizziness and I have chest pain",
    languageCode: "en-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(conjunctionCheckin.status, 200);
  assert.equal(conjunctionCheckin.json.data.status, "emergency");
  assert.equal(conjunctionCheckin.json.data.isEmergency, true);
  assert.equal(conjunctionCheckin.json.data.shouldPauseDose, false);
  assert.ok(conjunctionCheckin.json.data.matchedRedFlags.includes("chest_pain"));
  assert.ok((conjunctionCheckin.json.data.negatedFlags ?? []).includes("dizziness"));

  // 11. Unclassified neutral check-in must NOT claim status='improving'
  const neutralCheckin = await postJson("/api/clinical/recovery-checkin", {
    patientFeedbackTranscript: "I took the tablet today at 9am.",
    languageCode: "en-IN",
    activePrescriptions: multiRx,
  });
  assert.equal(neutralCheckin.status, 200);
  assert.notEqual(neutralCheckin.json.data.status, "improving");
  assert.equal(neutralCheckin.json.data.shouldPauseDose, false);

  // 12. Non-primary multi-marker lookup in medicine-qa (1-0-1 drug with marker='yellow_sun', markers=['yellow_sun','blue_moon'])
  const comboRx = [
    {
      id: "rx-combo-1",
      drugName: "Paracetamol 650mg",
      dosagePattern: "1-0-1",
      foodTiming: "after_food",
      marker: "yellow_sun",
      markers: ["yellow_sun", "blue_moon"],
      purposeSimple: "Fever and throat pain",
      sideEffectsSimple: "Take after food",
    },
    {
      id: "rx-single-2",
      drugName: "Pantoprazole 40mg",
      dosagePattern: "0-1-0",
      foodTiming: "before_food",
      marker: "green_leaf",
      markers: ["green_leaf"],
      purposeSimple: "Acidity protection",
      sideEffectsSimple: "Take before lunch",
    },
  ];
  const comboQa = await postJson("/api/clinical/medicine-qa", {
    patientQuestionTranscript: "What is the night blue moon tablet for?",
    languageCode: "hi-IN",
    activePrescriptions: comboRx,
  });
  assert.equal(comboQa.status, 200);
  assert.equal(comboQa.json.data.referencedMarker, "blue_moon");
  assert.match(comboQa.json.data.answerEnglishSummary, /Paracetamol/i);

  // 13. Intake-summary in Hindi returns Hindi follow-up questions (no hardcoded Tamil)
  const hindiIntake = await postJson("/api/clinical/intake-summary", {
    rawTranscript: "Do din se bukhar aur gale mein dard hai",
    languageCode: "hi-IN",
    role: "patient",
  });
  assert.equal(hindiIntake.status, 200);
  const hindiFollowUps = hindiIntake.json.data.suggestedFollowUpQuestions ?? [];
  assert.equal(hindiFollowUps.length, 3);
  for (const q of hindiFollowUps) {
    assert.ok(!/[\u0B80-\u0BFF]/.test(q.ta), `Expected no Tamil script in hi-IN follow-up: ${q.ta}`);
  }

  console.log("[PASS] All 13 hardening API & safety contract tests passed.");
}

run().catch((err) => {
  console.error("[FAIL] Verification failed:", err);
  process.exit(1);
});
