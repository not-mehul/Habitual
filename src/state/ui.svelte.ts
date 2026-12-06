// Navigation and transient UI state shared between components.

import { navigate, showNew } from 'dusk-dawn';
import { t } from '../i18n';
import type { IsoWeek } from '../domain/dates';
import { NO_FILTER, type EnergyFilter } from '../domain/filters';
import type { GuideSection } from '../lib/guide';

export type Tab = 'today' | 'tasks' | 'skills' | 'insights' | 'profile' | 'settings';
export type ToastKind = 'success' | 'error' | 'info' | 'celebrate';

export interface ToastAction {
  label: string;
  run: () => void;
  /** Called when the toast goes away without the action being taken. */
  dismissed?: () => void;
}

export interface Toast {
  message: string;
  kind: ToastKind;
  key: number;
  action?: ToastAction;
  /** Fading out. */
  leaving?: boolean;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  /** The verb on the committing button: "Restore defaults", not "OK". */
  action: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

/** How long a toast stays (style.md §8.12): longer when it offers an action. */
export const TOAST_MS = 4000;
export const TOAST_ACTION_MS = 6000;
/** --dur-exit */
const TOAST_EXIT_MS = 160;

/** A medal or a rank emblem, to show in its own card. */
export type ArtRef = { kind: 'badge'; id: string } | { kind: 'rank'; index: number };

/** What the task form is doing: a new task (optionally in a skill), or editing one. */
export type TaskFormState = { mode: 'create'; skillId?: string } | { mode: 'edit'; taskId: string };
/** What the skill form is doing. */
export type SkillFormState = { mode: 'create' } | { mode: 'edit'; skillId: string };

class UiState {
  tab = $state<Tab>('today');
  /** The task whose detail sheet is open. */
  taskId = $state<string | null>(null);
  /** The skill whose detail sheet is open. */
  skillId = $state<string | null>(null);
  taskForm = $state.raw<TaskFormState | null>(null);
  skillForm = $state.raw<SkillFormState | null>(null);
  /** The duration task being completed, asking how long it took. */
  completing = $state<string | null>(null);
  /** The task being completed came from Quick Pick. */
  completingQuick = $state(false);
  /** The timer's full view is open. */
  timerOpen = $state(false);
  /** Today's Energy Filter, kept while moving between tabs. */
  energy = $state.raw<EnergyFilter>(NO_FILTER);
  catalogOpen = $state(false);
  /** The week shown in review, if open. */
  review = $state<IsoWeek | null>(null);
  /** The guide to how Habitual works, open at a section. */
  guide = $state<GuideSection | null>(null);
  /** Quick Pick is open on Today. */
  picking = $state(false);
  badgesOpen = $state(false);
  /** The medal or rank emblem open in its detail card. */
  detail = $state.raw<ArtRef | null>(null);
  /** New badges and ranks waiting to be revealed, one card at a time. */
  reveals = $state.raw<ArtRef[]>([]);
  /** A skill just made from inside the task form, for the form to pick. */
  newSkillId = $state<string | null>(null);

  private drafts = new Map<string, unknown>();

  /**
   * A form closed with something typed and not saved: it goes, with Undo,
   * which keeps the draft for the form to take and reopens it (style.md §8.12).
   */
  discarded(key: string, draft: unknown, reopen: () => void): void {
    this.notify(t('draft.discarded'), 'info', {
      label: t('action.undo'),
      run: () => {
        this.drafts.set(key, draft);
        reopen();
      },
    });
  }

  /** The draft Undo brought back for this form, once. */
  takeDraft<T>(key: string): T | undefined {
    const draft = this.drafts.get(key) as T | undefined;
    this.drafts.delete(key);
    return draft;
  }

