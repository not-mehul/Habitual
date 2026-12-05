import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOAST_ACTION_MS, TOAST_MS, ui } from '../../src/state/ui.svelte';

describe('the toast', () => {
  afterEach(() => vi.useRealTimers());

  it('waits while held (a reveal card over it), then gets its full time again', () => {
    vi.useFakeTimers();
    const release = ui.holdToast();
    ui.notify('+125 XP. Boss Project defeated', 'celebrate', { label: 'Undo', run: () => undefined });
    vi.advanceTimersByTime(TOAST_ACTION_MS * 3);
    expect(ui.toast?.leaving).toBeFalsy();
    release();
    release(); // a second release changes nothing
    vi.advanceTimersByTime(TOAST_ACTION_MS - 100);
    expect(ui.toast?.leaving).toBeFalsy();
    vi.advanceTimersByTime(200);
    expect(ui.toast?.leaving).toBe(true);
  });

  it('times out as before when nothing holds it', () => {
    vi.useFakeTimers();
    ui.notify('Saved', 'success');
    vi.advanceTimersByTime(TOAST_MS + 1);
    expect(ui.toast?.leaving).toBe(true);
  });
});
