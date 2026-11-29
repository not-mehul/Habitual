// A second-by-second clock for the timer's display. It only ticks while a
// component reads it, so nothing runs when no timer is on screen.

import { createSubscriber } from 'svelte/reactivity';

const subscribe = createSubscriber((update) => {
  const id = setInterval(update, 1000);
  return () => clearInterval(id);
});

/** The current time, refreshed every second for whoever reads it. */
export function ticking(): Date {
  subscribe();
  // A fresh value on each read, not a reactive Date: the subscriber above is what re-runs readers.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  return new Date();
}
