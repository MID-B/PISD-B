'use client';

import { Text, useLanguage } from '@/components/language';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Camera, CameraOff, CheckCircle2, LoaderCircle } from 'lucide-react';
import { RESET_EMAIL_KEY, RESET_EMAIL_VERIFIED_KEY, RESET_FACE_VERIFICATION_TOKEN_KEY } from '../resetFlow';
import { loadHumanModel, type FaceResult, type HumanModel } from '../human-model';

type ChallengeId = 'left' | 'right' | 'up' | 'down' | 'blink';
type ScanState = 'idle' | 'loading' | 'scanning' | 'submitting' | 'success' | 'failed' | 'error';
type ModalState = 'success' | 'failed' | null;

const REQUIRED_CHALLENGES = 2;
// The API accepts up to eight frames. More usable frames make the median
// identity score less sensitive to one poor frame (hair movement, blink, etc.).
const REQUIRED_MATCH_FRAMES = 8;
const CHALLENGE_HOLD_DURATION_MS = 250;
const BLINK_CONFIRMATION_FRAMES = 1;
const degreesToRadians = (degrees: number) => degrees * (Math.PI / 180);
const TURN_YAW_THRESHOLD = degreesToRadians(8);
const TILT_PITCH_THRESHOLD = degreesToRadians(7);
const CENTER_YAW_THRESHOLD = degreesToRadians(10);
const CENTER_PITCH_THRESHOLD = degreesToRadians(10);

const challengeDetails: Record<ChallengeId, { label: string; helper: string }> = {
  left: { label: 'Hadap kiri', helper: 'Putar wajah sedikit ke kiri.' },
  right: { label: 'Hadap kanan', helper: 'Putar wajah sedikit ke kanan.' },
  up: { label: 'Angkat kepala', helper: 'Angkat kepala sedikit.' },
  down: { label: 'Tundukkan kepala', helper: 'Tundukkan kepala sedikit.' },
  blink: { label: 'Kedip', helper: 'Kedipkan salah satu mata satu kali.' },
};
const challengeDetailsEnglish: Record<ChallengeId, { label: string; helper: string }> = {
  left: { label: 'Turn left', helper: 'Turn your face slightly left.' },
  right: { label: 'Turn right', helper: 'Turn your face slightly right.' },
  up: { label: 'Raise your head', helper: 'Raise your head slightly.' },
  down: { label: 'Lower your head', helper: 'Lower your head slightly.' },
  blink: { label: 'Blink', helper: 'Blink one eye once.' },
};

function getChallengeDetails(challenge: ChallengeId, language: 'id' | 'en') {
  return language === 'en' ? challengeDetailsEnglish[challenge] : challengeDetails[challenge];
}

function shuffleChallenges(): ChallengeId[] {
  const values: ChallengeId[] = ['left', 'right', 'up', 'down', 'blink'];
  for (let index = values.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [values[index], values[target]] = [values[target], values[index]];
  }
  return values.slice(0, REQUIRED_CHALLENGES);
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value)
    && value.length > 0
    && value.every((item) => typeof item === 'number' && Number.isFinite(item));
}

function readFaceLighting(video: HTMLVideoElement, canvas: HTMLCanvasElement): number | null {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return null;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  try {
    const sampleSize = 24;
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const cropWidth = video.videoWidth * 0.5;
    const cropHeight = video.videoHeight * 0.8;
    context.drawImage(
      video,
      (video.videoWidth - cropWidth) / 2,
      (video.videoHeight - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      sampleSize,
      sampleSize,
    );
    const pixels = context.getImageData(0, 0, sampleSize, sampleSize).data;
    let luminance = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      luminance += (0.2126 * pixels[index]) + (0.7152 * pixels[index + 1]) + (0.0722 * pixels[index + 2]);
    }
    return luminance / (pixels.length / 4);
  } catch {
    return null;
  }
}

