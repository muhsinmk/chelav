"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  HardDrive,
  Info,
  ShieldCheck,
  X,
} from "lucide-react";
import { useBiometricSecurity } from "./biometric-lock";
import { Badge, Button, Card, CardContent } from "./ui/primitives";

export type NotificationPermissionState =
  NotificationPermission | "unsupported";

const PERMS_EVENT = "chelav:permissions-updated";
const INSTALL_EVENT = "chelav:pwa-installed";
const PERMS_PROMPTED_KEY = "chelav_pwa_perms_prompted";

function subscribePermissions(cb: () => void) {
  window.addEventListener(PERMS_EVENT, cb);
  window.addEventListener("focus", cb);
  return () => {
    window.removeEventListener(PERMS_EVENT, cb);
    window.removeEventListener("focus", cb);
  };
}

function getNotificationPermissionSnapshot(): NotificationPermissionState {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  return Notification.permission;
}

export function useNotificationPermission(): NotificationPermissionState {
  return useSyncExternalStore(
    subscribePermissions,
    getNotificationPermissionSnapshot,
    () => "default"
  );
}

function subscribeStandalone(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return Boolean(
    window.matchMedia?.("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export function useIsStandaloneApp(): boolean {
  return useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );
}

function permsPromptKey(email: string): string {
  const normalized = email.trim().toLowerCase();
  return normalized
    ? `${PERMS_PROMPTED_KEY}:${normalized}`
    : PERMS_PROMPTED_KEY;
}

function readPermsPrompted(email: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(permsPromptKey(email)) === "1";
  } catch {
    return false;
  }
}

function writePermsPrompted(email: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(permsPromptKey(email), "1");
  } catch {
    // Ignore storage errors
  }
}

export function notifyAppInstalled() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(INSTALL_EVENT));
  }
}

export async function requestAppNotifications(): Promise<NotificationPermissionState> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return "unsupported";
  }
  try {
    const result = await Notification.requestPermission();
    window.dispatchEvent(new Event(PERMS_EVENT));
    return result;
  } catch {
    window.dispatchEvent(new Event(PERMS_EVENT));
    return Notification.permission;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return false;
  }
  try {
    const granted = await navigator.storage.persist();
    window.dispatchEvent(new Event(PERMS_EVENT));
    return granted;
  } catch {
    return false;
  }
}

function useStoragePersisted(): boolean | null {
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const check = () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.storage ||
        typeof navigator.storage.persisted !== "function"
      ) {
        return;
      }
      navigator.storage
        .persisted()
        .then((ok) => {
          if (active) setPersisted(ok);
        })
        .catch(() => {});
    };

    check();
    window.addEventListener(PERMS_EVENT, check);
    return () => {
      active = false;
      window.removeEventListener(PERMS_EVENT, check);
    };
  }, []);

  return persisted;
}

