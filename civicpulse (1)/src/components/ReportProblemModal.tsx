import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  BHOPAL_WARDS,
  calculatePriorityScore,
  CATEGORY_LABELS,
  findPotentialDuplicates,
  haversineDistanceMeters,
  mapCategoryToDepartment,
  PRIORITY_LABELS,
  validateUploadedImageMeta,
  type AiAnalysisResult,
  type ComplaintCategory,
  type PublicComplaintRecord,
} from '../shared/civicLogic';
import {
  callAiAnalyzeImage,
  callAiSimilarity,
  callAiVoiceStructure,
  createComplaint,
  fileToBase64,
  followExistingComplaint,
  uploadComplaintPhoto,
  type UserProfileRecord,
} from '../services/civicService';
import { CityMap } from './CityMap';
import { useUiFeedback } from './ToastContext';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface ReportProblemModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfileRecord;
  publicComplaints: PublicComplaintRecord[];
  onCreated?: (complaintId: string) => void;
}

export function ReportProblemModal({
  open,
  onClose,
  profile,
  publicComplaints,
  onCreated,
}: ReportProblemModalProps) {
  const { showToast } = useUiFeedback();
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('pothole');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'hi'>(profile.preferredLanguage || 'en');
  const [contactPhone, setContactPhone] = useState(profile.phone || '');
  const [affectedEstimate, setAffectedEstimate] = useState<'low' | 'medium' | 'high'>('medium');

  // Location
  const defaultWard = BHOPAL_WARDS[1];
  const [selectedWard, setSelectedWard] = useState(defaultWard.name);
  const [coords, setCoords] = useState({ lat: defaultWard.lat, lng: defaultWard.lng });
  const [address, setAddress] = useState(`${defaultWard.areaLabel}, Bhopal`);

  // Image + Gemini Vision
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AiAnalysisResult | null>(null);
  const [aiNotice, setAiNotice] = useState('');
  const [aiError, setAiError] = useState('');

  // Voice intake
  const [voiceLang, setVoiceLang] = useState<'hi' | 'en'>(profile.preferredLanguage || 'hi');
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  // Duplicate detection
  const [dismissedDuplicates, setDismissedDuplicates] = useState(false);
  const [semanticMatches, setSemanticMatches] = useState<
    Record<string, { score: number; reason: string }>
  >({});
  const [checkingSimilarity, setCheckingSimilarity] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const potentialDuplicates = useMemo(() => {
    if (dismissedDuplicates) return [];
    return findPotentialDuplicates(
      {
        title,
        description,
        category,
        lat: coords.lat,
        lng: coords.lng,
      },
      publicComplaints
    );
  }, [dismissedDuplicates, title, description, category, coords.lat, coords.lng, publicComplaints]);

  const deptSuggestion = mapCategoryToDepartment(category);
  const priorityPreview = useMemo(
    () =>
      calculatePriorityScore({
        category,
        title: title || 'Civic issue report',
        description: description || 'Reported urban infrastructure issue',
        aiSeverity: aiAnalysis?.estimatedSeverity,
        affectedEstimate,
      }),
    [category, title, description, aiAnalysis?.estimatedSeverity, affectedEstimate]
  );

  if (!open) return null;

  const findNearestWardName = (lat: number, lng: number): string => {
    let best = BHOPAL_WARDS[0];
    let bestDist = Infinity;
    for (const w of BHOPAL_WARDS) {
      const d = haversineDistanceMeters(lat, lng, w.lat, w.lng);
      if (d < bestDist) {
        bestDist = d;
        best = w;
      }
    }
    return best.name;
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiError('');
    setAiNotice('');
    const check = validateUploadedImageMeta(file.type, file.size);
    if (!check.valid) {
      setAiError(check.error || 'Unsupported file.');
      return;
    }

    setImageFile(file);
    const base64 = await fileToBase64(file);
    setImagePreview(base64);

    setAiAnalyzing(true);
    try {
      const res = await callAiAnalyzeImage({
        base64Data: base64,
        mimeType: file.type,
        userHint: title || description || undefined,
      });
      setAiAnalysis(res.analysis);
      setAiNotice(res.advisoryNotice);
      // Pre-fill editable fields if citizen hasn't written them yet
      setCategory(res.analysis.detectedCategory);
      if (!title.trim()) {
        setTitle(`${CATEGORY_LABELS[res.analysis.detectedCategory]} reported in ${selectedWard.split('·')[1]?.trim() || 'Bhopal'}`);
      }
      if (!description.trim()) {
        setDescription(res.analysis.shortDescription);
      }
      showToast('AI photo triage ready for your review', 'info');
    } catch (err) {
      setAiError(
        err instanceof Error
          ? `${err.message} You can still fill out and submit the complaint manually.`
          : 'AI image analysis unavailable. Continue with manual entry.'
      );
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleToggleVoice = () => {
    setVoiceError('');
    if (recording && recognitionRef.current) {
      recognitionRef.current.stop();
      setRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(
        'Live microphone speech recognition is not supported in this browser. Type your Hindi or English complaint in the box below and click "Translate & Structure with AI".'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript + ' ';
        }
        setTranscript(combined.trim());
      };
      rec.onerror = (ev) => {
        setRecording(false);
        setVoiceError(`Microphone notice: ${ev.error || 'Permission denied or unavailable'}. You can type manually below.`);
      };
      rec.onend = () => {
        setRecording(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setVoiceError('Could not start microphone capture. Please type manually below.');
      setRecording(false);
    }
  };

  const handleStructureTranscript = async () => {
    if (transcript.trim().length < 4) {
      setVoiceError('Please speak or type at least a short sentence first.');
      return;
    }
    setVoiceLoading(true);
    setVoiceError('');
    try {
      const structured = await callAiVoiceStructure({
        transcript: transcript.trim(),
        language: voiceLang,
      });
      setTitle(structured.suggestedTitle);
      setCategory(structured.detectedCategory);
      setDescription(structured.englishDescription);
      setPreferredLanguage(structured.detectedLanguage);
      showToast('Voice draft structured into complaint form', 'success');
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Could not structure transcript.');
    } finally {
      setVoiceLoading(false);
    }
  };

  const handleRunSemanticSimilarity = async () => {
    if (potentialDuplicates.length === 0) return;
    setCheckingSimilarity(true);
    try {
      const res = await callAiSimilarity({
        candidateTitle: title || 'Civic issue',
        candidateDescription: description || title || 'Civic issue',
        candidates: potentialDuplicates.map((m) => ({
          complaintId: m.complaint.complaintId,
          title: m.complaint.title,
          category: m.complaint.category,
          ward: m.complaint.ward,
        })),
      });
      const map: Record<string, { score: number; reason: string }> = {};
      for (const item of res.matches) {
        map[item.complaintId] = { score: item.semanticSimilarity, reason: item.reason };
      }
      setSemanticMatches(map);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Semantic check unavailable', 'warning');
    } finally {
      setCheckingSimilarity(false);
    }
  };

  const handleFollowDuplicate = async (complaintId: string) => {
    try {
      await followExistingComplaint(complaintId, profile.uid);
      showToast('You are now following the existing complaint', 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not follow complaint', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (title.trim().length < 5) {
      setFormError('Please enter a descriptive title (at least 5 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Please enter a problem description (at least 10 characters).');
      return;
    }
    if (address.trim().length < 2) {
      setFormError('Please specify a street landmark or address.');
      return;
    }

    setSubmitting(true);
    const complaintId = `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    let imagePath: string | undefined;
    let imageUrl: string | undefined;

    if (imageFile) {
      try {
        const uploaded = await uploadComplaintPhoto(profile.uid, complaintId, imageFile, 'complaints');
        imagePath = uploaded.path;
        imageUrl = uploaded.url;
      } catch (storageErr) {
        showToast(
          'Photo cloud storage unavailable',
          'warning',
          storageErr instanceof Error ? storageErr.message : 'Proceeding with report text & AI summary.'
        );
      }
    }

    try {
      await createComplaint({
        complaintId,
        citizenId: profile.uid,
        citizenName: profile.displayName,
        contactPhone: contactPhone.trim() || undefined,
        title: title.trim(),
        description: description.trim(),
        category,
        preferredLanguage,
        location: {
          lat: coords.lat,
          lng: coords.lng,
          address: address.trim(),
          ward: selectedWard,
        },
        imagePath,
        imageUrl,
        aiAnalysis: aiAnalysis ?? undefined,
        affectedEstimate,
      });

      showToast('Complaint submitted and routed', 'success', `Assigned to ${deptSuggestion.name}`);
      onCreated?.(complaintId);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl my-4 overflow-hidden">
        <div className="bg-[#081226] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <h2 id="report-modal-title" className="text-lg font-bold tracking-tight">
              Report a Civic Problem
            </h2>
            <p className="text-xs text-slate-300">
              Upload a photo or use Hindi/English voice intake, then verify location and details.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close report form"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6 max-h-[85vh] overflow-y-auto">
          {/* Step 1: Voice Intake & Photo AI Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Image Upload + Gemini Vision */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-blue-600" />
                  1. Problem Photograph (Optional)
                </h3>
                <span className="text-[11px] text-slate-500">JPEG/PNG/WebP · Max 5MB</span>
              </div>

              <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-slate-50 cursor-pointer text-center">
                <Upload className="w-5 h-5 text-blue-600" />
                <span className="text-xs font-medium text-slate-700">
                  {imageFile ? imageFile.name : 'Choose street photograph for AI inspection'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageSelect}
                  className="sr-only"
                />
              </label>

              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Uploaded civic issue preview"
                  className="w-full h-40 object-cover rounded-lg border border-slate-200"
                />
              )}

              {aiAnalyzing && (
                <div className="flex items-center gap-2 text-xs text-blue-700 font-medium">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing photo with Gemini Vision...</span>
                </div>
              )}

              {aiError && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-2.5 rounded-lg">
                  {aiError}
                </p>
              )}

              {aiAnalysis && (
                <div className="p-3 rounded-lg bg-white border border-blue-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-blue-900">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      AI Observation (Editable)
                    </span>
                    <span className="font-mono tabular-nums text-teal-700">
                      {Math.round(aiAnalysis.confidenceScore * 100)}% conf.
                    </span>
                  </div>
                  <p className="text-slate-700">
                    Suggested: <strong>{CATEGORY_LABELS[aiAnalysis.detectedCategory]}</strong> · Severity:{' '}
                    <strong>{PRIORITY_LABELS[aiAnalysis.estimatedSeverity]}</strong>
                  </p>
                  <p className="text-slate-600">{aiAnalysis.recommendedAction}</p>
                  <p className="text-[11px] text-slate-500">{aiNotice}</p>
                </div>
              )}
            </div>

            {/* Multilingual Voice Reporting (Hindi / English) */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Languages className="w-4 h-4 text-teal-600" />
                  2. Hindi / English Voice Intake
                </h3>
                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setVoiceLang('hi')}
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      voiceLang === 'hi' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    हिंदी
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoiceLang('en')}
                    className={`px-2 py-1 rounded text-xs font-medium ${
                      voiceLang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    English
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    recording
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-teal-600 hover:bg-teal-700 text-white'
                  }`}
                >
                  {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{recording ? 'Stop Recording' : 'Start Voice Recording'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleStructureTranscript}
                  disabled={voiceLoading || !transcript.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
                >
                  {voiceLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Translate &amp; Draft with AI</span>
                </button>
              </div>

              <textarea
                rows={3}
                aria-label="Voice or Hindi/English draft transcript"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder='Speak or paste Hindi/English text (e.g., "मेरे इलाके में पिछले तीन दिनों से कचरा नहीं उठा है।")'
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {voiceError && <p className="text-xs text-amber-800">{voiceError}</p>}
            </div>
          </div>

          {/* Step 2: Core Complaint Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cmp-title" className="block text-xs font-medium text-slate-700 mb-1">
                Complaint Title *
              </label>
              <input
                id="cmp-title"
                type="text"
                required
                minLength={5}
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Overflowing garbage bins near E-4 market corner"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="cmp-category" className="block text-xs font-medium text-slate-700 mb-1">
                Category *
              </label>
              <select
                id="cmp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {(Object.keys(CATEGORY_LABELS) as ComplaintCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="cmp-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Detailed Description *
              </label>
              <textarea
                id="cmp-desc"
                rows={3}
                required
                minLength={10}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue, duration, and any immediate public safety hazard..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="cmp-impact" className="block text-xs font-medium text-slate-700 mb-1">
                Estimated Public Impact
              </label>
              <select
                id="cmp-impact"
                value={affectedEstimate}
                onChange={(e) => setAffectedEstimate(e.target.value as 'low' | 'medium' | 'high')}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white"
              >
                <option value="low">Low (Isolated spot)</option>
                <option value="medium">Medium (Neighborhood street)</option>
                <option value="high">High (Arterial road / school / hospital)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cmp-lang" className="block text-xs font-medium text-slate-700 mb-1">
                  Preferred Language
                </label>
                <select
                  id="cmp-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'hi')}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
              <div>
                <label htmlFor="cmp-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Contact Phone (Private)
                </label>
                <input
                  id="cmp-phone"
                  type="tel"
                  maxLength={20}
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>
          </div>

          {/* Step 3: Smart Bhopal Location Picker */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">3. Pin Exact Location in Bhopal</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cmp-ward" className="block text-xs font-medium text-slate-700 mb-1">
                  Municipal Ward
                </label>
                <select
                  id="cmp-ward"
                  value={selectedWard}
                  onChange={(e) => {
                    const found = BHOPAL_WARDS.find((w) => w.name === e.target.value);
                    setSelectedWard(e.target.value);
                    if (found) {
                      setCoords({ lat: found.lat, lng: found.lng });
                      setAddress(`${found.areaLabel}, Bhopal`);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                >
                  {BHOPAL_WARDS.map((w) => (
                    <option key={w.id} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cmp-addr" className="block text-xs font-medium text-slate-700 mb-1">
                  Street / Landmark Address *
                </label>
                <input
                  id="cmp-addr"
                  type="text"
                  required
                  maxLength={200}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Near landmark, street or sector"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                />
              </div>
            </div>
            <CityMap
              mode="pick"
              selectedLocation={coords}
              onLocationChange={(next) => {
                setCoords({ lat: next.lat, lng: next.lng });
                if (next.ward) {
                  setSelectedWard(next.ward);
                } else {
                  setSelectedWard(findNearestWardName(next.lat, next.lng));
                }
              }}
              heightClass="h-[260px]"
            />
          </div>

          {/* Step 4: Duplicate Detection Advisory */}
          {potentialDuplicates.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Possible Nearby Existing Complaints ({potentialDuplicates.length})</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRunSemanticSimilarity}
                    disabled={checkingSimilarity}
                    className="px-2.5 py-1 rounded-md bg-white border border-amber-300 text-xs font-medium text-amber-900 hover:bg-amber-100"
                  >
                    {checkingSimilarity ? 'Checking...' : 'Check AI Similarity'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedDuplicates(true)}
                    className="px-2.5 py-1 rounded-md bg-amber-900 text-white text-xs font-medium hover:bg-amber-800"
                  >
                    Confirm Different Problem
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {potentialDuplicates.map((m) => (
                  <div
                    key={m.complaint.complaintId}
                    className="p-3 rounded-lg bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900">{m.complaint.title}</p>
                      <p className="text-xs text-slate-600">
                        {m.reasons.join(' · ')} · Status: {m.complaint.status}
                      </p>
                      {semanticMatches[m.complaint.complaintId] && (
                        <p className="text-xs text-blue-700">
                          AI Similarity: {Math.round(semanticMatches[m.complaint.complaintId].score * 100)}% —{' '}
                          {semanticMatches[m.complaint.complaintId].reason}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleFollowDuplicate(m.complaint.complaintId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shrink-0"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Follow Existing Instead
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Transparent Routing & Priority Preview */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-slate-900">Automatic Department Routing</p>
              <p className="text-slate-700 mt-1">
                <strong>{deptSuggestion.name}</strong> (Target SLA: {deptSuggestion.slaHours} hours)
              </p>
              <p className="text-slate-500 mt-0.5">{deptSuggestion.description}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">
                Explainable Priority Estimate: {PRIORITY_LABELS[priorityPreview.priority]} ({priorityPreview.score}/100)
              </p>
              <ul className="mt-1 space-y-0.5 text-slate-600 list-disc pl-4">
                {priorityPreview.reasons.slice(0, 3).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{formError}</div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{submitting ? 'Submitting...' : 'Submit Civic Complaint'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
