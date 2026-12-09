"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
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
import { cn, formatDate } from "@/lib/utils";
import { ConfirmDialog } from "./ui/confirm-dialog";
import { LogoMark } from "./ui/logo";
import { Badge, Button, Input, Skeleton } from "./ui/primitives";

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
  openSecurityModal: () => void;
  lockNow: () => void;
  updateSecurityStatus: (next: BiometricStatusResponse) => void;
  refreshSecurityStatus: () => void;
  setPromptActive: (active: boolean) => void;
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
  openSecurityModal: () => {},
  lockNow: () => {},
  updateSecurityStatus: () => {},
  refreshSecurityStatus: () => {},
  setPromptActive: () => {},
});

export function useBiometricSecurity() {
  return useContext(BiometricSecurityContext);
}

const TIMEOUT_CHOICES: { value: IdleTimeoutMinutes; label: string }[] = [
  { value: 0, label: "When phone locks" },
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

export function BiometricLockGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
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
  const [unlocking, setUnlocking] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState("");
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const hiddenAtRef = useRef<number | null>(null);
  const lastActiveRef = useRef<number>(0);
  const promptActiveRef = useRef<boolean>(false);
  const appWrapperRef = useRef<HTMLDivElement>(null);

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
    async function loadStatus() {
      try {
        const res = await fetch("/api/webauthn/status", {
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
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
        // Fail open to non-blocking state if status endpoint fails on a non-biometric session
      }
    }
    void loadStatus();
    return () => {
      cancelled = true;
    };
  }, [userEmail, refreshTick]);

  // Keep `inert` attribute synchronized on the blurred background content while locked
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
        if (timeoutMinutes === 0) {
          triggerLock();
        }
      } else if (document.visibilityState === "visible") {
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (timeoutMinutes === 0 && hiddenAt !== null) {
          triggerLock();
          return;
        }
        const elapsedSinceActivity = Date.now() - lastActiveRef.current;
        const elapsedSinceHidden = hiddenAt ? Date.now() - hiddenAt : 0;
        if (
          timeoutMinutes > 0 &&
          (elapsedSinceActivity >= timeoutMs || elapsedSinceHidden >= timeoutMs)
        ) {
          triggerLock();
        }
      }
    };

    const onPageHide = () => {
      if (promptActiveRef.current) return;
      hiddenAtRef.current = Date.now();
      if (timeoutMinutes === 0) {
        triggerLock();
      }
    };

    const onFreeze = () => {
      if (promptActiveRef.current) return;
      hiddenAtRef.current = Date.now();
      if (timeoutMinutes === 0) {
        triggerLock();
      }
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (promptActiveRef.current) return;
      if (!event.persisted) return;
      const elapsedSinceActivity = Date.now() - lastActiveRef.current;
      const hasSession = readSessionUnlocked(userEmail);
      if (
        timeoutMinutes === 0 ||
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
    const now = Date.now();
    lastActiveRef.current = now;
    writeLastActive(userEmail, now);
    writeSessionUnlocked(userEmail, true);
    setUnlockPassword("");
    setLocked(false);
    setStatus((prev) =>
      prev
        ? {
            ...prev,
            unlocked: true,
            unlockExpiresAt,
          }
        : prev
    );
  };

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlocking || !unlockPassword) return;
    setUnlocking(true);
    setUnlockError(null);
    try {
      const res = await fetch("/api/webauthn/password/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: unlockPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "Incorrect password or PIN.");
      }
      markSessionUnlocked(json.unlockExpiresAt ?? null);
    } catch (err) {
      setUnlockError(
        err instanceof Error ? err.message : "Password verification failed."
      );
    } finally {
      promptActiveRef.current = false;
      setUnlocking(false);
    }
  };

  const handleUnlock = async () => {
    if (unlocking) return;
    setUnlocking(true);
    setUnlockError(null);
    promptActiveRef.current = true;
    try {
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

      const now = Date.now();
      lastActiveRef.current = now;
      writeLastActive(userEmail, now);
      writeSessionUnlocked(userEmail, true);
      setUnlockPassword("");
      setLocked(false);
      setStatus((prev) =>
        prev
          ? {
              ...prev,
              unlocked: true,
              unlockExpiresAt: verifyJson.unlockExpiresAt ?? null,
            }
          : prev
      );
    } catch (err) {
      setUnlockError(
        extractFriendlyWebAuthnError(
          err,
          "Biometric verification failed. Please try again."
        )
      );
    } finally {
      promptActiveRef.current = false;
      setUnlocking(false);
    }
  };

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
        enabled: Boolean(status?.enabled),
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
        openSecurityModal: () => setModalOpen(true),
        lockNow: () => {
          setModalOpen(false);
          lockNow(true);
        },
        updateSecurityStatus: handleStatusUpdated,
        refreshSecurityStatus: () => setRefreshTick((n) => n + 1),
        setPromptActive: (active) => {
          promptActiveRef.current = active;
        },
      }}
    >
      <div
        ref={appWrapperRef}
        aria-hidden={isLocked ? "true" : undefined}
        className={cn(
          "transition-[filter] duration-200",
          isLocked && "pointer-events-none select-none blur-xl"
        )}
      >
        {children}
      </div>

      {isLocked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="biometric-lock-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background/85 p-4 backdrop-blur-2xl"
        >
          <div className="sheet relative w-full max-w-sm overflow-hidden rounded-[30px] p-6 text-center shadow-2xl sm:p-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
            />

            <div className="relative mx-auto flex w-fit items-center justify-center">
              <span
                aria-hidden="true"
                className="logo-halo-pulse absolute -inset-1.5 rounded-[18px] bg-brand-500/25 blur-md"
              />
              <LogoMark
                animated
                className="relative h-12 w-12 rounded-[14px] shadow-md shadow-brand-600/25"
              />
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-secondary/70 px-3 py-0.5 text-[11px] font-medium text-muted-foreground">
                <Lock className="h-3 w-3 text-brand-400" />
                <span>App Locked</span>
              </div>
              <h2
                id="biometric-lock-title"
                className="text-xl font-bold tracking-tight text-foreground"
              >
                Unlock Chelav
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {canBiometricUnlock && passwordActive
                  ? "Use biometrics or enter your app password to continue."
                  : canBiometricUnlock
                    ? "Verify your biometrics to continue."
                    : "Enter your app password to continue."}
              </p>
            </div>

            {unlockError && (
              <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs text-rose-500 dark:text-rose-400">
                {unlockError}
              </div>
            )}

            <div className="mt-5 space-y-3">
              {canBiometricUnlock && (
                <button
                  type="button"
                  onClick={handleUnlock}
                  disabled={unlocking}
                  className="btn-red flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-all duration-150 hover:opacity-95 active:scale-[0.985] disabled:opacity-60"
                >
                  <Fingerprint className="h-4 w-4" />
                  <span>
                    {unlocking ? "Verifying..." : "Unlock with Biometrics"}
                  </span>
                </button>
              )}

              {passwordActive && (
                <form onSubmit={handlePasswordUnlock} className="space-y-2.5">
                  {canBiometricUnlock && (
                    <div className="flex items-center gap-2.5 py-0.5 text-[11px] text-muted-foreground">
                      <span className="h-px flex-1 bg-border/70" />
                      <span>or enter app password</span>
                      <span className="h-px flex-1 bg-border/70" />
                    </div>
                  )}
                  <div className="relative">
                    <Input
                      type={showUnlockPassword ? "text" : "password"}
                      value={unlockPassword}
                      onChange={(e) => setUnlockPassword(e.target.value)}
                      placeholder="Enter app password"
                      autoComplete="current-password"
                      disabled={unlocking}
                      className="h-11 rounded-full px-10 text-center text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowUnlockPassword((v) => !v)}
                      aria-label={
                        showUnlockPassword ? "Hide password" : "Show password"
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:text-foreground"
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
                    disabled={unlocking || !unlockPassword}
                    className={cn(
                      "flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-all duration-150 active:scale-[0.985] disabled:opacity-50",
                      canBiometricUnlock
                        ? "orb text-foreground hover:bg-accent/70"
                        : "btn-red hover:opacity-95"
                    )}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{unlocking ? "Unlocking..." : "Unlock"}</span>
                  </button>
                </form>
              )}

              <button
                type="button"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
                onClick={() => {
                  writeSessionUnlocked(userEmail, false);
                  void signOut({ callbackUrl: "/login" });
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <BiometricSecurityModal onClose={() => setModalOpen(false)} />
      )}
    </BiometricSecurityContext.Provider>
  );
}