export default function FaceVerificationPage() {
  const router = useRouter();
  const language = useLanguage();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lightingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightingSampleRef = useRef<{ checkedAt: number; value: number | null }>({ checkedAt: 0, value: null });
  const streamRef = useRef<MediaStream | null>(null);
  const humanRef = useRef<HumanModel | null>(null);
  const frameRef = useRef<number | null>(null);
  const latestEmbeddingRef = useRef<number[] | null>(null);
  const verificationEmbeddingsRef = useRef<number[][]>([]);
  const verificationStartedRef = useRef(false);
  const detectingRef = useRef(false);
  const challengeOrderRef = useRef<ChallengeId[]>([]);
  const completedRef = useRef<ChallengeId[]>([]);
  const challengeStartedAtRef = useRef<number | null>(null);
  const challengeFramesRef = useRef(0);
  const horizontalCalibrationRef = useRef<{ challenge: 'left' | 'right'; direction: 'positive' | 'negative' } | null>(null);
  const mountedRef = useRef(true);
  const scanAttemptRef = useRef(0);

  const [scanState, setScanState] = useState<ScanState>('idle');
  const [challengeOrder, setChallengeOrder] = useState<ChallengeId[]>([]);
  const [completedChallenges, setCompletedChallenges] = useState<ChallengeId[]>([]);
  const [prompt, setPrompt] = useState('Tekan Scanning untuk mengaktifkan kamera.');
  const [errorMessage, setErrorMessage] = useState('');
  const [faceStatus, setFaceStatus] = useState('Kamera belum aktif');
  const [cameraPositionReady, setCameraPositionReady] = useState(false);
  const cameraPositionReadyRef = useRef(false);
  const [modalState, setModalState] = useState<ModalState>(null);
  const [modalMessage, setModalMessage] = useState('');
  const [isAuthorized, setIsAuthorized] = useState(false);

  const stopCamera = useCallback(() => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    detectingRef.current = false;
  }, []);

  const completePasswordReset = useCallback(async (embeddings: number[][]) => {
    stopCamera();
    setScanState('submitting');
    setFaceStatus('Wajah terdeteksi. Memeriksa kecocokan…');
    setErrorMessage('');
    latestEmbeddingRef.current = null;
    const email = window.localStorage.getItem(RESET_EMAIL_KEY);
    if (!email) {
      setScanState('failed');
      setModalMessage('Reset session expired. Please enter your email again.');
      setModalState('failed');
      return;
    }

    try {
      const response = await fetch('/api/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify-face', email, embeddings }),
      });
      const result = await response.json() as { error?: string; code?: string; verificationToken?: string };
      if (!response.ok) {
        setScanState('failed');
        setModalMessage(result.error ?? 'Your face could not be verified. Please scan again.');
        setModalState('failed');
        return;
      }
      if (!result.verificationToken) throw new Error('Face verification could not be confirmed.');

      window.sessionStorage.setItem(RESET_FACE_VERIFICATION_TOKEN_KEY, result.verificationToken);
      setScanState('success');
      setFaceStatus('Wajah berhasil diverifikasi.');
      setModalMessage('Please click the OKE button to proceed with the password reset.');
      setModalState('success');
    } catch {
      setScanState('failed');
      setModalMessage('The reset service could not be reached. Please check your connection and try again.');
      setModalState('failed');
    }
  }, [stopCamera]);

  const checkFrame = useCallback((result: FaceResult) => {
    const setPositionReady = (ready: boolean) => {
      if (cameraPositionReadyRef.current === ready) return;
      cameraPositionReadyRef.current = ready;
      setCameraPositionReady(ready);
    };
    const video = videoRef.current;
    if (video && Date.now() - lightingSampleRef.current.checkedAt >= 500) {
      const canvas = lightingCanvasRef.current ?? document.createElement('canvas');
      lightingCanvasRef.current = canvas;
      lightingSampleRef.current = {
        checkedAt: Date.now(),
        value: readFaceLighting(video, canvas),
      };
    }
    const lightingIsLow = lightingSampleRef.current.value !== null && lightingSampleRef.current.value < 48;
    const face = result.face[0];
    const gestures = result.gesture.map((entry) => String(entry.gesture));
    if (result.face.length !== 1 || !face) {
      if (result.face.length > 1) verificationEmbeddingsRef.current = [];
      setPositionReady(false);
      setFaceStatus(result.face.length > 1
        ? 'Hanya satu wajah boleh terlihat.'
        : lightingIsLow
          ? 'Cahaya kurang memadai. Pindah ke tempat yang lebih terang.'
          : 'Posisikan satu wajah ke dalam bingkai kamera.');
      challengeStartedAtRef.current = null;
      challengeFramesRef.current = 0;
      return;
    }

    const confidence = Math.round((face.faceScore ?? face.boxScore ?? 0) * 100);
    if (lightingIsLow && confidence < 60) {
      setPositionReady(false);
      setFaceStatus('Cahaya kurang memadai. Pindah ke tempat yang lebih terang.');
      challengeStartedAtRef.current = null;
      challengeFramesRef.current = 0;
      return;
    }
    const box = face.boxRaw;
    if (box && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) {
      const [left, top, width, height] = box;
      const centerX = left + width / 2;
      const centerY = top + height / 2;
      // Portrait phone cameras frame the face wider relative to the source
      // image than the landscape laptop preview. Keep the laptop limit intact,
      // while allowing a closer, still usable face crop on mobile.
      const maxFaceWidth = video && video.videoHeight > video.videoWidth ? 0.74 : 0.62;
      let positioningHint = '';
      if (width < 0.17) positioningHint = 'Dekatkan wajah sedikit ke kamera.';
      else if (width > maxFaceWidth) positioningHint = 'Menjauh sedikit dari kamera.';
      else if (!cameraPositionReadyRef.current && (centerX < 0.37 || centerX > 0.63 || centerY < 0.28 || centerY > 0.72)) {
        positioningHint = 'Posisikan wajah tepat di tengah.';
      }

      if (positioningHint) {
        setPositionReady(false);
        setFaceStatus(positioningHint);
        challengeStartedAtRef.current = null;
        challengeFramesRef.current = 0;
        return;
      }
    }

    // Match HRMS attendance: allow liveness motion to be detected at 50%
    // confidence. Identity embeddings still require 60% confidence below.
    if (confidence < 50) {
      setPositionReady(false);
      setFaceStatus(lightingIsLow
        ? 'Cahaya kurang memadai. Pindah ke tempat yang lebih terang.'
        : 'Pastikan wajah terlihat jelas dan kamera fokus.');
      challengeStartedAtRef.current = null;
      challengeFramesRef.current = 0;
      return;
    }
    if (!isNumberArray(face.embedding)) {
      setPositionReady(false);
      setFaceStatus('Model belum menghasilkan data wajah. Pastikan kamera dan model selesai dimuat.');
      challengeStartedAtRef.current = null;
      challengeFramesRef.current = 0;
      return;
    }

    setPositionReady(true);
    latestEmbeddingRef.current = face.embedding;
    setFaceStatus('Wajah terdeteksi. Ikuti instruksi liveness di kamera.');
    const target = challengeOrderRef.current.find((challenge) => !completedRef.current.includes(challenge));
    const yaw = face.rotation?.angle.yaw ?? 0;
    const pitch = face.rotation?.angle.pitch ?? 0;
    const centered = gestures.includes('facing center')
      || (Math.abs(yaw) <= CENTER_YAW_THRESHOLD && Math.abs(pitch) <= CENTER_PITCH_THRESHOLD);

    // Like HRMS attendance, collect stable identity frames throughout the
    // scan, including while liveness challenges are being completed. Only
    // submit them after liveness passes, so reset authorization still requires
    // both a face match and the existing live-person challenges.
    if (centered && confidence >= 50 && isNumberArray(face.embedding) && !verificationStartedRef.current) {
      verificationEmbeddingsRef.current = [...verificationEmbeddingsRef.current, face.embedding]
        .slice(-REQUIRED_MATCH_FRAMES);
    }

    if (!target) {
      if (centered && !verificationStartedRef.current) {
        setFaceStatus(`Wajah stabil. Memeriksa kecocokan (${verificationEmbeddingsRef.current.length}/${REQUIRED_MATCH_FRAMES})…`);
        if (verificationEmbeddingsRef.current.length >= REQUIRED_MATCH_FRAMES) {
          verificationStartedRef.current = true;
          void completePasswordReset(verificationEmbeddingsRef.current);
        }
      } else if (!centered) {
        setFaceStatus(`Hadap lurus ke kamera. Frame terkumpul: ${verificationEmbeddingsRef.current.length}/${REQUIRED_MATCH_FRAMES}.`);
      }
      return;
    }

    const horizontalDirection = yaw >= TURN_YAW_THRESHOLD
      ? 'positive'
      : yaw <= -TURN_YAW_THRESHOLD ? 'negative' : null;
    let detected = false;

    if (target === 'blink') {
      detected = gestures.some((gesture) => gesture.startsWith('blink'));
    } else if (target === 'left' || target === 'right') {
      if (horizontalDirection) {
        const calibration = horizontalCalibrationRef.current;
        if (!calibration) detected = true;
        else {
          const expected = target === calibration.challenge
            ? calibration.direction
            : calibration.direction === 'positive' ? 'negative' : 'positive';
          detected = horizontalDirection === expected;
        }
      }
    } else if (target === 'up') {
      detected = gestures.includes('head up') || pitch <= -TILT_PITCH_THRESHOLD;
    } else {
      detected = gestures.includes('head down') || pitch >= TILT_PITCH_THRESHOLD;
    }

    let confirmed = false;
    if (!detected) {
      challengeStartedAtRef.current = null;
      challengeFramesRef.current = 0;
    } else if (target === 'blink') {
      challengeFramesRef.current += 1;
      confirmed = challengeFramesRef.current >= BLINK_CONFIRMATION_FRAMES;
    } else {
      challengeStartedAtRef.current ??= Date.now();
      confirmed = Date.now() - challengeStartedAtRef.current >= CHALLENGE_HOLD_DURATION_MS;
    }

    if (confirmed && !completedRef.current.includes(target)) {
      if ((target === 'left' || target === 'right') && horizontalDirection && !horizontalCalibrationRef.current) {
        horizontalCalibrationRef.current = { challenge: target, direction: horizontalDirection };
      }
      const nextCompleted = [...completedRef.current, target];
      completedRef.current = nextCompleted;
      setCompletedChallenges(nextCompleted);
      challengeStartedAtRef.current = null;
      challengeFramesRef.current = 0;
      const nextTarget = challengeOrderRef.current.find((challenge) => !nextCompleted.includes(challenge));
      if (nextTarget) {
        const details = getChallengeDetails(nextTarget, language);
        setPrompt(`${details.label}: ${details.helper}`);
      }
      else {
        setPrompt('Hadap lurus ke kamera dan tahan sebentar.');
      }
    }
  }, [completePasswordReset, language, stopCamera]);

  const startDetection = useCallback(() => {
    const loop = async () => {
      const video = videoRef.current;
      if (!video || !humanRef.current || !streamRef.current || !mountedRef.current) return;
      if (!detectingRef.current && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        detectingRef.current = true;
        try {
          checkFrame(await humanRef.current.detect(video));
        } catch {
          setErrorMessage('Model wajah gagal memproses kamera. Coba mulai lagi.');
        } finally {
          detectingRef.current = false;
        }
      }
      if (streamRef.current && mountedRef.current) frameRef.current = window.requestAnimationFrame(loop);
    };
    frameRef.current = window.requestAnimationFrame(loop);
  }, [checkFrame]);

  const startScan = useCallback(async () => {
    const scanAttempt = ++scanAttemptRef.current;
    stopCamera();
    setModalState(null);
    setModalMessage('');
    setErrorMessage('');
    latestEmbeddingRef.current = null;
    verificationEmbeddingsRef.current = [];
    verificationStartedRef.current = false;
    setCompletedChallenges([]);
    completedRef.current = [];
    cameraPositionReadyRef.current = false;
    setCameraPositionReady(false);
    lightingSampleRef.current = { checkedAt: 0, value: null };
    challengeStartedAtRef.current = null;
    challengeFramesRef.current = 0;
    horizontalCalibrationRef.current = null;
    const order = shuffleChallenges();
    challengeOrderRef.current = order;
    setChallengeOrder(order);
    const firstChallenge = getChallengeDetails(order[0], language);
    setPrompt(`${firstChallenge.label}: ${firstChallenge.helper}`);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScanState('error');
      setErrorMessage('Browser ini tidak mendukung akses kamera.');
      return;
    }

    try {
      setScanState('loading');
      setFaceStatus('Menyiapkan kamera dan model wajah…');
      const streamPromise = navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      }).then((stream) => {
        if (scanAttempt !== scanAttemptRef.current || !mountedRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return null;
        }
        streamRef.current = stream;
        return stream;
      });
      const [human, stream] = await Promise.all([loadHumanModel(), streamPromise]);
      if (!stream) return;
      if (scanAttempt !== scanAttemptRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      humanRef.current = human;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (!mountedRef.current || scanAttempt !== scanAttemptRef.current) return;
      setScanState('scanning');
      setFaceStatus('Kamera aktif. Ikuti instruksi yang muncul.');
      startDetection();
    } catch (error) {
      if (scanAttempt !== scanAttemptRef.current) return;
      scanAttemptRef.current += 1;
      stopCamera();
      setScanState('error');
      const message = error instanceof Error ? error.message : String(error);
      console.error('Face verification could not start:', error);
      const errorName = error instanceof DOMException ? error.name : '';
      if (errorName === 'NotAllowedError' || /permission|notallowed/i.test(message)) {
        setErrorMessage('Izin kamera belum diberikan. Izinkan akses kamera di browser lalu coba lagi.');
      } else if (errorName === 'NotFoundError' || /no camera|device not found/i.test(message)) {
        setErrorMessage('Kamera tidak ditemukan. Sambungkan atau pilih kamera yang tersedia lalu coba lagi.');
      } else if (errorName === 'NotReadableError' || /could not start video source/i.test(message)) {
        setErrorMessage('Kamera sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.');
      } else {
        setErrorMessage('Model wajah gagal dimuat. Periksa koneksi internet dan dukungan WebGL browser.');
      }
    }
  }, [language, startDetection, stopCamera]);

  useEffect(() => {
    mountedRef.current = true;
    const email = window.localStorage.getItem(RESET_EMAIL_KEY)?.trim().toLowerCase();
    const verifiedEmail = window.sessionStorage.getItem(RESET_EMAIL_VERIFIED_KEY)?.trim().toLowerCase();
    if (!email || verifiedEmail !== email) {
      router.replace('/forgot-password');
    } else {
      setIsAuthorized(true);
    }
    return () => {
      mountedRef.current = false;
      stopCamera();
    };
  }, [router, stopCamera]);

  useEffect(() => {
    if (!isAuthorized) return;
    // Prepare the browser model while the user reads the scan instructions.
    // The actual camera permission is still requested only after Scan is clicked.
    void loadHumanModel().catch(() => {});
  }, [isAuthorized, loadHumanModel]);

  const activeChallenge = challengeOrder.find((challenge) => !completedChallenges.includes(challenge));
  const challengeDetails = activeChallenge ? getChallengeDetails(activeChallenge, language) : null;
  const scanningPrompt = cameraPositionReady && challengeDetails
    ? `${challengeDetails.label}: ${challengeDetails.helper}`
    : cameraPositionReady && challengeOrder.length > 0
      ? (language === 'en' ? 'Face the camera and hold still briefly.' : 'Hadap lurus ke kamera dan tahan sebentar.')
      : faceStatus || prompt;
  const compactCamera = scanState === 'success' || scanState === 'failed' || scanState === 'error';
  const cameraDiameter = compactCamera ? 'min(48vw, 24dvh, 215px)' : 'min(82vw, 45dvh, 430px)';

  if (!isAuthorized) return <main className="fixed inset-0 bg-[#f5f7fb]" aria-busy="true" />;

  return (
    <main className="min-h-screen bg-[#f5f7fb] px-4 py-8 text-[#172033] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1440px]">
        <section className="rounded-2xl border border-[#9bb4ff] bg-white p-5 shadow-[0_4px_18px_rgba(27,53,102,0.04)] sm:p-7">
          <p className="mb-2 text-base font-medium text-[#1769ff]"><Text>Secure identity scan</Text></p>
          <h1 className="text-xl font-bold tracking-[-0.35px] text-black sm:text-2xl"><Text>Facial verification and liveness action</Text></h1>
          <p className="mt-2 text-sm leading-6 text-[#202124]"><Text>Please complete the facial verification to finish the password reset process</Text></p>
        </section>

        <section className="mx-auto mt-12 w-full max-w-3xl overflow-hidden rounded-2xl border border-[#91aaff] bg-white shadow-[0_4px_18px_rgba(27,53,102,0.06)]">
          <div className="flex h-11 items-center justify-between bg-[#e9edfb] px-5">
            <div>
              <p className="text-[10px] font-medium uppercase tracking-wide text-[#3778ff]"><Text>Live identity input</Text></p>
              <p className="text-xs font-bold text-[#1b3767]"><Text>Camera verification</Text></p>
            </div>
            <span className="rounded-full border border-[#d5def2] bg-white px-3 py-0.5 text-[10px] font-medium uppercase text-[#1b3767]">
              <Text dynamic>{scanState === 'loading' || scanState === 'submitting' ? 'Memeriksa' : scanState === 'scanning' ? 'Memindai' : scanState === 'success' ? 'Terverifikasi' : scanState === 'failed' || scanState === 'error' ? 'Gagal' : 'Siap'}</Text>
            </span>
          </div>

          <div className="flex min-h-[500px] flex-col items-center justify-between px-5 py-8 sm:min-h-[560px] sm:py-12">
            <div
              className={`relative mx-auto shrink-0 transition-all duration-500 ${compactCamera ? 'p-3 sm:p-4' : 'p-5 sm:p-7'}`}
              style={{ width: cameraDiameter, height: cameraDiameter, flex: '0 0 auto' }}
            >
              <div className="absolute inset-3 rounded-full border border-[#a8c2ff]/50 shadow-[0_0_44px_rgba(27,53,102,0.18)]" />
              <div className="absolute inset-7 rounded-full border border-[#9dc7ff]/70" />
              <div className="relative grid size-full place-items-center overflow-hidden rounded-full border-2 border-[#a8c2ff] bg-[#101e36] shadow-[0_0_0_10px_rgba(36,113,213,0.08),0_0_42px_rgba(61,113,255,0.3)]">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`absolute inset-0 size-full origin-center scale-x-[-1] rounded-full object-cover transition duration-500 ${scanState === 'scanning' ? 'opacity-100' : 'opacity-25'}`}
                />
                {scanState !== 'scanning' && (
                  <div className="relative z-10 max-w-[245px] px-5 text-center text-white">
                    {scanState === 'success' ? <CheckCircle2 className="mx-auto" size={28} /> : scanState === 'failed' ? <Ban className="mx-auto" size={28} /> : scanState === 'loading' || scanState === 'submitting' ? <LoaderCircle className="mx-auto animate-spin" size={28} /> : <Camera className="mx-auto" size={28} />}
                    <p className="mt-3 text-sm font-bold"><Text dynamic>{scanState === 'success' ? 'Face verified' : scanState === 'failed' ? 'Face verification failed' : scanState === 'loading' ? 'Menyiapkan kamera' : scanState === 'submitting' ? 'Memeriksa kecocokan wajah' : 'Camera not yet active'}</Text></p>
                    <p className="mt-1 text-xs font-semibold text-[#c5cede]"><Text dynamic>{scanState === 'success' ? 'Wajah berhasil diverifikasi.' : scanState === 'failed' ? 'Silakan periksa email atau pindai wajah kembali.' : scanState === 'loading' ? 'Memuat kamera dan model wajah…' : scanState === 'submitting' ? 'Tunggu sebentar…' : 'Click Scanning to grant camera access and load the model'}</Text></p>
                  </div>
                )}
                {scanState === 'scanning' && (
                  <>
                    <div className="pointer-events-none absolute inset-[9%] rounded-full border-2 border-[#9dc7ff] shadow-[0_0_22px_rgba(71,166,255,0.7)]" />
                    {cameraPositionReady && activeChallenge && (
                      <div className="absolute inset-x-[18%] top-3 rounded-lg border border-white/20 bg-[#061326]/85 px-2 py-1.5 text-center text-white shadow-lg">
                        <p className="text-[8px] font-bold uppercase tracking-[0.14em] text-[#9ed1ff]"><Text>Liveness </Text>{completedChallenges.length + 1}/{challengeOrder.length}</p>
                        <p className="mt-0.5 text-xs font-bold"><Text dynamic>{getChallengeDetails(activeChallenge, language).label}</Text></p>
                        <p className="mt-0.5 text-[10px] leading-3 text-[#dcefff]"><Text dynamic>{getChallengeDetails(activeChallenge, language).helper}</Text></p>
                      </div>
                    )}
                    <p className="pointer-events-none absolute inset-x-[18%] bottom-4 rounded-lg bg-[#061326]/85 px-2 py-1.5 text-center text-[10px] font-semibold text-white"><Text dynamic>{faceStatus}</Text></p>
                  </>
                )}
              </div>
            </div>

            <div className="mt-8 min-h-5 text-center text-xs font-medium text-[#52617d]" role="status" aria-live="polite">
              <Text dynamic>{scanState === 'scanning' ? scanningPrompt : scanState === 'submitting' ? faceStatus : ''}</Text>
            </div>
            {errorMessage && <p className="mt-1 text-center text-xs font-semibold text-red-600"><Text dynamic>{errorMessage}</Text></p>}

            <div className="mt-5 flex w-full flex-col-reverse flex-wrap items-center justify-center gap-4 sm:flex-row">
              {scanState === 'loading' || scanState === 'scanning' || scanState === 'submitting' ? (
                <button
                  type="button"
                  onClick={() => {
                    scanAttemptRef.current += 1;
                    stopCamera();
                    verificationStartedRef.current = false;
                    verificationEmbeddingsRef.current = [];
                    completedRef.current = [];
                    challengeStartedAtRef.current = null;
                    challengeFramesRef.current = 0;
                    setCompletedChallenges([]);
                    setErrorMessage('');
                    setPrompt('Tekan Scanning untuk mengaktifkan kamera.');
                    setFaceStatus('Kamera belum aktif');
                    setScanState('idle');
                  }}
                  disabled={scanState === 'submitting'}
                  className="inline-flex min-w-[190px] items-center justify-center gap-3 rounded-lg bg-[#dc3048] px-5 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#c3263d] disabled:cursor-wait disabled:opacity-75"
                >
                  <CameraOff size={24} /> <Text dynamic>Cancel Scanning</Text>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => { stopCamera(); router.push('/forgot-password'); }}
                    className="inline-flex min-w-[190px] items-center justify-center gap-3 rounded-lg bg-[#dc3048] px-5 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#c3263d]"
                  >
                    <Ban size={24} /> <Text>BACK</Text>
                  </button>
                  {scanState === 'success' ? (
                    <button
                      type="button"
                      disabled
                      className="inline-flex min-w-[190px] items-center justify-center gap-3 rounded-lg bg-[#1762f5] px-5 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0e53dc]"
                    >
                      <CheckCircle2 size={24} /> <Text>Verified</Text>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startScan()}
                      className="inline-flex min-w-[190px] items-center justify-center gap-3 rounded-lg bg-[#1762f5] px-5 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0e53dc]"
                    >
                      <Camera size={24} />
                      <Text dynamic>{scanState === 'error' || scanState === 'failed' ? 'Try again' : 'Scanning'}</Text>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>

      {modalState && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-white/55 px-4 backdrop-blur-md" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="face-result-title"
            aria-describedby="face-result-description"
            className="flex min-h-[420px] w-full max-w-3xl flex-col items-center justify-center rounded-2xl border border-[#cbd5e1] bg-white px-6 py-12 text-center shadow-[0_12px_50px_rgba(15,35,66,0.12)] sm:min-h-[480px] sm:px-12"
          >
            <div className={`grid size-14 place-items-center rounded-full ${modalState === 'success' ? 'bg-[#d1fae5] text-[#059669]' : 'bg-[#ff4b55] text-white'}`}>
              {modalState === 'success' ? <CheckCircle2 size={27} /> : <Ban size={27} />}
            </div>
            <h2 id="face-result-title" className="mt-8 text-3xl font-bold tracking-tight text-black sm:text-4xl">
              <Text dynamic>{modalState === 'success' ? 'Face Verification Success' : 'Face Verification Failed'}</Text>
            </h2>
            <p id="face-result-description" className="mt-4 max-w-2xl text-sm leading-6 text-[#202124]">
              <Text dynamic>{modalMessage}</Text>
            </p>
            <button
              type="button"
              onClick={() => {
                if (modalState === 'success') {
                  router.replace('/forgot-password/face-verification/update-password');
                } else {
                  setModalState(null);
                  setScanState('idle');
                  setErrorMessage('');
                  setCompletedChallenges([]);
                  completedRef.current = [];
                  setPrompt('Tekan Scanning untuk mencoba verifikasi wajah lagi.');
                }
              }}
              className="mt-16 w-full max-w-[264px] rounded-xl bg-[#3B6FF5] px-8 py-5 text-sm font-extrabold tracking-wider text-white shadow-[0_8px_25px_rgba(59,111,245,0.4)] transition hover:bg-[#2B5CE5] active:scale-[0.99]"
            >
              <Text>OKE
            </Text></button>
          </section>
        </div>
      )}
    </main>
  );
}
