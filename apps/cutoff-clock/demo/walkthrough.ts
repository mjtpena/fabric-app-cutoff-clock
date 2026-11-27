import type { DemoScript } from '@x10/shared/demo';

const CLAIRE = 'demo-manager';

export const script: DemoScript = {
  title: 'Cutoff Clock: capacity-aware carrier cutoffs and storefront banner governance',
  persona: CLAIRE,
  scenes: [
    {
      id: 'hook',
      say: [
        'Holiday storefront banners are often typed a month early and forgotten while carrier blackouts and full docks quietly break them.',
        'Cutoff Clock draws every carrier lane as a concentric ring on an astronomical dial.',
        'Bright arcs cover the days an order can still ship, radial bars show daily dock capacity, and dark notches mark carrier blackouts.',
      ],
      async run(h) {
        await h.goto('/', CLAIRE);
        await h.pause(3500);
      },
    },
    {
      id: 'lens',
      say: [
        'Switch to the Capacity lens to spot which lanes hit ninety-five percent booked.',
        'When a lane fills up on its nominal last ship day, the ring draws a dashed warning bridge showing both the full day and the earlier effective cutoff.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Capacity/ }));
        await h.pause(3000);
        await h.click(h.page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: /Last ship day/ }));
        await h.pause(2400);
      },
    },
    {
      id: 'today',
      say: [
        'Today ranks drifted banners, pending extensions, and full capacity days.',
        'Metro Overnight Air has drifted ninety minutes past its recomputed cutoff, so clicking it focuses the ring and shows both DC time and customer-local time.',
      ],
      async run(h) {
        await h.click(h.page.getByRole('button', { name: /Metro Overnight Air banner drifted/ }));
        await h.pause(3200);
      },
    },
    {
      id: 'view-as',
      say: [
        'Switch View as to Manager and routine lanes step back so only drifted banners and pending approvals stand out.',
      ],
      async run(h) {
        await h.page.keyboard.press('Escape');
        await h.click(h.page.getByRole('radiogroup', { name: 'View as' }).getByRole('radio', { name: 'Manager' }));
        await h.pause(2600);
      },
    },
    {
      id: 'chime',
      say: [
        'In Chime, you can never promise a date later than the computed p90 evidence.',
        'A promise dated after p90 is refused immediately with the true p90 cutoff shown, while valid updates publish cleanly or route to manager approval.',
      ],
      async run(h) {
        await h.goto('/chime?code=NS-EXP-M', CLAIRE);
        await h.pause(3000);
      },
    },
    {
      id: 'close',
      say: [
        'Cutoff Clock: evidence-based shipping windows, capacity-shifted cutoffs, and zero silent banner drift.',
      ],
      async run(h) {
        await h.goto('/', CLAIRE);
        await h.pause(2800);
      },
    },
  ],
};
