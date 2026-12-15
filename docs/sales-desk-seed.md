# Sales seed: every gym a send record proves was messaged, and nothing else

Compiled 15 Dec 2026 from the sending agents' own reports, not from the plan and not from memory.
Every row below names where its evidence lives. `position` is the place in the message sequence
(1 first message, 2 follow-up, 3 final); the cadence may take a contact to 3 and no further, and the
database refuses a fourth (§3 of the spec).

## Wave 1 — first message 7 Dec 2026, from 01097905455 via WhatsApp Web
Evidence: the follow-up round's handover `threads.csv` (key, gym, international number, first-message
time, thread URL), read in full from that agent's transcript.

| gym | phone_e164 | pos 1 | pos 2 | state |
|---|---|---|---|---|
| Evolution Gym | 201064775515 | 2026-12-07 13:29 | 2026-12-08 18:47 | active |
| Power Fitness Gym | 201281875128 | 2026-12-07 13:30 | 2026-12-08 18:47 | active |
| One Fit Gym | 201553044753 | 2026-12-07 13:31 | 2026-12-08 18:47 | active |
| Fit Zone | 201028888504 | 2026-12-07 13:32 | 2026-12-08 18:49 | active |
| Fit Plus Gym (Rashdy branch number) | 201156664424 | 2026-12-07 13:40 | 2026-12-08 18:50 | active |
| Eagle Gym | 201100019923 | 2026-12-07 13:41 | 2026-12-08 18:50 | active |
| Grand Gym | 201229902405 | 2026-12-07 13:42 | 2026-12-08 18:52 | active |
| Power Gym | 201224702728 | 2026-12-07 13:50 | 2026-12-08 18:52 | active |
| World Gym Alex | 201278838114 | 2026-12-07 13:50 | 2026-12-08 18:52 | active |
| Dragon Gym | 201222464175 | 2026-12-07 13:50 | 2026-12-08 18:54 | active |
| BeFit 360 | 201101360360 | 2026-12-07 13:51 | 2026-12-08 18:55 | active |
| Samia Allouba | 201003393160 | 2026-12-07 13:59 | 2026-12-08 18:55 | active |
| H2O Gym & Spa | 201159300002 | 2026-12-07 14:01 | 2026-12-08 18:57 | active |
| Sport Addicts | 201025929319 | 2026-12-07 14:02 | 2026-12-08 18:57 | active |
| Pro Plus (second number) | 201211133157 | 2026-12-07 14:04 | 2026-12-08 18:57 | active |
| Transformers Gym | 201021219000 | 2026-12-07 14:00 | — | replied |

Evidence for pos 2: the follow-up round's final report ("15 sent, each verified after Enter, composer
empty, no error, message visible in the thread"), listing the three gyms per batch and the batch
times 18:47, 18:49-18:50, 18:52, 18:54-18:55, 18:57. Transformers is `replied`: its business account
auto-replied at 14:00 on 7 Dec, and the rule used that day counts an auto-reply as a reply.

The follow-up text sent as position 2, verbatim from the handover:
"مساء الخير، متابعة صغيرة من GymEG على رسالتي. لو التوقيت مش مناسب، مفيش أي مشكلة. ولو تحب، مكالمة
10 دقايق أوريك فيها النظام شغال، أو أبعتلك ملف العرض PDF. والتجربة تبدأ من هنا:
https://gymeg.com/sign-in?register=1 — GymEG"

## Wave 2 — first message 8 Dec 2026, 19:14-19:38, same number and mechanism
Evidence: the sending agent's final report to main, which lists each gym with its number, the account
name it saw, and the send time; plus the batch reports it sent after each batch.

| gym | phone_e164 | pos 1 | state |
|---|---|---|---|
| EMS Easy Fit - Smouha | 201121112737 | 2026-12-08 19:14 | active |
| چيم زمان (GYM Zaman) | 201270229161 | 2026-12-08 19:15 | replied |
| Leader Gym | 201515068372 | 2026-12-08 19:15 | active |
| Blow Up Gym | 201100534000 | 2026-12-08 19:15 | active |
| Gold's Gym Elite San Stefano | 201017770000 | 2026-12-08 19:21 | active |
| Karam Gaber Academy | 201010003313 | 2026-12-08 19:22 | active |
| Hammam Gym Miami | 201030016215 | 2026-12-08 19:22 | active |
| Makani Gym | 201155009596 | 2026-12-08 19:24 | active |
| UNITED GYM | 201222316782 | 2026-12-08 19:26 | replied |
| UpHill Gym & Sports Facility | 201027024202 | 2026-12-08 19:30 | active |
| Unlimited Gym | 201022444200 | 2026-12-08 19:31 | active |
| Hype Gym & Fitness | 201066164500 | 2026-12-08 19:31 | active |
| COBRA GYM | 201012660837 | 2026-12-08 19:31 | replied |
| Tycoons Fitness | 201025049297 | 2026-12-08 19:37 | active |
| Omega Gym | 201040234150 | 2026-12-08 19:37 | active |
| Olympic Gym Janaklees | 201270663279 | 2026-12-08 19:38 | replied |
| Turbo Calisthenics & Pole Fitness | 201147240421 | 2026-12-08 19:38 | active |
| Royal Gym | 201111147649 | 2026-12-08 19:38 | active |

The four `replied` rows above are the gyms whose business accounts auto-replied within minutes, per
the same report ("چيم زمان, UNITED GYM, COBRA GYM and Olympic Gym Janaklees each fired a business
auto-reply"). The 8 December rule counts an auto-reply as a reply, so they are not followed up. The
rule is unchanged.

Not messaged, so not in the population: Body GYM 01018000038 and FIT90 01097777179 (WhatsApp said not
on WhatsApp), Fit Plus Loran 01116665101, Score 01026000782, Your Gym 01009111151, Pro Plus main
01274464446, and N2 and Max (landlines only).

## Totals
- 34 numbers messaged, no number repeated across the two waves.
- 5 are `replied` (Transformers plus the four above). 29 are live: 15 at two messages, 14 at one.
- Nothing has been sent to any gym since 19:38 on 8 Dec.
- The device linked on 7 Dec was removed at about 19:40 on 8 Dec: the closing agent logged out from
  inside WhatsApp Web and its screenshot shows the QR screen.

## Corrections to earlier statements, so nobody repeats them
- An earlier report to main said the linked device was never removed. That was true of the follow-up
  round at 18:57 and false twenty minutes later: the wave-2 agent logged out at 19:40. The device is
  not linked today.
- The "26 gyms on 8 December morning" line in memory has no transcript behind it: no agent chat
  exists in that window and no send record was found. It is not counted here. If such a wave
  happened, it would be extra numbers, and they can be added later from a record rather than guessed.

## Open questions this file does not settle
1. Whether a reply arrived to any of the 34 numbers since 8 Dec. Nothing in the records says one did;
   that is not the same as knowing none did, and the desk is the thing that will tell us.
2. Whether Ahmed wants the 4 auto-repliers treated as live leads. The cadence leaves them alone;
   the desk still shows their messages.
