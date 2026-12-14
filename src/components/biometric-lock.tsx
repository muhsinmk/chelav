"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { clearAllUserDataAction } from "@/app/actions/finance";
import {
  clearOfflineMetaProfile,
  clearOfflineOutboxForUser,
} from "@/lib/offline-queue";
import { cn, formatDate } from "@/lib/utils";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { LogoMark } from "./ui/logo";
import { Badge, Button, Input, Skeleton } from "./ui/primitives";
import {
  getActionErrorMessage,
  isOfflineNow,
  SaveStatusNotice,
} from "./ui/save-status";

export type IdleTimeoutMinutes = 0 | 1 | 5 | 15;

export interface RegisteredDevice {
  id: string;
  deviceName: string;
  transports: string[];
  createdAt: string;
}

interface BiometricStatusResponse {
  enabled: boolean;
  biometricEnabled: boolean;
  passwordEnabled: boolean;
  hasPassword: boolean;
  needsBackupPinSetup?: boolean;
  recentOAuth?: boolean;
  idleTimeoutMinutes: IdleTimeoutMinutes;
  unlocked: boolean;
  unlockExpiresAt: number | null;
  credentials: RegisteredDevice[];
}

interface BiometricHint {
  enabled: boolean;
  biometricEnabled?: boolean;
  passwordEnabled?: boolean;
  idleTimeoutMinutes: IdleTimeoutMinutes;
}

interface BiometricSecurityContextValue {
  enabled: boolean;
  biometricEnabled: boolean;
  passwordEnabled: boolean;
  platformAvailable: boolean | null;
  webAuthnSupported: boolean | null;
  credentialsCount: number;
  userEmail: string;
  status: BiometricStatusResponse | null;
  securityStatusLoaded: boolean;
  securityPromptOpen: boolean;
  openSecurityModal: () => void;
  lockNow: () => void;
  updateSecurityStatus: (next: BiometricStatusResponse) => void;
  refreshSecurityStatus: () => void;
  setPromptActive: (active: boolean) => void;
  requestActionVerification: (opts: {
    title: string;
    subtitle: string;
    onSuccess: () => void;
  }) => void;
}

const BiometricSecurityContext = createContext<BiometricSecurityContextValue>({
  enabled: false,
  biometricEnabled: false,
  passwordEnabled: false,
  platformAvailable: null,
  webAuthnSupported: null,
  credentialsCount: 0,
  userEmail: "",
  status: null,
  securityStatusLoaded: false,
  securityPromptOpen: false,
  openSecurityModal: () => {},
  lockNow: () => {},
  updateSecurityStatus: () => {},
  refreshSecurityStatus: () => {},
  setPromptActive: () => {},
  requestActionVerification: ({ onSuccess }) => onSuccess(),
});

export function useBiometricSecurity() {
  return useContext(BiometricSecurityContext);
}

const TIMEOUT_CHOICES: { value: IdleTimeoutMinutes; label: string }[] = [
  { value: 0, label: "On app close" },
  { value: 1, label: "1 min idle" },
  { value: 5, label: "5 min idle" },
  { value: 15, label: "15 min idle" },
];

function hintKey(email: string) {
  return `chelav_biometric_hint:${email.trim().toLowerCase()}`;
}

function sessionUnlockKey(email: string) {
  return `chelav_biometric_session_unlocked:${email.trim().toLowerCase()}`;
}

function lastActiveKey(email: string) {
  return `chelav_biometric_last_active:${email.trim().toLowerCase()}`;
}

function onboardingSessionKey(email: string) {
  return `chelav_security_onboarding_session:${email.trim().toLowerCase()}`;
}

function onboardingDismissKey(email: string) {
  return `chelav_security_onboarding_dismissed:${email.trim().toLowerCase()}`;
}

function readOnboardingDismissed(email: string): boolean {
  if (typeof window === "undefined" || !email) return false;
  try {
    return (
      window.sessionStorage.getItem(onboardingSessionKey(email)) === "1" ||
      window.localStorage.getItem(onboardingDismissKey(email)) === "1"
    );
  } catch {
    return false;
  }
}

function writeOnboardingDismissed(email: string, permanent: boolean) {
  if (typeof window === "undefined" || !email) return;
  try {
    window.sessionStorage.setItem(onboardingSessionKey(email), "1");
    if (permanent) {
      window.localStorage.setItem(onboardingDismissKey(email), "1");
    }
  } catch {
    // Ignore storage errors
  }
}

function readHint(email: string): BiometricHint | null {
  if (typeof window === "undefined" || !email) return null;
  try {
    const raw = window.localStorage.getItem(hintKey(email));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BiometricHint>;
    if (typeof parsed.enabled !== "boolean") return null;
    const t = parsed.idleTimeoutMinutes;
    const idleTimeoutMinutes: IdleTimeoutMinutes =
      t === 0 || t === 1 || t === 5 || t === 15 ? t : 0;
    return {
      enabled: parsed.enabled,
      biometricEnabled: parsed.biometricEnabled,
      passwordEnabled: parsed.passwordEnabled,
      idleTimeoutMinutes,
    };
  } catch {
    return null;
  }
}

function writeHint(email: string, hint: BiometricHint) {
  if (typeof window === "undefined" || !email) return;
  try {
    window.localStorage.setItem(hintKey(email), JSON.stringify(hint));
  } catch {
    // Ignore storage quota errors
  }
}

function readSessionUnlocked(email: string): boolean {
  if (typeof window === "undefined" || !email) return false;
  try {
    return window.sessionStorage.getItem(sessionUnlockKey(email)) === "1";
  } catch {
    return false;
  }
}

function writeSessionUnlocked(email: string, unlocked: boolean) {
  if (typeof window === "undefined" || !email) return;
  try {
    if (unlocked) {
      window.sessionStorage.setItem(sessionUnlockKey(email), "1");
    } else {
      window.sessionStorage.removeItem(sessionUnlockKey(email));
    }
  } catch {
    // Ignore storage errors
  }
}

function readLastActive(email: string): number {
  if (typeof window === "undefined" || !email) return 0;
  try {
    const raw = window.localStorage.getItem(lastActiveKey(email));
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeLastActive(email: string, ts: number) {
  if (typeof window === "undefined" || !email) return;
  try {
    window.localStorage.setItem(lastActiveKey(email), String(ts));
  } catch {
    // Ignore storage errors
  }
}

function extractFriendlyWebAuthnError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    if (err.name === "NotAllowedError") {
      return "Biometric verification was cancelled or timed out.";
    }
    if (err.name === "InvalidStateError") {
      return "This device is already registered for Chelav.";
    }
    if (err.name === "SecurityError") {
      return "WebAuthn requires HTTPS or localhost to verify biometrics.";
    }
    if (err.message) return err.message;
  }
  return fallback;
}

const emptySubscribe = () => () => {};

async function authenticateBiometricsRequest(): Promise<{
  unlockExpiresAt: number | null;
}> {
  const optRes = await fetch("/api/webauthn/auth/options", {
    method: "POST",
  });
  const optJson = await optRes.json();
  if (!optRes.ok) {
    throw new Error(
      optJson?.error || "Could not start biometric verification."
    );
  }

  const assertion = await startAuthentication({ optionsJSON: optJson });

  const verifyRes = await fetch("/api/webauthn/auth/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ response: assertion }),
  });
  const verifyJson = await verifyRes.json();
  if (!verifyRes.ok || !verifyJson?.ok) {
    throw new Error(verifyJson?.error || "Biometric verification failed.");
  }
  return { unlockExpiresAt: verifyJson.unlockExpiresAt ?? null };
}

async function verifyPasswordRequest(
  password: string,
  signal?: AbortSignal
): Promise<{
  ok: boolean;
  status: number;
  unlockExpiresAt: number | null;
  error?: string;
}> {
  const res = await fetch("/api/webauthn/password/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
    signal,
  });
  const json = await res.json();
  return {
    ok: Boolean(res.ok && json?.ok),
    status: res.status,
    unlockExpiresAt: json?.unlockExpiresAt ?? null,
    error: json?.error,
  };
}