  /**
   * Brings something just made into view, with a glow (style.md §11.2),
   * once the sheet it was made in has gone: in the sheet still open under
   * it if it shows there (a skill's tasks), else on the page.
   */
  spotlight(selector: string): void {
    if (typeof document === 'undefined') return;
    const open = () => document.querySelectorAll('dialog[open]').length;
    const before = open();
    let frames = 0;
    const land = () => {
      if (open() >= before && before > 0 && ++frames < 90) {
        requestAnimationFrame(land);
        return;
      }
      const shown = [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => el.getClientRects().length > 0);
      showNew(shown.at(-1));
    };
    requestAnimationFrame(land);
  }
  toast = $state.raw<Toast | null>(null);
  confirmRequest = $state.raw<ConfirmRequest | null>(null);
  /** Overlays (dialogs, popups) register here so the Android back button can close them. */
  private closers: (() => void)[] = [];

  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private toastKey = 0;

  /** Shows one toast, replacing any current one. */
  notify(message: string, kind: ToastKind = 'info', action?: ToastAction): void {
    if (!this.toast?.leaving) this.toast?.action?.dismissed?.();
    this.toast = { message, kind, key: ++this.toastKey, action };
    this.resumeToast();
  }

  private toastHolds = 0;
  /**
   * Keeps the toast (and its Undo) from timing out while something covers
   * it, such as a medal's reveal card; its full time starts again once the
   * last hold is released.
   */
  holdToast(): () => void {
    this.toastHolds += 1;
    this.pauseToast();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.toastHolds -= 1;
      this.resumeToast();
    };
  }

  /** Holds the toast on screen while it is touched or hovered. */
  pauseToast(): void {
    clearTimeout(this.toastTimer);
  }

  resumeToast(): void {
    clearTimeout(this.toastTimer);
    const toast = this.toast;
    if (!toast || this.toastHolds > 0) return;
    this.toastTimer = setTimeout(() => this.dismissToast(toast.key), toast.action ? TOAST_ACTION_MS : TOAST_MS);
  }

  dismissToast(key: number): void {
    const toast = this.toast;
    if (toast?.key !== key || toast.leaving) return;
    clearTimeout(this.toastTimer);
    toast.action?.dismissed?.();
    this.toast = { ...toast, action: undefined, leaving: true };
    setTimeout(() => {
      if (this.toast?.key === key) this.toast = null;
    }, TOAST_EXIT_MS);
  }

  /** Runs the toast's action and closes it. */
  actOnToast(): void {
    const toast = this.toast;
    if (!toast?.action) return;
    clearTimeout(this.toastTimer);
    this.toast = null;
    toast.action.run();
  }

  /** Asks in a confirm modal (style.md §8.10). Only for what can't be undone. */
  confirm(request: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    this.confirmRequest?.resolve(false);
    return new Promise((resolve) => {
      this.confirmRequest = {
        ...request,
        resolve: (ok) => {
          this.confirmRequest = null;
          resolve(ok);
        },
      };
    });
  }

  /** Where Settings, a secondary screen, goes back to. */
  private returnTo: Exclude<Tab, 'settings'> = 'today';

  /**
   * Shows a section. Settings slides in, a screen deeper, and back out
   * (style.md §11.2); between the main tabs the content slides on its own
   * (axisStage in App).
   */
  go(tab: Tab): void {
    const from = this.tab;
    if (tab === from) {
      globalThis.scrollTo?.({ top: 0 });
      return;
    }
    if (tab === 'settings') this.returnTo = from as Exclude<Tab, 'settings'>;
    const direction = tab === 'settings' ? 'forward' : from === 'settings' ? 'back' : 'none';
    void navigate(direction, () => {
      this.tab = tab;
      globalThis.scrollTo?.({ top: 0 });
    });
  }

  /** Leaves Settings for the section it was opened from. */
  closeSettings(): void {
    this.go(this.returnTo);
  }

  pushOverlay(close: () => void): () => void {
    this.closers.push(close);
    return () => {
      this.closers = this.closers.filter((c) => c !== close);
    };
  }

  /** Handles Android back. Returns false when the app should exit. */
  back(): boolean {
    const close = this.closers.pop();
    if (close) {
      close();
      return true;
    }
    if (this.tab === 'settings') {
      this.closeSettings();
      return true;
    }
    if (this.tab !== 'today') {
      this.go('today');
      return true;
    }
    return false;
  }
}

export const ui = new UiState();
