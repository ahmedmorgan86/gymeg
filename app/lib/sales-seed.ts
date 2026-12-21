/**
 * The seeded population for the sales desk: exactly the numbers a send record proves were messaged,
 * with the evidence for each row. Loaded once by the desk's setup, never widened afterwards.
 *
 * Source: gymeg-sales-seed.md, compiled from the sending agents' own records —
 *   wave 1: the follow-up round's handover threads.csv (16 numbers, send times 13:29-14:04 on 7 Dec)
 *   wave 1 follow-up: that round's final report (15 sent, 18:47-18:57 on 8 Dec)
 *   wave 2: the Alexandria sending agent's final report (18 sent, 19:14-19:38 on 8 Dec)
 * Five are 'replied': Transformers (auto-reply 7 Dec) plus چيم زمان, UNITED GYM, COBRA GYM and
 * Olympic Gym Janaklees (auto-replies on 8 Dec). The 8 December rule counted an auto-reply as a reply.
 */

export type SeededSend = { position: 1 | 2; kind: 'original' | 'followup'; sentAt: string; evidence: string };
export type SeededContact = {
  key: string;
  gym: string;
  /** International digits, no plus — the form whatsappPhone produces. */
  phone: string;
  state: 'active' | 'replied';
  sends: SeededSend[];
};

const W1 = 'handover threads.csv (7 Dec 13:29-14:04)';
const W1F = 'follow-up round report (8 Dec 18:47-18:57)';
const W2 = 'Alexandria wave report (8 Dec 19:14-19:38)';

const wave1 = (key: string, gym: string, phone: string, first: string, followUp: string | null, state: 'active' | 'replied' = 'active'): SeededContact => ({
  key, gym, phone, state,
  sends: followUp
    ? [{ position: 1, kind: 'original', sentAt: `2026-12-07T${first}:00+02:00`, evidence: W1 }, { position: 2, kind: 'followup', sentAt: `2026-12-08T${followUp}:00+02:00`, evidence: W1F }]
    : [{ position: 1, kind: 'original', sentAt: `2026-12-07T${first}:00+02:00`, evidence: W1 }],
});

const wave2 = (key: string, gym: string, phone: string, first: string, state: 'active' | 'replied' = 'active'): SeededContact => ({
  key, gym, phone, state,
  sends: [{ position: 1, kind: 'original', sentAt: `2026-12-08T${first}:00+02:00`, evidence: W2 }],
});

export const SALES_SEED: SeededContact[] = [
  // Wave 1 — 16 numbers, 7 Dec.
  wave1('w1-evolution', 'Evolution Gym', '201064775515', '13:29', '18:47'),
  wave1('w1-power-fitness', 'Power Fitness Gym', '201281875128', '13:30', '18:47'),
  wave1('w1-one-fit', 'One Fit Gym', '201553044753', '13:31', '18:47'),
  wave1('w1-fit-zone', 'Fit Zone', '201028888504', '13:32', '18:49'),
  wave1('w1-fit-plus-rashdy', 'Fit Plus Gym (Rashdy branch number)', '201156664424', '13:40', '18:50'),
  wave1('w1-eagle', 'Eagle Gym', '201100019923', '13:41', '18:50'),
  wave1('w1-grand', 'Grand Gym', '201229902405', '13:42', '18:52'),
  wave1('w1-power-gym', 'Power Gym', '201224702728', '13:50', '18:52'),
  wave1('w1-world-gym-alex', 'World Gym Alex', '201278838114', '13:50', '18:52'),
  wave1('w1-dragon', 'Dragon Gym', '201222464175', '13:50', '18:54'),
  wave1('w1-befit360', 'BeFit 360', '201101360360', '13:51', '18:55'),
  wave1('w1-samia-allouba', 'Samia Allouba', '201003393160', '13:59', '18:55'),
  wave1('w1-h2o', 'H2O Gym & Spa', '201159300002', '14:01', '18:57'),
  wave1('w1-sport-addicts', 'Sport Addicts', '201025929319', '14:02', '18:57'),
  wave1('w1-pro-plus-2', 'Pro Plus (second number)', '201211133157', '14:04', '18:57'),
  wave1('w1-transformers', 'Transformers Gym', '201021219000', '14:00', null, 'replied'),

  // Wave 2 — 18 numbers, 8 Dec.
  wave2('w2-ems-easy-fit', 'EMS Easy Fit - Smouha', '201121112737', '19:14'),
  wave2('w2-gym-zaman', 'چيم زمان (GYM Zaman)', '201270229161', '19:15', 'replied'),
  wave2('w2-leader', 'Leader Gym', '201515068372', '19:15'),
  wave2('w2-blow-up', 'Blow Up Gym', '201100534000', '19:15'),
  wave2('w2-golds-elite', "Gold's Gym Elite San Stefano", '201017770000', '19:21'),
  wave2('w2-karam-gaber', 'Karam Gaber Academy', '201010003313', '19:22'),
  wave2('w2-hammam-miami', 'Hammam Gym Miami', '201030016215', '19:22'),
  wave2('w2-makani', 'Makani Gym', '201155009596', '19:24'),
  wave2('w2-united', 'UNITED GYM', '201222316782', '19:26', 'replied'),
  wave2('w2-uphill', 'UpHill Gym & Sports Facility', '201027024202', '19:30'),
  wave2('w2-unlimited', 'Unlimited Gym', '201022444200', '19:31'),
  wave2('w2-hype', 'Hype Gym & Fitness', '201066164500', '19:31'),
  wave2('w2-cobra', 'COBRA GYM', '201012660837', '19:31', 'replied'),
  wave2('w2-tycoons', 'Tycoons Fitness', '201025049297', '19:37'),
  wave2('w2-omega', 'Omega Gym', '201040234150', '19:37'),
  wave2('w2-olympic-janaklees', 'Olympic Gym Janaklees', '201270663279', '19:38', 'replied'),
  wave2('w2-turbo', 'Turbo Calisthenics & Pole Fitness', '201147240421', '19:38'),
  wave2('w2-royal', 'Royal Gym', '201111147649', '19:38'),
];

export const SALES_SEED_TOTALS = { contacts: 34, replied: 5, active: 29, atTwoMessages: 15, atOneMessage: 19 };