export function SecuritySettingsPanel() {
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
        idleTimeoutMinutes: verifyJson.idleTimeoutMinutes ?? idleTimeoutMinutes,
        unlocked: true,
        unlockExpiresAt: null,
        credentials: [verifyJson.credential, ...credentials],
      };
      onStatusUpdated(nextStatus);
      setDeviceLabel("");
      setNotice("Biometric passkey registered for this device.");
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
      {webAuthnSupported === false && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-600 dark:text-amber-400">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {typeof window !== "undefined" && !window.isSecureContext
              ? "Fingerprint & Face ID lock requires HTTPS or http://localhost. Browsers disable WebAuthn on non-HTTPS local IP URLs."
              : "This browser does not support WebAuthn passkeys. Dashboard access remains unblocked."}
          </p>
        </div>
      )}

      {webAuthnSupported === true && platformAvailable === false && (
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
            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => registerDevice(true)}
            >
              <Fingerprint className="h-4 w-4" />
              <span>
                {busy ? "Waiting for biometric..." : "Enable Biometric Lock"}
              </span>
            </Button>
          </div>
        )}
      </div>

      {/* App Password / PIN Lock */}
      <div className="glass rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              App Password
            </p>
            <p className="text-xs text-muted-foreground">
              {hasPassword
                ? passwordEnabled
                  ? "Works in any browser and acts as a backup for biometrics."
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
              disabled={busy}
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
              disabled={busy}
              onClick={() => setConfirmPasswordRemove(true)}
              className="text-rose-500 hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remove</span>
            </Button>
          </div>
        )}

        {(!hasPassword || editingPassword) && (
          <form onSubmit={handleSaveAppPassword} className="mt-3 space-y-2.5">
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
                  {hasPassword ? "Update Password" : "Save & Enable Password"}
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
          Always asks for your password or fingerprint when you close &amp;
          reopen the app, or after this idle/background duration.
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

      {/* Data Management / Danger Zone */}
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-rose-500 dark:text-rose-400">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Clear All Entered Data</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Permanently delete all your transactions, credit cards, bank
              accounts, loans, debts, subscriptions, rewards, and budgets. Your
              Google login and passkeys stay intact.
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="sheet relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-[28px] sm:p-6">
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
