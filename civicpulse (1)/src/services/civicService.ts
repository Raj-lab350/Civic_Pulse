import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase';
import {
  BHOPAL_WARDS,
  calculatePriorityScore,
  DEPARTMENTS,
  mapCategoryToDepartment,
  sanitizePublicProjection,
  validateUploadedImageMeta,
  type AiAnalysisResult,
  type ComplaintCategory,
  type ComplaintLocation,
  type ComplaintPriority,
  type ComplaintStatus,
  type FullComplaintRecord,
  type PublicComplaintRecord,
  type UserRole,
} from '../shared/civicLogic';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  departmentId?: string;
  preferredLanguage: 'en' | 'hi';
  phone?: string;
  ward?: string;
  disabled?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WorkerRosterRecord {
  uid: string;
  displayName: string;
  departmentId: string;
  active: boolean;
}

export interface ComplaintEventRecord {
  eventId: string;
  complaintId: string;
  actorId: string;
  actorRole: UserRole;
  eventType:
    | 'created'
    | 'assigned'
    | 'work_started'
    | 'completion_submitted'
    | 'resolved'
    | 'disputed'
    | 'confirmed'
    | 'priority_overridden'
    | 'department_reassigned'
    | 'rejected_spam'
    | 'demo_seeded';
  previousValue: string;
  newValue: string;
  notes: string;
  isDemo: boolean;
  timestampMs: number;
}