export function BiometricLockGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const userEmail = session?.user?.email?.trim().toLowerCase() ?? "";

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [webAuthnSupported, setWebAuthnSupported] = useState<boolean | null>(
    null
  );
  const [platformAvailable, setPlatformAvailable] = useState<boolean | null>(
    null
  );
  const [status, setStatus] = useState<BiometricStatusResponse | null>(null);
  const [locked, setLocked] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [pendingVerify, setPendingVerify] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [autoCheckingPassword, setAutoCheckingPassword] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [recoveryPin, setRecoveryPin] = useState("");
  const [recoveryPinConfirm, setRecoveryPinConfirm] = useState("");
  const [showRecoveryPin, setShowRecoveryPin] = useState(false);
  const [savingRecoveryPin, setSavingRecoveryPin] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const hiddenAtRef = useRef<number | null>(null);
  const lastActiveRef = useRef<number>(0);
  const promptActiveRef = useRef<boolean>(false);
  const unlockingRef = useRef<boolean>(false);
  const autoPromptAttemptedRef = useRef<boolean>(false);
  const autoCheckSeqRef = useRef<number>(0);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const appWrapperRef = useRef<HTMLDivElement>(null);
  const verifyCallbackRef = useRef<(() => void) | null>(null);
  const onboardingShownRef = useRef<boolean>(false);

  const localHint = mounted && userEmail ? readHint(userEmail) : null;
  const sessionHasUnlock =
    mounted && userEmail ? readSessionUnlocked(userEmail) : false;

  const biometricActive = Boolean(
    status
      ? status.biometricEnabled && status.credentials.length > 0
      : (localHint?.biometricEnabled ?? localHint?.enabled)
  );
  const passwordActive = Boolean(
    status
      ? status.passwordEnabled && status.hasPassword
      : localHint?.passwordEnabled
  );
  const canBiometricUnlock = Boolean(
    biometricActive && webAuthnSupported !== false
  );
  const canUnlockAny = Boolean(canBiometricUnlock || passwordActive);

  // Immediate pre-paint lock decision from local hint on fresh launch
  const hintSuggestsLock = Boolean(
    mounted &&
    userEmail &&
    canUnlockAny &&
    localHint?.enabled &&
    !sessionHasUnlock &&
    !status
  );

  const isLocked = canUnlockAny ? locked || hintSuggestsLock : false;
  const activeAuthPrompt = isLocked || pendingVerify !== null;
  const isActionVerify = !isLocked && pendingVerify !== null;
  const needsBackupPinSetup = Boolean(
    status ? status.needsBackupPinSetup : biometricActive && !passwordActive
  );

  const cancelActionVerification = () => {
    autoCheckSeqRef.current += 1;
    autoPromptAttemptedRef.current = false;
    verifyCallbackRef.current = null;
    setPendingVerify(null);
    setUnlockPassword("");
    setUnlockError(null);
    setAutoCheckingPassword(false);
  };

  const lockNow = (notifyServer = true) => {
    if (!userEmail) return;
    writeSessionUnlocked(userEmail, false);
    setUnlockError(null);
    setLocked(true);
    if (notifyServer) {
      fetch("/api/webauthn/lock", {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    }
  };

  // Check WebAuthn & platform authenticator support on mount
  useEffect(() => {
    let active = true;
    async function checkSupport() {
      const supported = Boolean(
        typeof window !== "undefined" &&
        window.isSecureContext &&
        typeof window.PublicKeyCredential !== "undefined"
      );
      if (active) setWebAuthnSupported(supported);

      if (
        !supported ||
        typeof window.PublicKeyCredential
          .isUserVerifyingPlatformAuthenticatorAvailable !== "function"
      ) {
        if (active) setPlatformAvailable(false);
        return;
      }
      try {
        const available =
          await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (active) setPlatformAvailable(available);
      } catch {
        if (active) setPlatformAvailable(false);
      }
    }
    checkSupport();
    return () => {
      active = false;
    };
  }, []);

  // Load authoritative biometric status when signed in
  useEffect(() => {
    if (!userEmail) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    async function loadStatus(attempt = 0) {
      try {
        const res = await fetch("/api/webauthn/status", {
          cache: "no-store",
        });
        if (cancelled) return;
        if (!res.ok) {
          if (attempt === 0) {
            retryTimer = setTimeout(() => {
              if (!cancelled) void loadStatus(1);
            }, 1500);
          }
          return;
        }
        const data = (await res.json()) as BiometricStatusResponse;
        if (cancelled) return;
        setStatus(data);
        writeHint(userEmail, {
          enabled: data.enabled,
          biometricEnabled: data.biometricEnabled,
          passwordEnabled: data.passwordEnabled,
          idleTimeoutMinutes: data.idleTimeoutMinutes,
        });

        if (!data.enabled) {
          setLocked(false);
          writeSessionUnlocked(userEmail, false);
          return;
        }

        const timeoutMs = data.idleTimeoutMinutes * 60 * 1000;
        const hasSessionUnlock = readSessionUnlocked(userEmail);
        const storedLastActive = readLastActive(userEmail);
        const now = Date.now();

        if (data.idleTimeoutMinutes === 0) {
          if (!hasSessionUnlock) {
            setLocked(true);
            if (data.unlocked) {
              fetch("/api/webauthn/lock", {
                method: "POST",
                keepalive: true,
              }).catch(() => {});
            }
          } else {
            setLocked(false);
          }
          return;
        }

        const idleExpired =
          storedLastActive > 0 && now - storedLastActive >= timeoutMs;
        // Require sessionStorage unlock (`hasSessionUnlock`) so closing & reopening
        // the browser tab or PWA always requires fresh biometric unlock.
        if (data.unlocked && !idleExpired && hasSessionUnlock) {
          writeSessionUnlocked(userEmail, true);
          lastActiveRef.current = now;
          writeLastActive(userEmail, now);
          setLocked(false);
        } else {
          writeSessionUnlocked(userEmail, false);
          setLocked(true);
          if (data.unlocked) {
            fetch("/api/webauthn/lock", {
              method: "POST",
              keepalive: true,
            }).catch(() => {});
          }
        }
      } catch {
        // Retry once after a transient error before leaving the session unblocked
        if (!cancelled && attempt === 0) {
          retryTimer = setTimeout(() => {
            if (!cancelled) void loadStatus(1);
          }, 1500);
        }
      }
    }
    void loadStatus(0);
    return () => {
      cancelled = true;
      if (retryTimer !== null) clearTimeout(retryTimer);
    };
  }, [userEmail, refreshTick]);

  // Keep `inert` attribute synchronized on the blurred background content while locked
  useEffect(() => {
    if (!userEmail || status) {
      delete document.documentElement.dataset.chelavLockPending;
    }
  }, [userEmail, status]);

  useEffect(() => {
    const el = appWrapperRef.current;
    if (!el) return;
    if (isLocked) {
      el.setAttribute("inert", "");
    } else {
      el.removeAttribute("inert");
    }
  }, [isLocked]);

  // Idle timeout, screen lock & visibilitychange listeners
  useEffect(() => {
    const enabled = Boolean(status ? status.enabled : localHint?.enabled);
    if (!userEmail || !enabled || !canUnlockAny || isLocked) {
      return;
    }

    const timeoutMinutes =
      status?.idleTimeoutMinutes ?? localHint?.idleTimeoutMinutes ?? 0;
    const timeoutMs = timeoutMinutes * 60 * 1000;
    const now = Date.now();
    lastActiveRef.current = now;
    writeLastActive(userEmail, now);

    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerLock = () => {
      writeSessionUnlocked(userEmail, false);
      setUnlockError(null);
      setLocked(true);
      fetch("/api/webauthn/lock", {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    };

    const scheduleIdleCheck = () => {
      if (idleTimer) clearTimeout(idleTimer);
      if (timeoutMinutes <= 0) return;
      idleTimer = setTimeout(() => {
        if (Date.now() - lastActiveRef.current >= timeoutMs) {
          triggerLock();
        }
      }, timeoutMs + 100);
    };

    const recordActivity = () => {
      const ts = Date.now();
      if (ts - lastActiveRef.current < 5000) return;
      lastActiveRef.current = ts;
      writeLastActive(userEmail, ts);
      scheduleIdleCheck();
    };

    const onVisibilityChange = () => {
      if (promptActiveRef.current) return;
      if (document.visibilityState === "hidden") {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === "visible") {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (!readSessionUnlocked(userEmail)) {
          triggerLock();
          return;
        }
        const nowTs = Date.now();
        const elapsedSinceActivity = nowTs - lastActiveRef.current;
        const elapsedSinceHidden = hiddenAt ? nowTs - hiddenAt : 0;
        if (
          timeoutMinutes > 0 &&
          (elapsedSinceActivity >= timeoutMs || elapsedSinceHidden >= timeoutMs)
        ) {
          triggerLock();
          return;
        }
        lastActiveRef.current = nowTs;
        writeLastActive(userEmail, nowTs);
        scheduleIdleCheck();
      }
    };

    const onPageHide = () => {
      if (promptActiveRef.current) return;
      hiddenAtRef.current = Date.now();
    };

    const onFreeze = () => {
      if (promptActiveRef.current) return;
      hiddenAtRef.current = Date.now();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (promptActiveRef.current) return;
      if (!event.persisted) return;
      const elapsedSinceActivity = Date.now() - lastActiveRef.current;
      const hasSession = readSessionUnlocked(userEmail);
      if (
        !hasSession ||
        (timeoutMinutes > 0 && elapsedSinceActivity >= timeoutMs)
      ) {
        triggerLock();
      }
    };

    scheduleIdleCheck();
    const events: (keyof WindowEventMap)[] = [
      "pointerdown",
      "keydown",
      "touchstart",
      "scroll",
    ];
    for (const evt of events) {
      window.addEventListener(evt, recordActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("freeze", onFreeze);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      for (const evt of events) {
        window.removeEventListener(evt, recordActivity);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      document.removeEventListener("freeze", onFreeze);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [
    userEmail,
    status,
    localHint?.enabled,
    localHint?.idleTimeoutMinutes,
    canUnlockAny,
    isLocked,
  ]);

  const markSessionUnlocked = (unlockExpiresAt: number | null) => {
    autoCheckSeqRef.current += 1;
    autoPromptAttemptedRef.current = false;
    const now = Date.now();
    lastActiveRef.current = now;
    writeLastActive(userEmail, now);
    writeSessionUnlocked(userEmail, true);
    setUnlockPassword("");
    setUnlockError(null);
    setAutoCheckingPassword(false);
    setLocked(false);
    setPendingVerify(null);
    setStatus((prev) =>
      prev
        ? {
            ...prev,
            unlocked: true,
            unlockExpiresAt,
          }
        : prev
    );
    const onVerified = verifyCallbackRef.current;
    verifyCallbackRef.current = null;
    onVerified?.();
  };

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlocking || autoCheckingPassword || !unlockPassword) return;
    autoCheckSeqRef.current += 1;
    setAutoCheckingPassword(false);
    unlockingRef.current = true;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const result = await verifyPasswordRequest(unlockPassword);
      if (!result.ok) {
        throw new Error(result.error || "Incorrect password or PIN.");
      }
      markSessionUnlocked(result.unlockExpiresAt);
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : "Password verification failed."
      );
    } finally {
      promptActiveRef.current = false;
      unlockingRef.current = false;
      setUnlocking(false);
    }
  };

  const runBiometricUnlock = async ({
    isAuto = false,
  }: { isAuto?: boolean } = {}) => {
    if (unlockingRef.current || promptActiveRef.current) return;
    unlockingRef.current = true;
    setUnlocking(true);
    if (!isAuto) setUnlockError(null);
    promptActiveRef.current = true;
    try {
      const { unlockExpiresAt } = await authenticateBiometricsRequest();
      markSessionUnlocked(unlockExpiresAt);
    } catch (err) {
      // When an automatic prompt is canceled or blocked before user gesture (e.g. iOS Safari),
      // stay silent so the user isn't shown a false error and can tap Unlock or type password cleanly.
      const isSilentAutoDismiss =
        isAuto &&
        err instanceof Error &&
        (err.name === "NotAllowedError" ||
          err.name === "AbortError" ||
          err.name === "SecurityError");
      if (!isSilentAutoDismiss) {
        setUnlockError(
          extractFriendlyWebAuthnError(
            err,
            "Biometric verification failed. Please try again."
          )
        );
      }
    } finally {
      promptActiveRef.current = false;
      unlockingRef.current = false;
      setUnlocking(false);
    }
  };

  // Automatically trigger biometric verification or focus password input when locked or verifying an action
  useEffect(() => {
    if (!activeAuthPrompt) {
      autoPromptAttemptedRef.current = false;
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const triggerWhenVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        if (cancelled || document.visibilityState !== "visible") return;
        if (
          canBiometricUnlock &&
          status !== null &&
          webAuthnSupported === true &&
          platformAvailable === true &&
          !needsBackupPinSetup &&
          !autoPromptAttemptedRef.current &&
          !unlockingRef.current &&
          !promptActiveRef.current
        ) {
          autoPromptAttemptedRef.current = true;
          unlockingRef.current = true;
          setUnlocking(true);
          promptActiveRef.current = true;
          try {
            const { unlockExpiresAt } = await authenticateBiometricsRequest();
            if (cancelled) return;
            autoCheckSeqRef.current += 1;
            const now = Date.now();
            lastActiveRef.current = now;
            writeLastActive(userEmail, now);
            writeSessionUnlocked(userEmail, true);
            setUnlockPassword("");
            setUnlockError(null);
            setAutoCheckingPassword(false);
            setLocked(false);
            setPendingVerify(null);
            setStatus((prev) =>
              prev ? { ...prev, unlocked: true, unlockExpiresAt } : prev
            );
            const onVerified = verifyCallbackRef.current;
            verifyCallbackRef.current = null;
            onVerified?.();
          } catch (err) {
            if (cancelled) return;
            const isSilentAutoDismiss =
              err instanceof Error &&
              (err.name === "NotAllowedError" ||
                err.name === "AbortError" ||
                err.name === "SecurityError");
            if (!isSilentAutoDismiss) {
              setUnlockError(
                extractFriendlyWebAuthnError(
                  err,
                  "Biometric verification failed. Please try again."
                )
              );
            }
          } finally {
            promptActiveRef.current = false;
            unlockingRef.current = false;
            if (!cancelled) setUnlocking(false);
          }
        } else if (
          passwordActive &&
          (!canBiometricUnlock || platformAvailable !== true)
        ) {
          passwordInputRef.current?.focus({ preventScroll: true });
        }
      }, 140);
    };

    triggerWhenVisible();
    document.addEventListener("visibilitychange", triggerWhenVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", triggerWhenVisible);
    };
  }, [
    activeAuthPrompt,
    canBiometricUnlock,
    passwordActive,
    platformAvailable,
    needsBackupPinSetup,
    status,
    webAuthnSupported,
    userEmail,
  ]);

  // Auto-verify after a deliberate typing pause. A longer debounce prevents
  // ordinary pauses between words/PIN groups from checking partial passwords.
  useEffect(() => {
    if (!activeAuthPrompt || !passwordActive || unlockPassword.length < 4) {
      return;
    }
    const controller = new AbortController();
    const seq = (autoCheckSeqRef.current += 1);
    const timer = setTimeout(async () => {
      if (unlockingRef.current || seq !== autoCheckSeqRef.current) return;
      setAutoCheckingPassword(true);
      try {
        const result = await verifyPasswordRequest(
          unlockPassword,
          controller.signal
        );
        if (seq !== autoCheckSeqRef.current) return;
        if (!result.ok) {
          if (result.status === 429 && result.error) {
            setUnlockError(result.error);
          } else if (result.status === 401) {
            setUnlockError(
              "That password or PIN doesn’t match. Keep typing or try again."
            );
          }
          return;
        }
        autoCheckSeqRef.current += 1;
        autoPromptAttemptedRef.current = false;
        const now = Date.now();
        lastActiveRef.current = now;
        writeLastActive(userEmail, now);
        writeSessionUnlocked(userEmail, true);
        setUnlockPassword("");
        setUnlockError(null);
        setLocked(false);
        setPendingVerify(null);
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                unlocked: true,
                unlockExpiresAt: result.unlockExpiresAt,
              }
            : prev
        );
        const onVerified = verifyCallbackRef.current;
        verifyCallbackRef.current = null;
        onVerified?.();
      } catch {
        // Ignore aborts and transient checks while user continues typing
      } finally {
        if (seq === autoCheckSeqRef.current) {
          setAutoCheckingPassword(false);
        }
      }
    }, 900);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeAuthPrompt, passwordActive, unlockPassword, userEmail]);

  // Prompt first-time / unprotected users upon login to configure an App Password or Biometrics
  const needsOnboardingPrompt = Boolean(
    mounted &&
    userEmail &&
    status &&
    !status.enabled &&
    !status.hasPassword &&
    status.credentials.length === 0 &&
    !isLocked &&
    !modalOpen &&
    pendingVerify === null &&
    pathname !== "/settings" &&
    !readOnboardingDismissed(userEmail)
  );

  useEffect(() => {
    if (!needsOnboardingPrompt || onboardingShownRef.current) {
      return;
    }
    const timer = setTimeout(() => {
      onboardingShownRef.current = true;
      setOnboardingOpen(true);
    }, 240);
    return () => clearTimeout(timer);
  }, [needsOnboardingPrompt]);

  const handleStatusUpdated = (next: BiometricStatusResponse) => {
    setStatus(next);
    writeHint(userEmail, {
      enabled: next.enabled,
      biometricEnabled: next.biometricEnabled,
      passwordEnabled: next.passwordEnabled,
      idleTimeoutMinutes: next.idleTimeoutMinutes,
    });
    if (next.enabled) {
      const now = Date.now();
      lastActiveRef.current = now;
      writeLastActive(userEmail, now);
      writeSessionUnlocked(userEmail, true);
    } else {
      writeSessionUnlocked(userEmail, false);
    }
  };

  return (
    <BiometricSecurityContext.Provider
      value={{
        enabled: canUnlockAny,
        biometricEnabled: Boolean(
          status?.biometricEnabled && (status?.credentials.length ?? 0) > 0
        ),
        passwordEnabled: Boolean(
          status?.passwordEnabled && status?.hasPassword
        ),
        platformAvailable,
        webAuthnSupported,
        credentialsCount: status?.credentials.length ?? 0,
        userEmail,
        status,
        securityStatusLoaded: status !== null,
        securityPromptOpen: Boolean(
          activeAuthPrompt ||
          modalOpen ||
          onboardingOpen ||
          needsOnboardingPrompt
        ),
        openSecurityModal: () => setModalOpen(true),
        lockNow: () => {
          setModalOpen(false);
          cancelActionVerification();
          lockNow(true);
        },
        updateSecurityStatus: handleStatusUpdated,
        refreshSecurityStatus: () => setRefreshTick((n) => n + 1),
        setPromptActive: (active) => {
          promptActiveRef.current = active;
        },
        requestActionVerification: (opts) => {
          if (!canUnlockAny) {
            opts.onSuccess();
            return;
          }
          autoCheckSeqRef.current += 1;
          autoPromptAttemptedRef.current = false;
          verifyCallbackRef.current = opts.onSuccess;
          setUnlockPassword("");
          setUnlockError(null);
          setAutoCheckingPassword(false);
          setPendingVerify({
            title: opts.title,
            subtitle: opts.subtitle,
          });
        },
      }}
    >
      <div
        ref={appWrapperRef}
        aria-hidden={isLocked ? "true" : undefined}
        className={cn(
          "chelav-lock-content transition-[filter] duration-200",
          isLocked && "pointer-events-none select-none blur-xl"
        )}
      >
        {children}
      </div>

      {activeAuthPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="biometric-lock-title"
          className={cn(
            "fixed inset-0 flex min-h-[100dvh] justify-center overflow-y-auto overscroll-contain",
            isActionVerify
              ? "z-[95] items-end bg-black/70 p-0 pt-[env(safe-area-inset-top)] backdrop-blur-md sm:items-center sm:p-4"
              : "z-[100] items-stretch bg-background/95 p-0 backdrop-blur-2xl sm:items-center sm:p-6"
          )}
        >
          {!isActionVerify && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 overflow-hidden"
            >
              <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand-600/20 blur-3xl sm:h-96 sm:w-96" />
              <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-orange-500/10 blur-3xl sm:h-96 sm:w-96" />
            </div>
          )}

          {isActionVerify && (
            <div
              className="fixed inset-0"
              onClick={() => {
                if (!unlocking) cancelActionVerification();
              }}
            />
          )}

          <div
            className={cn(
              "nav-view-enter relative flex w-full flex-col overflow-hidden text-center",
              isActionVerify
                ? "sheet my-0 rounded-t-[28px] px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 shadow-2xl sm:my-auto sm:max-w-sm sm:rounded-[30px] sm:p-7"
                : "min-h-[100dvh] justify-between px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2.25rem,calc(env(safe-area-inset-top)+1.25rem))] sm:sheet sm:my-auto sm:min-h-0 sm:max-w-[400px] sm:justify-center sm:rounded-[32px] sm:border sm:border-border/80 sm:p-8 sm:shadow-[0_24px_80px_-16px_rgba(0,0,0,0.65)]"
            )}
          >
            {isActionVerify ? (
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden"
              />
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-0 hidden h-px bg-gradient-to-r from-transparent via-white/30 to-transparent sm:block"
              />
            )}

            {isActionVerify && (
              <button
                type="button"
                disabled={unlocking}
                onClick={cancelActionVerification}
                aria-label="Cancel verification"
                className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center sm:flex-none">
              <div className="relative mx-auto flex w-fit items-center justify-center">
                <span
                  aria-hidden="true"
                  className="logo-halo-pulse absolute -inset-2 rounded-[22px] bg-brand-500/30 blur-lg"
                />
                <LogoMark
                  animated
                  className="relative h-14 w-14 rounded-[16px] shadow-lg shadow-brand-600/30 ring-1 ring-white/15 sm:h-12 sm:w-12"
                />
              </div>

              <div className="mt-5 space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-500/25 bg-brand-500/10 px-3 py-1 text-[11px] font-semibold text-brand-500 dark:text-brand-300">
                  <Lock className="h-3 w-3" />
                  <span>
                    {isActionVerify ? "Security Check" : "Vault Locked"}
                  </span>
                </div>
                <h2
                  id="biometric-lock-title"
                  className="text-2xl font-bold tracking-tight text-foreground sm:text-xl"
                >
                  {isActionVerify ? pendingVerify.title : "Unlock Chelav"}
                </h2>
                <p className="mx-auto max-w-[260px] text-xs leading-relaxed text-muted-foreground">
                  {isActionVerify
                    ? pendingVerify.subtitle
                    : canBiometricUnlock && passwordActive
                      ? "Use biometrics or enter your app PIN to continue."
                      : canBiometricUnlock
                        ? "Verify with Face ID / Fingerprint to continue."
                        : "Enter your app PIN or password to continue."}
                </p>
                {!isActionVerify && userEmail && (
                  <div className="mx-auto inline-flex max-w-full items-center gap-1.5 rounded-full border border-border/60 bg-background/50 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span className="truncate">{userEmail}</span>
                  </div>
                )}
              </div>

              {unlockError && (
                <div
                  role="alert"
                  className="mt-4 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-left text-xs font-medium text-rose-500 dark:text-rose-400"
                >
                  {unlockError}
                </div>
              )}

              <div className="mt-6 space-y-3">
                {canBiometricUnlock && (
                  <button
                    type="button"
                    onClick={() => void runBiometricUnlock({ isAuto: false })}
                    disabled={unlocking}
                    className="btn-red flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl px-5 text-sm font-semibold shadow-lg shadow-brand-600/20 transition-all duration-150 hover:opacity-95 active:scale-[0.985] disabled:opacity-60 sm:h-11 sm:rounded-full"
                  >
                    <Fingerprint className="h-5 w-5" />
                    <span>
                      {unlocking
                        ? "Verifying..."
                        : isActionVerify
                          ? "Verify with Biometrics"
                          : "Unlock with Biometrics"}
                    </span>
                  </button>
                )}

                {passwordActive && (
                  <form onSubmit={handlePasswordUnlock} className="space-y-3">
                    {canBiometricUnlock && (
                      <div className="flex items-center gap-2.5 py-0.5 text-[11px] text-muted-foreground">
                        <span className="h-px flex-1 bg-border/70" />
                        <span>or enter backup PIN / password</span>
                        <span className="h-px flex-1 bg-border/70" />
                      </div>
                    )}
                    <div className="relative flex items-center">
                      <KeyRound
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 h-4 w-4 text-muted-foreground/80"
                      />
                      <Input
                        ref={passwordInputRef}
                        type={showUnlockPassword ? "text" : "password"}
                        value={unlockPassword}
                        onChange={(e) => {
                          setUnlockPassword(e.target.value);
                          setAutoCheckingPassword(false);
                          if (unlockError) setUnlockError(null);
                        }}
                        placeholder={
                          canBiometricUnlock
                            ? "Backup PIN or password"
                            : "Enter PIN or password"
                        }
                        autoComplete="current-password"
                        enterKeyHint="go"
                        disabled={unlocking}
                        className={cn(
                          "h-12 rounded-2xl border-border/80 bg-background/70 pl-10 pr-11 text-center text-sm shadow-inner transition-colors focus-visible:border-brand-500/70 sm:h-11 sm:rounded-full",
                          !showUnlockPassword &&
                            unlockPassword.length > 0 &&
                            "tracking-[0.22em]"
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => setShowUnlockPassword((v) => !v)}
                        aria-label={
                          showUnlockPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        {showUnlockPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={
                        unlocking || autoCheckingPassword || !unlockPassword
                      }
                      className={cn(
                        "flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 text-sm font-semibold transition-all duration-150 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50 sm:h-11 sm:rounded-full",
                        canBiometricUnlock
                          ? "orb text-foreground hover:bg-accent/70"
                          : "btn-red shadow-lg shadow-brand-600/20 hover:opacity-95"
                      )}
                    >
                      {autoCheckingPassword || unlocking ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <KeyRound className="h-4 w-4" />
                      )}
                      <span>
                        {autoCheckingPassword || unlocking
                          ? "Verifying..."
                          : isActionVerify
                            ? "Verify & Show"
                            : "Unlock"}
                      </span>
                    </button>
                  </form>
                )}

                {!passwordActive && status !== null && needsBackupPinSetup && (
                  <div className="space-y-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-left">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                      No backup PIN set for PC access
                    </p>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Biometric keys from another device cannot unlock directly
                      in this browser. Set a backup PIN so you can unlock from
                      any PC or browser.
                    </p>

                    {status.recentOAuth ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (savingRecoveryPin) return;
                          if (recoveryPin.length < 4) {
                            setRecoveryError(
                              "Backup PIN must be at least 4 characters."
                            );
                            return;
                          }
                          if (recoveryPin !== recoveryPinConfirm) {
                            setRecoveryError("Backup PINs do not match.");
                            return;
                          }
                          if (isOfflineNow()) {
                            setRecoveryError(
                              "You are offline — reconnect and try again."
                            );
                            return;
                          }
                          setRecoveryError(null);
                          setSavingRecoveryPin(true);
                          try {
                            const res = await fetch("/api/webauthn/recover", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                appPassword: recoveryPin,
                              }),
                            });
                            const json = await res.json();
                            if (!res.ok || !json?.ok) {
                              throw new Error(
                                json?.error || "Failed to save backup PIN."
                              );
                            }
                            setRecoveryPin("");
                            setRecoveryPinConfirm("");
                            writeHint(userEmail, {
                              enabled: Boolean(json.enabled),
                              biometricEnabled: Boolean(json.biometricEnabled),
                              passwordEnabled: Boolean(json.passwordEnabled),
                              idleTimeoutMinutes:
                                json.idleTimeoutMinutes ??
                                status.idleTimeoutMinutes,
                            });
                            setStatus((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    enabled: Boolean(json.enabled),
                                    biometricEnabled: Boolean(
                                      json.biometricEnabled
                                    ),
                                    passwordEnabled: true,
                                    hasPassword: true,
                                    needsBackupPinSetup: false,
                                    unlocked: true,
                                    unlockExpiresAt:
                                      json.unlockExpiresAt ?? null,
                                  }
                                : prev
                            );
                            markSessionUnlocked(json.unlockExpiresAt ?? null);
                          } catch (err) {
                            setRecoveryError(
                              getActionErrorMessage(
                                err,
                                "Failed to save backup PIN."
                              )
                            );
                          } finally {
                            setSavingRecoveryPin(false);
                          }
                        }}
                        className="space-y-2"
                      >
                        <div className="relative">
                          <Input
                            type={showRecoveryPin ? "text" : "password"}
                            value={recoveryPin}
                            onChange={(e) => {
                              setRecoveryPin(e.target.value);
                              if (recoveryError) setRecoveryError(null);
                            }}
                            placeholder="New backup PIN (min 4 chars)"
                            minLength={4}
                            maxLength={64}
                            autoComplete="new-password"
                            disabled={savingRecoveryPin}
                            className="pr-9 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setShowRecoveryPin((v) => !v)}
                            aria-label={
                              showRecoveryPin ? "Hide PIN" : "Show PIN"
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                          >
                            {showRecoveryPin ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <Input
                          type={showRecoveryPin ? "text" : "password"}
                          value={recoveryPinConfirm}
                          onChange={(e) => {
                            setRecoveryPinConfirm(e.target.value);
                            if (recoveryError) setRecoveryError(null);
                          }}
                          placeholder="Confirm backup PIN"
                          minLength={4}
                          maxLength={64}
                          autoComplete="new-password"
                          disabled={savingRecoveryPin}
                          className="text-xs"
                        />
                        <SaveStatusNotice
                          isPending={savingRecoveryPin}
                          label="Saving backup PIN & unlocking..."
                          error={recoveryError}
                        />
                        <Button
                          type="submit"
                          size="sm"
                          className="w-full"
                          loading={savingRecoveryPin}
                          disabled={
                            !recoveryPin || !recoveryPinConfirm || unlocking
                          }
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Save Backup PIN &amp; Unlock</span>
                        </Button>
                      </form>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full"
                        disabled={unlocking}
                        onClick={() => {
                          writeSessionUnlocked(userEmail, false);
                          void signIn(
                            "google",
                            { callbackUrl: "/" },
                            { prompt: "login" }
                          );
                        }}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Verify Google &amp; Set Backup PIN</span>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mx-auto mt-5 w-full max-w-sm shrink-0">
              {isActionVerify ? (
                <button
                  type="button"
                  disabled={unlocking}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground disabled:opacity-40"
                  onClick={cancelActionVerification}
                >
                  <span>Keep Hidden</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => {
                    writeSessionUnlocked(userEmail, false);
                    void clearOfflineOutboxForUser(userEmail);
                    void clearOfflineMetaProfile(userEmail);
                    void signOut({ callbackUrl: "/login" });
                  }}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <BiometricSecurityModal onClose={() => setModalOpen(false)} />
      )}

      {onboardingOpen && !isLocked && (
        <SecuritySetupOnboardingModal
          onDismiss={(permanent) => {
            writeOnboardingDismissed(userEmail, permanent);
            setOnboardingOpen(false);
          }}
        />
      )}
    </BiometricSecurityContext.Provider>
  );
}

export function SecuritySettingsPanel({
  section = "all",
}: {
  section?: "all" | "lock" | "data";
} = {}) {
  const showLockSection = section === "all" || section === "lock";
  const showDataSection = section === "all" || section === "data";
  const {
    userEmail,
    webAuthnSupported,
    platformAvailable,
    status,
    lockNow,
    updateSecurityStatus: onStatusUpdated,
    refreshSecurityStatus: onRefresh,
    setPromptActive: onPromptActiveChange,
  } = useBiometricSecurity();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pendingCredDelete, setPendingCredDelete] =
    useState<RegisteredDevice | null>(null);
  const [confirmPasswordRemove, setConfirmPasswordRemove] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("");
  const [bioBackupPin, setBioBackupPin] = useState("");
  const [bioBackupPinConfirm, setBioBackupPinConfirm] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [editingPassword, setEditingPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const credentials = status?.credentials ?? [];
  const biometricEnabled = Boolean(
    status?.biometricEnabled && credentials.length > 0
  );
  const passwordEnabled = Boolean(
    status?.passwordEnabled && status?.hasPassword
  );
  const hasPassword = Boolean(status?.hasPassword);
  const anyEnabled = biometricEnabled || passwordEnabled;
  const idleTimeoutMinutes = status?.idleTimeoutMinutes ?? 5;

  const registerDevice = async (enableLock: boolean) => {
    if (busy || webAuthnSupported !== true) return;
    if (enableLock && !hasPassword) {
      if (bioBackupPin.length < 4) {
        setError(
          "Set a backup App PIN / Password (min 4 characters) so you can still unlock on PC."
        );
        return;
      }
      if (bioBackupPin !== bioBackupPinConfirm) {
        setError("Backup PIN / Passwords do not match.");
        return;
      }
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    onPromptActiveChange(true);
    try {
      const optRes = await fetch("/api/webauthn/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowCrossPlatform: platformAvailable !== true,
        }),
      });
      const optJson = await optRes.json();
      if (!optRes.ok) {
        throw new Error(
          optJson?.error || "Could not start biometric device registration."
        );
      }

      const attestation = await startRegistration({ optionsJSON: optJson });

      const verifyRes = await fetch("/api/webauthn/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response: attestation,
          deviceName: deviceLabel.trim() || undefined,
          enableLock,
          ...(enableLock && !hasPassword ? { appPassword: bioBackupPin } : {}),
        }),
      });
      const verifyJson = await verifyRes.json();
      if (!verifyRes.ok || !verifyJson?.ok) {
        throw new Error(
          verifyJson?.error || "Failed to verify biometric device."
        );
      }

      const nextStatus: BiometricStatusResponse = {
        enabled: Boolean(verifyJson.enabled),
        biometricEnabled: Boolean(
          verifyJson.biometricEnabled ?? verifyJson.enabled
        ),
        passwordEnabled: Boolean(verifyJson.passwordEnabled ?? passwordEnabled),
        hasPassword: Boolean(verifyJson.hasPassword ?? hasPassword),
        needsBackupPinSetup: false,
        idleTimeoutMinutes: verifyJson.idleTimeoutMinutes ?? idleTimeoutMinutes,
        unlocked: true,
        unlockExpiresAt: null,
        credentials: [verifyJson.credential, ...credentials],
      };
      onStatusUpdated(nextStatus);
      setDeviceLabel("");
      setBioBackupPin("");
      setBioBackupPinConfirm("");
      setNotice(
        enableLock && !hasPassword
          ? "Biometric passkey and backup PIN registered."
          : "Biometric passkey registered for this device."
      );
      onRefresh();
    } catch (err) {
      setError(
        extractFriendlyWebAuthnError(
          err,
          "Could not register this device's biometric authenticator."
        )
      );
    } finally {
      onPromptActiveChange(false);
      setBusy(false);
    }
  };

  const updateSettings = async (patch: {
    enabled?: boolean;
    passwordEnabled?: boolean;
    appPassword?: string;
    removePassword?: boolean;
    idleTimeoutMinutes?: IdleTimeoutMinutes;
  }) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/webauthn/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to update security settings.");
      }
      onStatusUpdated({
        enabled: Boolean(json.enabled),
        biometricEnabled: Boolean(json.biometricEnabled),
        passwordEnabled: Boolean(json.passwordEnabled),
        hasPassword: Boolean(json.hasPassword),
        idleTimeoutMinutes: json.idleTimeoutMinutes ?? idleTimeoutMinutes,
        unlocked: Boolean(json.enabled),
        unlockExpiresAt: null,
        credentials,
      });
      if (patch.appPassword) {
        setNewPassword("");
        setConfirmPassword("");
        setEditingPassword(false);
        setNotice("App password / PIN saved and enabled.");
      } else if (patch.removePassword) {
        setNotice("App password / PIN removed.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update settings."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAppPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 4) {
      setError("Password or PIN must be at least 4 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    void updateSettings({
      appPassword: newPassword,
      passwordEnabled: true,
    });
  };

  const removeCredential = async (id: string) => {
    if (removingId) return;
    setRemovingId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/webauthn/credentials/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
        }
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to remove device.");
      }
      const nextCreds = credentials.filter((c) => c.id !== id);
      const nextBio = nextCreds.length > 0 ? biometricEnabled : false;
      onStatusUpdated({
        enabled: nextBio || passwordEnabled,
        biometricEnabled: nextBio,
        passwordEnabled,
        hasPassword,
        idleTimeoutMinutes,
        unlocked:
          nextBio || passwordEnabled ? Boolean(status?.unlocked) : false,
        unlockExpiresAt: status?.unlockExpiresAt ?? null,
        credentials: nextCreds,
      });
      setNotice(
        nextCreds.length === 0
          ? "Device removed. Biometric lock has been turned off."
          : "Device removed."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove device.");
    } finally {
      setRemovingId(null);
    }
  };

  if (!status) {
    if (section === "data") {
      return (
        <div className="glass rounded-2xl p-4 space-y-2.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
          <div className="flex justify-end pt-1">
            <Skeleton className="h-8 w-32 rounded-full" />
          </div>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <div className="glass rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </div>
        <div className="glass rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-72 max-w-full" />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        </div>
        <div className="glass rounded-2xl p-4 space-y-2.5">
          <Skeleton className="h-3.5 w-32" />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Skeleton className="h-8 w-full rounded-full" />
            <Skeleton className="h-8 w-full rounded-full" />
            <Skeleton className="h-8 w-full rounded-full" />
            <Skeleton className="h-8 w-full rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {showLockSection && webAuthnSupported === false && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-400">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {typeof window !== "undefined" && !window.isSecureContext
              ? "Fingerprint & Face ID lock requires HTTPS or http://localhost. Browsers disable WebAuthn on non-HTTPS local IP URLs."
              : "This browser does not support WebAuthn passkeys. Dashboard access remains unblocked."}
          </p>
        </div>
      )}

      {showLockSection &&
        webAuthnSupported === true &&
        platformAvailable === false && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-400">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              No built-in Fingerprint, Face ID, or Windows Hello sensor was
              reported on this device, but you can still register a synced or
              phone passkey below.
            </p>
          </div>
        )}

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-400">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-600 dark:text-emerald-400">
          {notice}
        </div>
      )}

      {/* Primary Toggle / Enable Action */}
      {showLockSection && (
        <>
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Biometric Lock
                </p>
                <p className="text-xs text-muted-foreground">
                  {credentials.length === 0
                    ? "Use device fingerprint, Face ID, or Windows Hello to lock Chelav."
                    : biometricEnabled
                      ? "Biometric unlock is active on supported devices."
                      : "Passkey saved. Turn on lock when ready."}
                </p>
              </div>
              {credentials.length > 0 && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={biometricEnabled}
                  aria-label="Toggle biometric app lock"
                  disabled={busy}
                  onClick={() => updateSettings({ enabled: !biometricEnabled })}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    biometricEnabled
                      ? "border-brand-500 bg-brand-600"
                      : "border-border bg-secondary"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                      biometricEnabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              )}
            </div>

            {credentials.length === 0 && webAuthnSupported === true && (
              <div className="mt-3 space-y-2.5">
                <Input
                  type="text"
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  placeholder="Optional device label (e.g. My iPhone)"
                  maxLength={60}
                  disabled={busy}
                />
                {!hasPassword && (
                  <div className="space-y-2 rounded-xl border border-brand-500/25 bg-brand-500/5 p-3">
                    <p className="text-[11px] font-medium text-foreground">
                      Mandatory Backup PIN / Password (for PC fallback)
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Input
                        type={showNewPassword ? "text" : "password"}
                        value={bioBackupPin}
                        onChange={(e) => setBioBackupPin(e.target.value)}
                        placeholder="Backup PIN (min 4 chars)"
                        minLength={4}
                        maxLength={64}
                        autoComplete="new-password"
                        disabled={busy}
                      />
                      <Input
                        type={showNewPassword ? "text" : "password"}
                        value={bioBackupPinConfirm}
                        onChange={(e) => setBioBackupPinConfirm(e.target.value)}
                        placeholder="Confirm backup PIN"
                        minLength={4}
                        maxLength={64}
                        autoComplete="new-password"
                        disabled={busy}
                      />
                    </div>
                  </div>
                )}
                <Button
                  type="button"
                  className="w-full"
                  disabled={
                    busy ||
                    (!hasPassword &&
                      (bioBackupPin.length < 4 ||
                        bioBackupPin !== bioBackupPinConfirm))
                  }
                  onClick={() => registerDevice(true)}
                >
                  <Fingerprint className="h-4 w-4" />
                  <span>
                    {busy
                      ? "Waiting for biometric..."
                      : hasPassword
                        ? "Enable Biometric Lock"
                        : "Enable Biometric + Backup PIN"}
                  </span>
                </Button>
              </div>
            )}
          </div>

          {/* App Password / PIN Lock */}
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    App Password
                  </p>
                  {biometricEnabled && hasPassword && (
                    <Badge tone="info">Required with Biometrics</Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {hasPassword
                    ? passwordEnabled
                      ? biometricEnabled
                        ? "Active as fallback for PC and non-biometric browsers."
                        : "Works in any browser and acts as a backup for biometrics."
                      : "Password saved. Turn on lock when ready."
                    : "Set a 4+ character password or PIN that works on any device."}
                </p>
              </div>
              {hasPassword && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={passwordEnabled}
                  aria-label="Toggle password lock"
                  title={
                    biometricEnabled
                      ? "Turn off Biometric Lock first to disable the backup PIN"
                      : "Toggle password lock"
                  }
                  disabled={busy || biometricEnabled}
                  onClick={() =>
                    updateSettings({ passwordEnabled: !passwordEnabled })
                  }
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    passwordEnabled
                      ? "border-brand-500 bg-brand-600"
                      : "border-border bg-secondary"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                      passwordEnabled ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              )}
            </div>

            {hasPassword && !editingPassword && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setError(null);
                    setNewPassword("");
                    setConfirmPassword("");
                    setEditingPassword(true);
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Change Password</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy || biometricEnabled}
                  title={
                    biometricEnabled
                      ? "Turn off Biometric Lock first before removing backup PIN"
                      : "Remove app password"
                  }
                  onClick={() => setConfirmPasswordRemove(true)}
                  className="text-rose-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </Button>
              </div>
            )}

            {(!hasPassword || editingPassword) && (
              <form
                onSubmit={handleSaveAppPassword}
                className="mt-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="relative">
                    <Input
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="PIN or password (min 4)"
                      minLength={4}
                      maxLength={64}
                      autoComplete="new-password"
                      disabled={busy}
                      required
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={
                        showNewPassword ? "Hide password" : "Show password"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                    >
                      {showNewPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <Input
                    type={showNewPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm PIN or password"
                    minLength={4}
                    maxLength={64}
                    autoComplete="new-password"
                    disabled={busy}
                    required
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="submit"
                    className="flex-1"
                    disabled={busy || newPassword.length < 4}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {hasPassword
                        ? "Update Password"
                        : "Save & Enable Password"}
                    </span>
                  </Button>
                  {editingPassword && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setEditingPassword(false);
                        setNewPassword("");
                        setConfirmPassword("");
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>

          {/* Idle Auto-Lock Timeout */}
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Auto-Lock Timeout
              </p>
              {anyEnabled && (
                <button
                  type="button"
                  onClick={lockNow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 hover:underline"
                >
                  <Lock className="h-3 w-3" />
                  <span>Lock now</span>
                </button>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Stays unlocked when switching apps or minimizing. Locks when you
              close &amp; reopen the app, or after the selected idle timeout.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TIMEOUT_CHOICES.map((opt) => {
                const active = idleTimeoutMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      updateSettings({ idleTimeoutMinutes: opt.value })
                    }
                    className={cn(
                      "rounded-full border px-3 py-2 text-xs font-medium transition-all",
                      active
                        ? "btn-red border-transparent"
                        : "border-border bg-background/50 text-muted-foreground hover:bg-accent hover:text-foreground"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Registered Devices */}
          <div className="glass rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Registered Devices ({credentials.length})
              </p>
            </div>

            {credentials.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                No biometric devices registered yet.
              </p>
            ) : (
              <ul className="mt-2.5 divide-y divide-border/70">
                {credentials.map((cred) => (
                  <li
                    key={cred.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                        <Smartphone className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {cred.deviceName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Added{" "}
                          {cred.createdAt
                            ? formatDate(cred.createdAt.slice(0, 10))
                            : "recently"}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={removingId === cred.id}
                      onClick={() => setPendingCredDelete(cred)}
                      aria-label={`Remove ${cred.deviceName}`}
                      className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {credentials.length > 0 && webAuthnSupported === true && (
              <div className="mt-3 flex flex-col gap-2 border-t border-border/70 pt-3 sm:flex-row">
                <Input
                  type="text"
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  placeholder="Label for new device (optional)"
                  maxLength={60}
                  disabled={busy}
                  className="h-9 text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => registerDevice(biometricEnabled)}
                  className="shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add this device</span>
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Data Management / Danger Zone */}
      {showDataSection && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-500 dark:text-rose-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Clear All Entered Data</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Permanently delete all your transactions, credit cards, bank
                accounts, loans, debts, subscriptions, rewards, and budgets.
                Your Google login and passkeys stay intact.
              </p>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy || clearingData}
              onClick={() => {
                setClearError(null);
                setConfirmClearOpen(true);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear All Data</span>
            </Button>
          </div>
        </div>
      )}

      {pendingCredDelete && (
        <ConfirmDialog
          open
          title="Remove Registered Device?"
          description={`Remove "${pendingCredDelete.deviceName}" from your biometric passkeys?${
            credentials.length === 1
              ? " Since this is your only device, Biometric App-Lock will be turned off."
              : ""
          }`}
          confirmLabel="Remove Device"
          isPending={removingId === pendingCredDelete.id}
          onCancel={() => setPendingCredDelete(null)}
          onConfirm={async () => {
            const targetId = pendingCredDelete.id;
            await removeCredential(targetId);
            setPendingCredDelete(null);
          }}
        />
      )}

      {confirmPasswordRemove && (
        <ConfirmDialog
          open
          title="Remove App Password / PIN?"
          description={`Remove the saved password/PIN lock for ${userEmail}?${
            biometricEnabled
              ? " Your Fingerprint / Face ID lock will remain active."
              : " App lock will be turned off until you set a password or biometric passkey."
          }`}
          confirmLabel="Remove Password"
          isPending={busy}
          onCancel={() => setConfirmPasswordRemove(false)}
          onConfirm={async () => {
            await updateSettings({ removePassword: true });
            setConfirmPasswordRemove(false);
          }}
        />
      )}

      {confirmClearOpen && (
        <ConfirmDialog
          open
          title="Clear All Entered Data?"
          description={`This will permanently erase every financial record entered under ${userEmail} (transactions, cards, bank accounts, loans, debts, subscriptions, rewards, and budgets). This action cannot be undone.`}
          confirmLabel="Clear All Data"
          requireKeyword="DELETE"
          isPending={clearingData}
          error={clearError}
          onCancel={() => {
            if (!clearingData) {
              setConfirmClearOpen(false);
              setClearError(null);
            }
          }}
          onConfirm={async () => {
            if (clearingData) return;
            setClearingData(true);
            setClearError(null);
            try {
              await clearAllUserDataAction({ confirmText: "DELETE" });
              setConfirmClearOpen(false);
              setNotice("All entered financial data has been cleared.");
              router.refresh();
            } catch (err) {
              setClearError(
                err instanceof Error
                  ? err.message
                  : "Failed to clear user data."
              );
            } finally {
              setClearingData(false);
            }
          }}
        />
      )}
    </div>
  );
}

function BiometricSecurityModal({ onClose }: { onClose: () => void }) {
  const {
    enabled: anyEnabled,
    biometricEnabled,
    passwordEnabled,
    webAuthnSupported,
    userEmail,
  } = useBiometricSecurity();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-security-title"
      className="modal-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="modal-panel-in sheet relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-border/90 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_28px_90px_-16px_rgba(0,0,0,0.65)] ring-1 ring-black/5 dark:border-white/15 dark:shadow-[0_32px_100px_-12px_rgba(0,0,0,0.92)] dark:ring-white/10 sm:rounded-[28px] sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="biometric-security-title"
                  className="text-base font-bold tracking-tight"
                >
                  Security &amp; Data
                </h2>
                <Badge
                  tone={
                    anyEnabled
                      ? "success"
                      : webAuthnSupported === false
                        ? "warning"
                        : "neutral"
                  }
                >
                  {anyEnabled
                    ? biometricEnabled && passwordEnabled
                      ? "Bio + PIN"
                      : biometricEnabled
                        ? "Biometric"
                        : "Password"
                    : webAuthnSupported === false
                      ? "Use Password"
                      : "Off"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Lock Chelav with Fingerprint, Face ID, or App Password / PIN for{" "}
                {userEmail}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security settings"
            className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <SecuritySettingsPanel />
        </div>
      </div>
    </div>
  );
}

function SecuritySetupOnboardingModal({
  onDismiss,
}: {
  onDismiss: (permanent: boolean) => void;
}) {
  const {
    userEmail,
    status,
    webAuthnSupported,
    platformAvailable,
    updateSecurityStatus,
    refreshSecurityStatus,
    setPromptActive,
  } = useBiometricSecurity();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupDoneMessage, setSetupDoneMessage] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const credentials = status?.credentials ?? [];

  const handleRegisterBiometric = async () => {
    if (busy || webAuthnSupported !== true) return;
    if (!status?.hasPassword) {
      if (newPassword.length < 4) {
        setError(
          "Enter a mandatory backup App PIN / Password (min 4 characters) first so you can also unlock on PC."
        );
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }
    if (isOfflineNow()) {
      setError("You appear to be offline. Connect and try again.");
      return;
    }
    setBusy(true);
    setError(null);
    setPromptActive(true);
    try {
      const optRes = await fetch("/api/webauthn/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allowCrossPlatform: platformAvailable !== true,
        }),
      });
      const optJson = await optRes.json();
      if (!optRes.ok) {
        throw new Error(
          optJson?.error || "Could not start biometric registration."
        );
      }

      const attestation = await startRegistration({ optionsJSON: optJson });

      const verifyRes = await fetch("/api/webauthn/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response: attestation,
          enableLock: true,
          ...(!status?.hasPassword ? { appPassword: newPassword } : {}),
        }),
      });
      const verifyJson = await verifyRes.json();
      if (!verifyRes.ok || !verifyJson?.ok) {
        throw new Error(
          verifyJson?.error || "Failed to verify biometric device."
        );
      }

      updateSecurityStatus({
        enabled: true,
        biometricEnabled: true,
        passwordEnabled: Boolean(verifyJson.passwordEnabled),
        hasPassword: Boolean(verifyJson.hasPassword),
        needsBackupPinSetup: false,
        idleTimeoutMinutes: verifyJson.idleTimeoutMinutes ?? 0,
        unlocked: true,
        unlockExpiresAt: null,
        credentials: [verifyJson.credential, ...credentials],
      });
      refreshSecurityStatus();
      setSetupDoneMessage(
        "Biometric lock & backup PIN enabled! You can unlock via biometrics on this device or via your backup PIN on PC."
      );
    } catch (err) {
      setError(
        extractFriendlyWebAuthnError(
          err,
          "Could not register biometrics on this device."
        )
      );
    } finally {
      setPromptActive(false);
      setBusy(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (newPassword.length < 4) {
      setError("App password / PIN must be at least 4 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (isOfflineNow()) {
      setError("You appear to be offline. Connect and try again.");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/webauthn/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appPassword: newPassword,
          passwordEnabled: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || "Failed to save app password.");
      }
      updateSecurityStatus({
        enabled: Boolean(json.enabled),
        biometricEnabled: Boolean(json.biometricEnabled),
        passwordEnabled: Boolean(json.passwordEnabled),
        hasPassword: Boolean(json.hasPassword),
        idleTimeoutMinutes: json.idleTimeoutMinutes ?? 0,
        unlocked: true,
        unlockExpiresAt: null,
        credentials,
      });
      refreshSecurityStatus();
      setSetupDoneMessage(
        "App password enabled! Chelav and your hidden balances are now protected."
      );
    } catch (err) {
      setError(getActionErrorMessage(err, "Failed to save app password."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-onboarding-title"
      className="modal-backdrop-in fixed inset-0 z-[90] flex items-end justify-center bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!busy) onDismiss(false);
        }}
      />
      <div className="modal-panel-in sheet relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-border/90 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_28px_90px_-16px_rgba(0,0,0,0.65)] ring-1 ring-black/5 dark:border-white/15 dark:shadow-[0_32px_100px_-12px_rgba(0,0,0,0.92)] dark:ring-white/10 sm:rounded-[28px] sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="security-onboarding-title"
                className="text-base font-bold tracking-tight"
              >
                Protect Your Chelav App
              </h2>
              <p className="text-xs text-muted-foreground">
                Add biometrics or an app password for {userEmail}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDismiss(false)}
            aria-label="Skip security setup"
            className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {setupDoneMessage ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {setupDoneMessage}
            </p>
            <Button
              type="button"
              className="w-full"
              onClick={() => onDismiss(true)}
            >
              Continue to Chelav
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Lock the app when idle or when your phone locks, and require
              verification before revealing hidden balances. Set a 4+ char PIN
              so you can always unlock from PC or any browser.
            </p>

            <form
              onSubmit={handleSavePassword}
              className="space-y-3 rounded-2xl border border-border/70 bg-secondary/20 p-3.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <KeyRound className="h-4 w-4 text-brand-400" />
                <span>App PIN / Password (Required for PC &amp; Fallback)</span>
              </div>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="PIN or password (min 4 characters)"
                  autoComplete="new-password"
                  disabled={busy}
                  className="pr-10 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <Input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Confirm PIN or password"
                autoComplete="new-password"
                disabled={busy}
                className="text-xs"
              />

              <SaveStatusNotice
                isPending={busy}
                label="Saving security settings..."
                error={error}
              />

              <div className="space-y-2 pt-1">
                {webAuthnSupported === true && (
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    loading={busy}
                    disabled={!newPassword || !confirmPassword}
                    onClick={() => void handleRegisterBiometric()}
                  >
                    <Fingerprint className="h-4 w-4" />
                    <span>Set Up Biometrics + Backup PIN</span>
                  </Button>
                )}
                <Button
                  type="submit"
                  variant={webAuthnSupported === true ? "outline" : "default"}
                  size="sm"
                  className="w-full"
                  loading={busy}
                  disabled={!newPassword || !confirmPassword}
                >
                  <KeyRound className="h-4 w-4" />
                  <span>
                    {webAuthnSupported === true
                      ? "Save App PIN Only"
                      : "Save Password & Enable Lock"}
                  </span>
                </Button>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => onDismiss(false)}
                className="font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                Skip for now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onDismiss(true)}
                className="text-muted-foreground/75 hover:text-foreground disabled:opacity-40"
              >
                Don&apos;t ask again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
