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
  Fingerprint,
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
import { Badge, Button, Input } from "./ui/primitives";

export type IdleTimeoutMinutes = 0 | 1 | 5 | 15;

export interface RegisteredDevice {
  id: string;
  deviceName: string;
  transports: string[];
  createdAt: string;
}

interface BiometricStatusResponse {
  enabled: boolean;
  idleTimeoutMinutes: IdleTimeoutMinutes;
  unlocked: boolean;
  unlockExpiresAt: number | null;
  credentials: RegisteredDevice[];
}

interface BiometricHint {
  enabled: boolean;
  idleTimeoutMinutes: IdleTimeoutMinutes;
}

interface BiometricSecurityContextValue {
  enabled: boolean;
  platformAvailable: boolean | null;
  credentialsCount: number;
  openSecurityModal: () => void;
  lockNow: () => void;
}

const BiometricSecurityContext = createContext<BiometricSecurityContextValue>({
  enabled: false,
  platformAvailable: null,
  credentialsCount: 0,
  openSecurityModal: () => {},
  lockNow: () => {},
});

export function useBiometricSecurity() {
  return useContext(BiometricSecurityContext);
}

const TIMEOUT_CHOICES: { value: IdleTimeoutMinutes; label: string }[] = [
  { value: 0, label: "Immediate on reopen" },
  { value: 1, label: "1 min" },
  { value: 5, label: "5 min" },
  { value: 15, label: "15 min" },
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
      t === 0 || t === 1 || t === 5 || t === 15 ? t : 5;
    return { enabled: parsed.enabled, idleTimeoutMinutes };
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
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const hiddenAtRef = useRef<number | null>(null);
  const lastActiveRef = useRef<number>(0);
  const promptActiveRef = useRef<boolean>(false);
  const appWrapperRef = useRef<HTMLDivElement>(null);

  const localHint = mounted && userEmail ? readHint(userEmail) : null;
  const sessionHasUnlock =
    mounted && userEmail ? readSessionUnlocked(userEmail) : false;

  // Immediate pre-paint lock decision from local hint on fresh launch
  const hintSuggestsLock = Boolean(
    mounted &&
    userEmail &&
    webAuthnSupported !== false &&
    localHint?.enabled &&
    !sessionHasUnlock &&
    !status
  );

  const isLocked =
    webAuthnSupported === false ? false : locked || hintSuggestsLock;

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
          idleTimeoutMinutes: data.idleTimeoutMinutes,
        });

        if (!data.enabled || data.credentials.length === 0) {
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

  // Idle timeout & visibilitychange listeners
  useEffect(() => {
    const enabled = Boolean(
      status?.enabled && (status?.credentials.length ?? 0) > 0
    );
    if (!userEmail || !enabled || webAuthnSupported !== true || isLocked) {
      return;
    }

    const timeoutMinutes = status?.idleTimeoutMinutes ?? 5;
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

    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      for (const evt of events) {
        window.removeEventListener(evt, recordActivity);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    userEmail,
    status?.enabled,
    status?.credentials.length,
    status?.idleTimeoutMinutes,
    webAuthnSupported,
    isLocked,
  ]);

  const handleUnlock = async () => {
    if (unlocking) return;
    setUnlocking(true);
    setUnlockError(null);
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
      setUnlocking(false);
    }
  };

  return (
    <BiometricSecurityContext.Provider
      value={{
        enabled: Boolean(
          status?.enabled && (status?.credentials.length ?? 0) > 0
        ),
        platformAvailable,
        credentialsCount: status?.credentials.length ?? 0,
        openSecurityModal: () => setModalOpen(true),
        lockNow: () => lockNow(true),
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
          className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-4 backdrop-blur-2xl"
        >
          <div className="sheet w-full max-w-sm rounded-[28px] p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400 ring-1 ring-brand-500/30">
              <LogoMark className="h-9 w-9" />
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-secondary/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                <Lock className="h-3 w-3 text-brand-400" />
                <span>App Locked</span>
              </div>
              <h2
                id="biometric-lock-title"
                className="text-lg font-bold tracking-tight text-foreground"
              >
                Unlock Chelav
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Verify with Fingerprint or Face ID to access your accounts and
                transactions.
              </p>
            </div>

            {unlockError && (
              <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-left text-xs text-rose-500 dark:text-rose-400">
                {unlockError}
              </div>
            )}

            <div className="mt-5 space-y-2.5">
              <Button
                type="button"
                size="lg"
                className="w-full"
                onClick={handleUnlock}
                disabled={unlocking}
              >
                <Fingerprint className="h-4 w-4" />
                <span>
                  {unlocking
                    ? "Verifying..."
                    : "Unlock with Fingerprint / Face ID"}
                </span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground hover:text-foreground"
                onClick={() => {
                  writeSessionUnlocked(userEmail, false);
                  void signOut({ callbackUrl: "/login" });
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out &amp; re-authenticate with Google</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <BiometricSecurityModal
          onClose={() => setModalOpen(false)}
          userEmail={userEmail}
          webAuthnSupported={webAuthnSupported}
          platformAvailable={platformAvailable}
          onPromptActiveChange={(active) => {
            promptActiveRef.current = active;
          }}
          status={status}
          onStatusUpdated={(next) => {
            setStatus(next);
            writeHint(userEmail, {
              enabled: next.enabled,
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
          }}
          onRefresh={() => setRefreshTick((n) => n + 1)}
          onLockNow={() => {
            setModalOpen(false);
            lockNow(true);
          }}
        />
      )}
    </BiometricSecurityContext.Provider>
  );
}

function BiometricSecurityModal({
  onClose,
  userEmail,
  webAuthnSupported,
  platformAvailable,
  onPromptActiveChange,
  status,
  onStatusUpdated,
  onRefresh,
  onLockNow,
}: {
  onClose: () => void;
  userEmail: string;
  webAuthnSupported: boolean | null;
  platformAvailable: boolean | null;
  onPromptActiveChange: (active: boolean) => void;
  status: BiometricStatusResponse | null;
  onStatusUpdated: (next: BiometricStatusResponse) => void;
  onRefresh: () => void;
  onLockNow: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pendingCredDelete, setPendingCredDelete] =
    useState<RegisteredDevice | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearingData, setClearingData] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const credentials = status?.credentials ?? [];
  const enabled = Boolean(status?.enabled && credentials.length > 0);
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
        idleTimeoutMinutes: json.idleTimeoutMinutes ?? idleTimeoutMinutes,
        unlocked: Boolean(json.enabled),
        unlockExpiresAt: null,
        credentials,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update settings."
      );
    } finally {
      setBusy(false);
    }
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
      onStatusUpdated({
        enabled: nextCreds.length > 0 ? enabled : false,
        idleTimeoutMinutes,
        unlocked: nextCreds.length > 0 ? Boolean(status?.unlocked) : false,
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
                    webAuthnSupported === false
                      ? "warning"
                      : enabled
                        ? "success"
                        : "neutral"
                  }
                >
                  {webAuthnSupported === false
                    ? "Unavailable"
                    : enabled
                      ? "Protected"
                      : "Off"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Require Fingerprint, Face ID, or Windows Hello for {userEmail}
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

        <div className="mt-4 space-y-4">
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
                  Fingerprint / Face ID Lock
                </p>
                <p className="text-xs text-muted-foreground">
                  {credentials.length === 0
                    ? "Register this device to lock Chelav when reopening or idle."
                    : enabled
                      ? "App-lock is active on supported devices."
                      : "Passkey saved. Turn on lock when ready."}
                </p>
              </div>
              {credentials.length > 0 && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label="Toggle biometric app lock"
                  disabled={busy}
                  onClick={() => updateSettings({ enabled: !enabled })}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    enabled
                      ? "border-brand-500 bg-brand-600"
                      : "border-border bg-secondary"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform",
                      enabled ? "translate-x-6" : "translate-x-1"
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
                    {busy
                      ? "Waiting for biometric..."
                      : "Enable Fingerprint / Face ID Lock"}
                  </span>
                </Button>
              </div>
            )}
          </div>

          {/* Idle Auto-Lock Timeout */}
          <div className="glass rounded-2xl p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Auto-Lock Timeout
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
              {enabled && (
                <button
                  type="button"
                  onClick={onLockNow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-400 hover:underline"
                >
                  <Lock className="h-3 w-3" />
                  <span>Lock now</span>
                </button>
              )}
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
                  onClick={() => registerDevice(enabled)}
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