export interface NotificationRecord {
  notificationId: string;
  recipientId: string;
  complaintId?: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'critical' | 'success';
  read: boolean;
  createdAtMs: number;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function mapComplaintDoc(id: string, data: Record<string, unknown>): FullComplaintRecord {
  return {
    complaintId: (data.complaintId as string) || id,
    citizenId: (data.citizenId as string) || '',
    citizenName: (data.citizenName as string) || 'Citizen',
    contactPhone: data.contactPhone as string | undefined,
    title: (data.title as string) || '',
    description: (data.description as string) || '',
    category: (data.category as ComplaintCategory) || 'other',
    preferredLanguage: (data.preferredLanguage as 'en' | 'hi') || 'en',
    location: (data.location as ComplaintLocation) || {
      lat: 23.2599,
      lng: 77.4126,
      address: 'Bhopal',
      ward: 'Ward 43 · MP Nagar',
    },
    imagePath: data.imagePath as string | undefined,
    imageUrl: data.imageUrl as string | undefined,
    afterImagePath: data.afterImagePath as string | undefined,
    afterImageUrl: data.afterImageUrl as string | undefined,
    aiAnalysis: data.aiAnalysis as AiAnalysisResult | undefined,
    priority: (data.priority as ComplaintPriority) || 'medium',
    priorityScore: Number(data.priorityScore ?? 45),
    priorityReasons: Array.isArray(data.priorityReasons) ? (data.priorityReasons as string[]) : ['Standard baseline'],
    status: (data.status as ComplaintStatus) || 'submitted',
    citizenVerification: (data.citizenVerification as 'pending' | 'confirmed' | 'disputed') || 'pending',
    departmentId: (data.departmentId as string) || 'general_municipal',
    assignedWorkerId: (data.assignedWorkerId as string) || '',
    assignedWorkerName: data.assignedWorkerName as string | undefined,
    resolutionNotes: data.resolutionNotes as string | undefined,
    rejectionReason: data.rejectionReason as string | undefined,
    disputeReason: data.disputeReason as string | undefined,
    isDemo: Boolean(data.isDemo),
    assignedAtMs: data.assignedAt ? toMillis(data.assignedAt) : undefined,
    targetResolutionAtMs: data.targetResolutionAt ? toMillis(data.targetResolutionAt) : undefined,
    resolvedAtMs: data.resolvedAt ? toMillis(data.resolvedAt) : undefined,
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

function mapPublicDoc(id: string, data: Record<string, unknown>): PublicComplaintRecord {
  return {
    complaintId: (data.complaintId as string) || id,
    title: (data.title as string) || '',
    category: (data.category as ComplaintCategory) || 'other',
    status: (data.status as ComplaintStatus) || 'submitted',
    priority: (data.priority as ComplaintPriority) || 'medium',
    priorityScore: Number(data.priorityScore ?? 45),
    departmentId: (data.departmentId as string) || 'general_municipal',
    ward: (data.ward as string) || 'Ward 43 · MP Nagar',
    areaLabel: (data.areaLabel as string) || 'Bhopal',
    lat: Number(data.lat ?? 23.2599),
    lng: Number(data.lng ?? 77.4126),
    isDemo: Boolean(data.isDemo),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
    resolvedAtMs: data.resolvedAt ? toMillis(data.resolvedAt) : undefined,
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfileRecord> {
  const userPath = `users/${user.uid}`;
  let existingData: Record<string, unknown> | null = null;

  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      existingData = snap.data() as Record<string, unknown>;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  // Resolve effective role from trusted server/rule-protected rosters
  let effectiveRole: UserRole = 'citizen';
  let departmentId: string | undefined;

  if (user.email === 'rajbohare7116@gmail.com' && user.emailVerified) {
    effectiveRole = 'admin';
  } else if (user.emailVerified) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists()) {
        effectiveRole = 'admin';
      } else {
        const workerSnap = await getDoc(doc(db, 'workers', user.uid));
        if (workerSnap.exists() && workerSnap.data().active === true) {
          effectiveRole = 'worker';
          departmentId = workerSnap.data().departmentId as string;
        }
      }
    } catch {
      // Non-admin/non-worker reads of own doc are permitted; ignore if not found
    }
  }

  if (!existingData) {
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Bhopal Citizen').slice(0, 80);
    const email = (user.email || '').slice(0, 160);
    const initialRole: UserRole = effectiveRole === 'admin' ? 'admin' : 'citizen';

    if (user.emailVerified) {
      try {
        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          displayName,
          email,
          role: initialRole,
          preferredLanguage: 'en',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userPath);
      }
    }

    return {
      uid: user.uid,
      displayName,
      email,
      role: effectiveRole,
      departmentId,
      preferredLanguage: 'en',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  }

  return {
    uid: user.uid,
    displayName: (existingData.displayName as string) || user.displayName || 'Citizen',
    email: (existingData.email as string) || user.email || '',
    role: effectiveRole,
    departmentId: departmentId || (existingData.departmentId as string | undefined),
    preferredLanguage: (existingData.preferredLanguage as 'en' | 'hi') || 'en',
    phone: existingData.phone as string | undefined,
    ward: existingData.ward as string | undefined,
    disabled: Boolean(existingData.disabled),
    createdAtMs: toMillis(existingData.createdAt),
    updatedAtMs: toMillis(existingData.updatedAt),
  };
}

export async function updateUserProfile(
  uid: string,
  updates: { displayName: string; preferredLanguage: 'en' | 'hi'; phone?: string; ward?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: updates.displayName.trim().slice(0, 80),
      preferredLanguage: updates.preferredLanguage,
      updatedAt: serverTimestamp(),
    };
    if (updates.phone && updates.phone.trim()) {
      payload.phone = updates.phone.trim().slice(0, 20);
    }
    if (updates.ward && updates.ward.trim()) {
      payload.ward = updates.ward.trim().slice(0, 80);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function uploadComplaintPhoto(
  uid: string,
  complaintId: string,
  file: File,
  folder: 'complaints' | 'resolutions'
): Promise<{ path: string; url: string }> {
  const check = validateUploadedImageMeta(file.type, file.size);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid image file.');
  }
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const safeName = `${Date.now()}_${folder}.${ext}`;
  const storagePath = `${folder}/${uid}/${complaintId}/${safeName}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, file, { contentType: file.type });
  const url = await getDownloadURL(storageRef);
  return { path: storagePath, url };
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        resolve(result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const current = auth.currentUser;
  if (!current) throw new Error('Please sign in first.');
  const token = await current.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function callAiDemoAnalyze(sampleId: 'pothole' | 'garbage' | 'streetlight'): Promise<{
  analysis: AiAnalysisResult;
  advisoryNotice: string;
}> {
  const res = await fetch('/api/ai/demo-analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sampleId }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Demo analysis failed.');
  return data;
}

export async function callAiAnalyzeImage(params: {
  base64Data: string;
  mimeType: string;
  userHint?: string;
}): Promise<{ analysis: AiAnalysisResult; advisoryNotice: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/analyze-image', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Image analysis failed.');
  return data;
}

export async function callAiVoiceStructure(params: {
  transcript: string;
  language: 'en' | 'hi';
}): Promise<{
  suggestedTitle: string;
  detectedCategory: ComplaintCategory;
  englishDescription: string;
  estimatedSeverity: ComplaintPriority;
  detectedLanguage: 'en' | 'hi';
  suggestedDepartment: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/voice-structure', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Voice structuring failed.');
  return data;
}

export async function callAiSimilarity(params: {
  candidateTitle: string;
  candidateDescription: string;
  candidates: { complaintId: string; title: string; category: string; ward: string }[];
}): Promise<{
  matches: { complaintId: string; semanticSimilarity: number; reason: string }[];
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/similarity', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Similarity check failed.');
  return data;
}

export async function callAiCityInsights(params: {
  sampleSize: number;
  hotspots: { ward: string; topCategoryLabel: string; incidentCount: number; unresolvedCount: number }[];
  slowestDepartments: { name: string; avgHours: number; slaHours: number; openCount: number }[];
}): Promise<{
  executiveSummary: string;
  preventiveActions: string[];
  confidenceNote: string;
  advisoryForecast: boolean;
  sampleSize: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/city-insights', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'City insights generation failed.');
  return data;
}

export async function createComplaint(input: {
  complaintId: string;
  citizenId: string;
  citizenName: string;
  contactPhone?: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  preferredLanguage: 'en' | 'hi';
  location: ComplaintLocation;
  imagePath?: string;
  imageUrl?: string;
  aiAnalysis?: AiAnalysisResult;
  affectedEstimate?: 'low' | 'medium' | 'high';
}): Promise<string> {
  const dept = mapCategoryToDepartment(input.category);
  const scoring = calculatePriorityScore({
    category: input.category,
    title: input.title,
    description: input.description,
    aiSeverity: input.aiAnalysis?.estimatedSeverity,
    affectedEstimate: input.affectedEstimate ?? 'medium',
  });

  const nowMs = Date.now();
  const targetMs = nowMs + dept.slaHours * 60 * 60 * 1000;
  const complaintDoc: Record<string, unknown> = {
    complaintId: input.complaintId,
    citizenId: input.citizenId,
    citizenName: input.citizenName.slice(0, 80),
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 2000),
    category: input.category,
    preferredLanguage: input.preferredLanguage,
    location: {
      lat: Number(input.location.lat.toFixed(6)),
      lng: Number(input.location.lng.toFixed(6)),
      address: input.location.address.trim().slice(0, 200),
      ward: input.location.ward.trim().slice(0, 80),
    },
    priority: scoring.priority,
    priorityScore: scoring.score,
    priorityReasons: scoring.reasons,
    status: 'submitted',
    citizenVerification: 'pending',
    departmentId: dept.departmentId,
    assignedWorkerId: '',
    isDemo: false,
    targetResolutionAt: Timestamp.fromMillis(targetMs),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.contactPhone && input.contactPhone.trim()) {
    complaintDoc.contactPhone = input.contactPhone.trim().slice(0, 20);
  }
  if (input.imagePath) complaintDoc.imagePath = input.imagePath.slice(0, 500);
  if (input.imageUrl) complaintDoc.imageUrl = input.imageUrl.slice(0, 1200);
  if (input.aiAnalysis) complaintDoc.aiAnalysis = input.aiAnalysis;

  const publicProj = sanitizePublicProjection({
    complaintId: input.complaintId,
    title: input.title.trim().slice(0, 140),
    category: input.category,
    status: 'submitted',
    priority: scoring.priority,
    priorityScore: scoring.score,
    departmentId: dept.departmentId,
    location: input.location,
    isDemo: false,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  });

  const publicDoc: Record<string, unknown> = {
    complaintId: publicProj.complaintId,
    title: publicProj.title,
    category: publicProj.category,
    status: publicProj.status,
    priority: publicProj.priority,
    priorityScore: publicProj.priorityScore,
    departmentId: publicProj.departmentId,
    ward: publicProj.ward,
    areaLabel: publicProj.areaLabel,
    lat: publicProj.lat,
    lng: publicProj.lng,
    isDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const eventId = makeId('evt');
  const citizenNotifId = makeId('notif');
  const batch = writeBatch(db);

  batch.set(doc(db, 'complaints', input.complaintId), complaintDoc);
  batch.set(doc(db, 'publicComplaints', input.complaintId), publicDoc);
  batch.set(doc(db, 'complaints', input.complaintId, 'events', eventId), {
    eventId,
    complaintId: input.complaintId,
    actorId: input.citizenId,
    actorRole: 'citizen',
    eventType: 'created',
    previousValue: 'none',
    newValue: 'submitted',
    notes: `Submitted to ${dept.name} (${scoring.priority.toUpperCase()} priority, score ${scoring.score}/100).`,
    isDemo: false,
    timestamp: serverTimestamp(),
  });
  batch.set(doc(db, 'notifications', citizenNotifId), {
    notificationId: citizenNotifId,
    recipientId: input.citizenId,
    complaintId: input.complaintId,
    title: 'Complaint Submitted',
    message: `"${input.title.slice(0, 60)}" was routed to ${dept.name}.`,
    type: 'info',
    read: false,
    createdAt: serverTimestamp(),
  });

  if (scoring.priority === 'critical') {
    const adminNotifId = makeId('notif');
    batch.set(doc(db, 'notifications', adminNotifId), {
      notificationId: adminNotifId,
      recipientId: 'admins',
      complaintId: input.complaintId,
      title: 'Critical Civic Issue Reported',
      message: `${input.title.slice(0, 80)} in ${input.location.ward}`,
      type: 'critical',
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return input.complaintId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `complaints/${input.complaintId}`);
  }
}

export async function followExistingComplaint(complaintId: string, followerUid: string): Promise<void> {
  const followId = `${complaintId}_${followerUid}`;
  try {
    await setDoc(doc(db, 'complaintFollowers', followId), {
      followId,
      complaintId,
      followerId: followerUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `complaintFollowers/${followId}`);
  }
}

export async function adminUpdateComplaint(params: {
  complaint: FullComplaintRecord;
  adminUid: string;
  departmentId?: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  priority?: ComplaintPriority;
  priorityScore?: number;
  priorityReasons?: string[];
  status?: ComplaintStatus;
  targetResolutionAtMs?: number;
  resolutionNotes?: string;
  rejectionReason?: string;
}): Promise<void> {
  const { complaint, adminUid } = params;
  const batch = writeBatch(db);
  const complaintUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const publicUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  let eventType: ComplaintEventRecord['eventType'] = 'assigned';
  let prevVal: string = complaint.status;
  let newVal: string = params.status ?? complaint.status;
  let notes = 'Updated by municipal administrator.';

  if (params.departmentId && params.departmentId !== complaint.departmentId) {
    complaintUpdates.departmentId = params.departmentId;
    publicUpdates.departmentId = params.departmentId;
    eventType = 'department_reassigned';
    prevVal = complaint.departmentId;
    newVal = params.departmentId;
    notes = `Department reassigned to ${params.departmentId}.`;
  }

  if (params.priority && params.priority !== complaint.priority) {
    complaintUpdates.priority = params.priority;
    complaintUpdates.priorityScore = params.priorityScore ?? complaint.priorityScore;
    complaintUpdates.priorityReasons = params.priorityReasons ?? [
      `Administrator set priority to ${params.priority}`,
      ...complaint.priorityReasons.slice(0, 4),
    ];
    publicUpdates.priority = params.priority;
    publicUpdates.priorityScore = params.priorityScore ?? complaint.priorityScore;
    eventType = 'priority_overridden';
    prevVal = complaint.priority;
    newVal = params.priority;
    notes = `Priority adjusted from ${complaint.priority} to ${params.priority}.`;
  }

  if (params.assignedWorkerId !== undefined && params.assignedWorkerId !== complaint.assignedWorkerId) {
    complaintUpdates.assignedWorkerId = params.assignedWorkerId;
    complaintUpdates.assignedWorkerName = params.assignedWorkerName || 'Field Officer';
    complaintUpdates.assignedAt = serverTimestamp();
    if (!params.status && complaint.status === 'submitted') {
      complaintUpdates.status = 'assigned';
      publicUpdates.status = 'assigned';
      newVal = 'assigned';
    }
    eventType = 'assigned';
    notes = `Assigned to field worker ${params.assignedWorkerName || params.assignedWorkerId}.`;
  }

  if (params.targetResolutionAtMs) {
    complaintUpdates.targetResolutionAt = Timestamp.fromMillis(params.targetResolutionAtMs);
  }

  if (params.status && params.status !== complaint.status) {
    complaintUpdates.status = params.status;
    publicUpdates.status = params.status;
    prevVal = complaint.status;
    newVal = params.status;
    if (params.status === 'resolved') {
      complaintUpdates.resolvedAt = serverTimestamp();
      publicUpdates.resolvedAt = serverTimestamp();
      if (params.resolutionNotes) complaintUpdates.resolutionNotes = params.resolutionNotes.slice(0, 1000);
      eventType = 'resolved';
      notes = params.resolutionNotes || 'Evidence verified and marked resolved by administrator.';
    } else if (params.status === 'rejected_spam') {
      complaintUpdates.rejectionReason = (params.rejectionReason || 'Marked invalid by administrator.').slice(0, 500);
      eventType = 'rejected_spam';
      notes = `Rejected: ${complaintUpdates.rejectionReason}`;
    }
  }

  batch.update(doc(db, 'complaints', complaint.complaintId), complaintUpdates);
  batch.update(doc(db, 'publicComplaints', complaint.complaintId), publicUpdates);

  const eventId = makeId('evt');
  batch.set(doc(db, 'complaints', complaint.complaintId, 'events', eventId), {
    eventId,
    complaintId: complaint.complaintId,
    actorId: adminUid,
    actorRole: 'admin',
    eventType,
    previousValue: String(prevVal).slice(0, 200),
    newValue: String(newVal).slice(0, 200),
    notes: notes.slice(0, 500),
    isDemo: complaint.isDemo,
    timestamp: serverTimestamp(),
  });

  // Notify citizen
  const citizenNotifId = makeId('notif');
  batch.set(doc(db, 'notifications', citizenNotifId), {
    notificationId: citizenNotifId,
    recipientId: complaint.citizenId,
    complaintId: complaint.complaintId,
    title:
      params.status === 'resolved'
        ? 'Issue Resolved — Verify Result'
        : params.status === 'rejected_spam'
        ? 'Complaint Closed'
        : 'Complaint Status Updated',
    message: `${complaint.title.slice(0, 70)}: ${notes.slice(0, 200)}`,
    type: params.status === 'resolved' ? 'success' : params.status === 'rejected_spam' ? 'warning' : 'info',
    read: false,
    createdAt: serverTimestamp(),
  });

  // Notify assigned worker if newly assigned or priority changed
  const workerTarget = params.assignedWorkerId || complaint.assignedWorkerId;
  if (workerTarget && (params.assignedWorkerId || params.priority)) {
    const workerNotifId = makeId('notif');
    batch.set(doc(db, 'notifications', workerNotifId), {
      notificationId: workerNotifId,
      recipientId: workerTarget,
      complaintId: complaint.complaintId,
      title: params.assignedWorkerId ? 'New Field Task Assigned' : 'Task Priority Updated',
      message: `${complaint.title.slice(0, 70)} (${complaint.location.ward})`,
      type: (params.priority ?? complaint.priority) === 'critical' ? 'critical' : 'info',
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

export async function workerStartWork(complaint: FullComplaintRecord, workerUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'complaints', complaint.complaintId), {
    status: 'in_progress',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicComplaints', complaint.complaintId), {
    status: 'in_progress',
    updatedAt: serverTimestamp(),
  });

  const eventId = makeId('evt');
  batch.set(doc(db, 'complaints', complaint.complaintId, 'events', eventId), {
    eventId,
    complaintId: complaint.complaintId,
    actorId: workerUid,
    actorRole: 'worker',
    eventType: 'work_started',
    previousValue: complaint.status,
    newValue: 'in_progress',
    notes: 'Field worker started on-site resolution work.',
    isDemo: complaint.isDemo,
    timestamp: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

export async function workerSubmitCompletion(params: {
  complaint: FullComplaintRecord;
  workerUid: string;
  afterImagePath: string;
  afterImageUrl: string;
  resolutionNotes: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'complaints', params.complaint.complaintId), {
    status: 'completion_requested',
    afterImagePath: params.afterImagePath.slice(0, 500),
    afterImageUrl: params.afterImageUrl.slice(0, 1200),
    resolutionNotes: params.resolutionNotes.trim().slice(0, 1000),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicComplaints', params.complaint.complaintId), {
    status: 'completion_requested',
    updatedAt: serverTimestamp(),
  });

  const eventId = makeId('evt');
  batch.set(doc(db, 'complaints', params.complaint.complaintId, 'events', eventId), {
    eventId,
    complaintId: params.complaint.complaintId,
    actorId: params.workerUid,
    actorRole: 'worker',
    eventType: 'completion_submitted',
    previousValue: params.complaint.status,
    newValue: 'completion_requested',
    notes: params.resolutionNotes.trim().slice(0, 500),
    isDemo: params.complaint.isDemo,
    timestamp: serverTimestamp(),
  });

  const notifId = makeId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    recipientId: 'admins',
    complaintId: params.complaint.complaintId,
    title: 'Resolution Evidence Ready for Review',
    message: `${params.complaint.title.slice(0, 70)} awaiting admin approval.`,
    type: 'info',
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${params.complaint.complaintId}`);
  }
}

export async function citizenConfirmResolution(complaint: FullComplaintRecord, citizenUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'complaints', complaint.complaintId), {
    citizenVerification: 'confirmed',
    updatedAt: serverTimestamp(),
  });
  const eventId = makeId('evt');
  batch.set(doc(db, 'complaints', complaint.complaintId, 'events', eventId), {
    eventId,
    complaintId: complaint.complaintId,
    actorId: citizenUid,
    actorRole: 'citizen',
    eventType: 'confirmed',
    previousValue: 'pending',
    newValue: 'confirmed',
    notes: 'Citizen verified that the issue has been resolved satisfactorily.',
    isDemo: complaint.isDemo,
    timestamp: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

export async function citizenDisputeResolution(
  complaint: FullComplaintRecord,
  citizenUid: string,
  reason: string
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 500);
  const batch = writeBatch(db);
  batch.update(doc(db, 'complaints', complaint.complaintId), {
    status: 'disputed',
    citizenVerification: 'disputed',
    disputeReason: cleanReason,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicComplaints', complaint.complaintId), {
    status: 'disputed',
    updatedAt: serverTimestamp(),
  });
  const eventId = makeId('evt');
  batch.set(doc(db, 'complaints', complaint.complaintId, 'events', eventId), {
    eventId,
    complaintId: complaint.complaintId,
    actorId: citizenUid,
    actorRole: 'citizen',
    eventType: 'disputed',
    previousValue: 'resolved',
    newValue: 'disputed',
    notes: cleanReason,
    isDemo: complaint.isDemo,
    timestamp: serverTimestamp(),
  });
  const notifId = makeId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    recipientId: 'admins',
    complaintId: complaint.complaintId,
    title: 'Resolution Disputed by Citizen',
    message: `${complaint.title.slice(0, 70)}: ${cleanReason.slice(0, 150)}`,
    type: 'warning',
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.complaintId}`);
  }
}

export async function adminProvisionUserRole(params: {
  targetUid: string;
  displayName: string;
  role: UserRole;
  departmentId?: string;
  actorUid: string;
}): Promise<void> {
  const { targetUid, displayName, role, departmentId, actorUid } = params;
  const batch = writeBatch(db);
  const dept = departmentId || 'general_municipal';

  batch.update(doc(db, 'users', targetUid), {
    role,
    ...(role === 'worker' ? { departmentId: dept } : {}),
    updatedAt: serverTimestamp(),
  });

  if (role === 'admin') {
    batch.set(doc(db, 'admins', targetUid), {
      uid: targetUid,
      grantedBy: actorUid,
      createdAt: serverTimestamp(),
    });
  } else if (role === 'worker') {
    batch.set(doc(db, 'workers', targetUid), {
      uid: targetUid,
      displayName: displayName.slice(0, 80),
      departmentId: dept,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.delete(doc(db, 'workers', targetUid));
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function adminSetUserDisabled(targetUid: string, disabled: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      disabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function fetchComplaintEvents(complaintId: string): Promise<ComplaintEventRecord[]> {
  const path = `complaints/${complaintId}/events`;
  try {
    const q = query(collection(db, 'complaints', complaintId, 'events'), orderBy('timestamp', 'desc'), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        eventId: (data.eventId as string) || d.id,
        complaintId: (data.complaintId as string) || complaintId,
        actorId: (data.actorId as string) || '',
        actorRole: (data.actorRole as UserRole) || 'citizen',
        eventType: data.eventType as ComplaintEventRecord['eventType'],
        previousValue: (data.previousValue as string) || '',
        newValue: (data.newValue as string) || '',
        notes: (data.notes as string) || '',
        isDemo: Boolean(data.isDemo),
        timestampMs: toMillis(data.timestamp),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfileRecord[]> {
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: (data.displayName as string) || 'User',
        email: (data.email as string) || '',
        role: (data.role as UserRole) || 'citizen',
        departmentId: data.departmentId as string | undefined,
        preferredLanguage: (data.preferredLanguage as 'en' | 'hi') || 'en',
        phone: data.phone as string | undefined,
        ward: data.ward as string | undefined,
        disabled: Boolean(data.disabled),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchWorkersAdmin(): Promise<WorkerRosterRecord[]> {
  try {
    const q = query(collection(db, 'workers'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: (data.displayName as string) || 'Field Officer',
        departmentId: (data.departmentId as string) || 'general_municipal',
        active: Boolean(data.active),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'workers');
  }
}

// ── Real-time Subscriptions ────────────────────────────────────────────

export function subscribePublicComplaints(onData: (items: PublicComplaintRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'publicComplaints'), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapPublicDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'publicComplaints');
    }
  );
}

export function subscribeCitizenComplaints(
  uid: string,
  onData: (items: FullComplaintRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'complaints'),
    where('citizenId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapComplaintDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'complaints');
    }
  );
}

export function subscribeWorkerComplaints(
  uid: string,
  onData: (items: FullComplaintRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'complaints'),
    where('assignedWorkerId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapComplaintDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'complaints');
    }
  );
}

export function subscribeAllComplaintsAdmin(onData: (items: FullComplaintRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'complaints'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapComplaintDoc(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'complaints');
    }
  );
}

export function subscribeNotifications(
  uid: string,
  isAdminUser: boolean,
  onData: (items: NotificationRecord[]) => void
): Unsubscribe {
  const qUser = query(
    collection(db, 'notifications'),
    where('recipientId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(30)
  );

  let userItems: NotificationRecord[] = [];
  let adminItems: NotificationRecord[] = [];

  const emit = () => {
    const merged = [...userItems, ...adminItems].sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(merged.slice(0, 40));
  };

  const unsubUser = onSnapshot(
    qUser,
    (snap) => {
      userItems = snap.docs.map((d) => {
        const data = d.data();
        return {
          notificationId: d.id,
          recipientId: data.recipientId as string,
          complaintId: data.complaintId as string | undefined,
          title: data.title as string,
          message: data.message as string,
          type: (data.type as NotificationRecord['type']) || 'info',
          read: Boolean(data.read),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );

  let unsubAdmin: Unsubscribe | null = null;
  if (isAdminUser) {
    const qAdmin = query(
      collection(db, 'notifications'),
      where('recipientId', '==', 'admins'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    unsubAdmin = onSnapshot(
      qAdmin,
      (snap) => {
        adminItems = snap.docs.map((d) => {
          const data = d.data();
          return {
            notificationId: d.id,
            recipientId: data.recipientId as string,
            complaintId: data.complaintId as string | undefined,
            title: data.title as string,
            message: data.message as string,
            type: (data.type as NotificationRecord['type']) || 'info',
            read: Boolean(data.read),
            createdAtMs: toMillis(data.createdAt),
          };
        });
        emit();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );
  }

  return () => {
    unsubUser();
    if (unsubAdmin) unsubAdmin();
  };
}

// ── Explicit Hackathon Demo Dataset Seeding & Removal ─────────────────

export async function seedDemoComplaints(adminUid: string): Promise<number> {
  const existingDemo = await getDocs(
    query(collection(db, 'complaints'), where('isDemo', '==', true), limit(1))
  );
  if (!existingDemo.empty) {
    return 0;
  }

  const demoFixtures: {
    id: string;
    title: string;
    description: string;
    category: ComplaintCategory;
    wardIdx: number;
    status: ComplaintStatus;
    priority: ComplaintPriority;
    score: number;
    img?: string;
    resolved?: boolean;
  }[] = [
    {
      id: 'demo_bhopal_pothole_01',
      title: '[DEMO] Deep road pothole at MP Nagar Zone II junction',
      description:
        'Demo record: Large asphalt crater near Zone II commercial lane causing two-wheeler braking hazards during evening traffic.',
      category: 'pothole',
      wardIdx: 1,
      status: 'submitted',
      priority: 'high',
      score: 68,
      img: '/src/assets/images/sample_pothole_road_1797141475502.jpg',
    },
    {
      id: 'demo_bhopal_garbage_02',
      title: '[DEMO] Uncollected waste bin overflow at Arera Colony E-4',
      description:
        'Demo record: Twin municipal bins overflowing onto sidewalk beside E-4 market corner for 36 hours.',
      category: 'garbage',
      wardIdx: 0,
      status: 'assigned',
      priority: 'medium',
      score: 52,
      img: '/src/assets/images/sample_garbage_point_1797141477257.jpg',
    },
    {
      id: 'demo_bhopal_water_03',
      title: '[DEMO] Drinking water main pipeline leak on Kolar Road',
      description:
        'Demo record: Pressurized valve leakage flooding service lane near Kolar Sector B intersection.',
      category: 'water_leakage',
      wardIdx: 3,
      status: 'in_progress',
      priority: 'critical',
      score: 86,
    },
    {
      id: 'demo_bhopal_light_04',
      title: '[DEMO] Unlit streetlight corridor along VIP Road Kohefiza',
      description:
        'Demo record: Three consecutive streetlight poles dark near lakeside stretch creating night visibility risk.',
      category: 'streetlight',
      wardIdx: 8,
      status: 'resolved',
      priority: 'medium',
      score: 48,
      img: '/src/assets/images/sample_streetlight_repair_1797141475663.jpg',
      resolved: true,
    },
    {
      id: 'demo_bhopal_drain_05',
      title: '[DEMO] Stormwater drain blockage near New Market TT Nagar',
      description:
        'Demo record: Silt and plastic buildup obstructing roadside drainage grate near TT Nagar bus stop.',
      category: 'drainage',
      wardIdx: 2,
      status: 'completion_requested',
      priority: 'high',
      score: 64,
    },
    {
      id: 'demo_bhopal_traffic_06',
      title: '[DEMO] Malfunctioning signal timer at Habibganj crossing',
      description:
        'Demo record: Pedestrian signal phase stuck on red during morning commuter peak hours.',
      category: 'traffic_infrastructure',
      wardIdx: 4,
      status: 'resolved',
      priority: 'high',
      score: 72,
      resolved: true,
    },
  ];

  const batch = writeBatch(db);
  for (const item of demoFixtures) {
    const ward = BHOPAL_WARDS[item.wardIdx];
    const dept = mapCategoryToDepartment(item.category);
    const nowMs = Date.now();

    const complaintDoc: Record<string, unknown> = {
      complaintId: item.id,
      citizenId: adminUid,
      citizenName: 'Demo Citizen Record',
      title: item.title,
      description: item.description,
      category: item.category,
      preferredLanguage: 'en',
      location: {
        lat: ward.lat,
        lng: ward.lng,
        address: `${ward.areaLabel}, Bhopal, MP`,
        ward: ward.name,
      },
      ...(item.img ? { imageUrl: item.img, imagePath: item.img } : {}),
      priority: item.priority,
      priorityScore: item.score,
      priorityReasons: ['Clearly labeled hackathon demonstration record'],
      status: item.status,
      citizenVerification: item.resolved ? 'confirmed' : 'pending',
      departmentId: dept.departmentId,
      assignedWorkerId: '',
      isDemo: true,
      targetResolutionAt: Timestamp.fromMillis(nowMs + dept.slaHours * 3600_000),
      ...(item.resolved ? { resolvedAt: serverTimestamp() } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const publicDoc: Record<string, unknown> = {
      complaintId: item.id,
      title: item.title,
      category: item.category,
      status: item.status,
      priority: item.priority,
      priorityScore: item.score,
      departmentId: dept.departmentId,
      ward: ward.name,
      areaLabel: ward.areaLabel,
      lat: ward.lat,
      lng: ward.lng,
      isDemo: true,
      ...(item.resolved ? { resolvedAt: serverTimestamp() } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const evtId = `evt_${item.id}`;
    batch.set(doc(db, 'complaints', item.id), complaintDoc);
    batch.set(doc(db, 'publicComplaints', item.id), publicDoc);
    batch.set(doc(db, 'complaints', item.id, 'events', evtId), {
      eventId: evtId,
      complaintId: item.id,
      actorId: adminUid,
      actorRole: 'admin',
      eventType: 'demo_seeded',
      previousValue: 'none',
      newValue: item.status,
      notes: 'Seeded clearly labeled demonstration record.',
      isDemo: true,
      timestamp: serverTimestamp(),
    });
  }

  // Ensure departments catalog is also populated
  for (const dept of DEPARTMENTS) {
    batch.set(doc(db, 'departments', dept.departmentId), {
      departmentId: dept.departmentId,
      name: dept.name,
      description: dept.description,
      slaHours: dept.slaHours,
    });
  }

  try {
    await batch.commit();
    return demoFixtures.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'complaints');
  }
}

export async function clearDemoComplaints(): Promise<number> {
  try {
    const demoSnap = await getDocs(
      query(collection(db, 'complaints'), where('isDemo', '==', true), limit(50))
    );
    let count = 0;
    for (const d of demoSnap.docs) {
      const evts = await getDocs(collection(db, 'complaints', d.id, 'events'));
      for (const e of evts.docs) {
        await deleteDoc(doc(db, 'complaints', d.id, 'events', e.id));
      }
      await deleteDoc(doc(db, 'publicComplaints', d.id));
      await deleteDoc(doc(db, 'complaints', d.id));
      count++;
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'complaints');
  }
}
