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

  console.log("[PASS] All 8 hardening API & safety contract tests passed.");
}

run().catch((err) => {
  console.error("[FAIL] Verification failed:", err);
  process.exit(1);
});