export function AppPermissionsPrompt({ tourOpen }: { tourOpen: boolean }) {
  const { userEmail, securityStatusLoaded, securityPromptOpen } =
    useBiometricSecurity();
  const notifPerm = useNotificationPermission();
  const storagePersisted = useStoragePersisted();
  const isStandalone = useIsStandaloneApp();

  const [queuedPrompt, setQueuedPrompt] = useState(false);
  const [busy, setBusy] = useState(false);

  // Queue prompt right when PWA install happens or on first launch inside standalone installed mode
  useEffect(() => {
    const onInstalled = () => {
      setQueuedPrompt(true);
    };
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(INSTALL_EVENT, onInstalled);
    return () => {
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(INSTALL_EVENT, onInstalled);
    };
  }, []);

  useEffect(() => {
    if (
      !userEmail ||
      !securityStatusLoaded ||
      !isStandalone ||
      readPermsPrompted(userEmail)
    ) {
      return;
    }
    const needsAny = notifPerm === "default" || storagePersisted === false;
    if (!needsAny) return;
    const timer = setTimeout(() => setQueuedPrompt(true), 500);
    return () => clearTimeout(timer);
  }, [
    userEmail,
    securityStatusLoaded,
    isStandalone,
    notifPerm,
    storagePersisted,
  ]);

  const canShow =
    queuedPrompt &&
    Boolean(userEmail) &&
    !securityPromptOpen &&
    !tourOpen &&
    (notifPerm === "default" || storagePersisted === false);

  const dismissPrompt = () => {
    writePermsPrompted(userEmail);
    setQueuedPrompt(false);
  };

  const handleAllowAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (notifPerm === "default") {
        await requestAppNotifications();
      }
      if (storagePersisted === false) {
        await requestPersistentStorage();
      }
    } finally {
      writePermsPrompted(userEmail);
      setBusy(false);
      setQueuedPrompt(false);
    }
  };

  if (!canShow) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-perms-title"
      className="fixed inset-0 z-[88] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        className="fixed inset-0"
        onClick={() => {
          if (!busy) dismissPrompt();
        }}
      />
      <div className="sheet nav-view-enter relative z-10 w-full max-w-md rounded-t-[28px] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:rounded-[28px] sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border/70 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-500/15 text-brand-400">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="pwa-perms-title"
                className="text-base font-bold tracking-tight"
              >
                App Permissions
              </h2>
              <p className="text-xs text-muted-foreground">
                Recommended for installed Chelav alerts &amp; offline
                reliability
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={dismissPrompt}
            aria-label="Skip permissions"
            className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          {notifPerm === "default" && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-secondary/25 p-3">
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
              <div>
                <p className="font-semibold text-foreground">
                  Bill &amp; Due Notifications
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  Get helpful reminders before credit card due dates and monthly
                  EMIs.
                </p>
              </div>
            </div>
          )}

          {storagePersisted === false && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-secondary/25 p-3">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
              <div>
                <p className="font-semibold text-foreground">
                  Persistent Offline Storage
                </p>
                <p className="mt-0.5 text-muted-foreground">
                  Keeps your offline shell and lock preferences safe when device
                  storage runs low.
                </p>
              </div>
            </div>
          )}
        </div>

        <p className="mt-3 text-[11px] text-muted-foreground">
          Optional — if you skip or deny, Chelav keeps working normally and you
          can manage permissions anytime in Settings.
        </p>

        <div className="mt-4 flex items-center justify-end gap-2 border-t border-border/70 pt-3.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={dismissPrompt}
          >
            Not Now
          </Button>
          <Button
            type="button"
            size="sm"
            loading={busy}
            onClick={() => void handleAllowAll()}
          >
            Allow Permissions
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PermissionsSettingsCard() {
  const notifPerm = useNotificationPermission();
  const storagePersisted = useStoragePersisted();
  const {
    enabled: lockEnabled,
    biometricEnabled,
    passwordEnabled,
  } = useBiometricSecurity();
  const [busyKey, setBusyKey] = useState<"notif" | "storage" | null>(null);

  const handleEnableNotifications = async () => {
    setBusyKey("notif");
    try {
      await requestAppNotifications();
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnableStorage = async () => {
    setBusyKey("storage");
    try {
      await requestPersistentStorage();
    } finally {
      setBusyKey(null);
    }
  };

  const hasMissingOptional =
    notifPerm === "default" ||
    notifPerm === "denied" ||
    storagePersisted === false;

  return (
    <Card id="permissions">
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              App Permissions &amp; Readiness
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Chelav works even without these permissions, though some alerts or
              offline safeguards stay limited.
            </p>
          </div>
          <Badge tone={hasMissingOptional ? "warning" : "success"}>
            {hasMissingOptional ? "Action Optional" : "Ready"}
          </Badge>
        </div>

        {/* Notifications */}
        <div className="rounded-2xl border border-border/70 bg-secondary/20 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              {notifPerm === "denied" || notifPerm === "unsupported" ? (
                <BellOff className="h-3.5 w-3.5 text-amber-500" />
              ) : (
                <Bell className="h-3.5 w-3.5 text-brand-400" />
              )}
              <span>Notifications</span>
            </div>
            <Badge
              tone={
                notifPerm === "granted"
                  ? "success"
                  : notifPerm === "denied" || notifPerm === "default"
                    ? "warning"
                    : "neutral"
              }
            >
              {notifPerm === "granted"
                ? "Allowed"
                : notifPerm === "denied"
                  ? "Blocked"
                  : notifPerm === "default"
                    ? "Not Granted"
                    : "Browser Tab"}
            </Badge>
          </div>

          {notifPerm === "granted" && (
            <p className="text-[11px] text-muted-foreground">
              Notifications are enabled for card bill and reminder alerts.
            </p>
          )}

          {notifPerm === "default" && (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                Permission has not been granted yet. Allow notifications to
                receive due-date alerts cleanly.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={busyKey === "notif"}
                onClick={() => void handleEnableNotifications()}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Allow Notifications</span>
              </Button>
            </div>
          )}

          {notifPerm === "denied" && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-700 dark:text-amber-300">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Notifications were blocked in your browser or device settings.
                To enable them later, open your browser/OS{" "}
                <strong>Site settings → Notifications</strong> and choose{" "}
                <strong>Allow</strong> for Chelav.
              </span>
            </div>
          )}

          {notifPerm === "unsupported" && (
            <p className="text-[11px] text-muted-foreground">
              Your current browser tab does not expose PWA notification
              permissions. Install Chelav to your Home Screen to enable alerts
              where supported.
            </p>
          )}
        </div>

        {/* Persistent Storage */}
        <div className="rounded-2xl border border-border/70 bg-secondary/20 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <HardDrive className="h-3.5 w-3.5 text-brand-400" />
              <span>Persistent Storage</span>
            </div>
            <Badge
              tone={
                storagePersisted === true
                  ? "success"
                  : storagePersisted === false
                    ? "warning"
                    : "neutral"
              }
            >
              {storagePersisted === true
                ? "Protected"
                : storagePersisted === false
                  ? "Standard"
                  : "Checking"}
            </Badge>
          </div>
          {storagePersisted === true ? (
            <p className="text-[11px] text-muted-foreground">
              Cached offline files and device preferences are protected from
              automatic cleanup.
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                Not granted yet — your browser may clear cached offline files
                when storage is tight.
              </p>
              {storagePersisted === false && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={busyKey === "storage"}
                  onClick={() => void handleEnableStorage()}
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Protect Offline Storage</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {/* App Lock Status summary */}
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-border/70 bg-secondary/20 p-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            {lockEnabled ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" />
            )}
            <span>Biometric / PIN Lock</span>
          </div>
          <Badge tone={lockEnabled ? "success" : "neutral"}>
            {lockEnabled
              ? biometricEnabled && passwordEnabled
                ? "Bio + PIN"
                : biometricEnabled
                  ? "Biometric"
                  : "Password"
              : "Not Set"}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
