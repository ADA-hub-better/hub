# Ascendance Hub

The staff system for **Ascendance Academy** (dance, circus and acro, 9A Resolution Drive, Caringbah).
Built on the same ideas as AMA OS, reworked for how Ascendance runs: no terms, start any time,
a 7-day Unlimited Class Pass instead of a single trial, free make-ups, 1 month's notice, five Stars age groups.

**Try it without signing in:** open the site with `?demo=1` (sample families, stored only in that browser, nothing is sent).

## What staff can do
| Screen | What it's for |
|---|---|
| Search (Ctrl K or /) | Find any family by parent, child, mobile or email, any class, any screen, or start an action (book a pass, new hold…) from anywhere. On phones it's the bar at the top |
| My Day | **Needs you now** (everything waiting, one tap to each list), then today's classes, class passes, this week's holds and last classes, to-dos, birthdays |
| Keep in touch | Students who've missed 2+ weeks, new families due a week 1 / 4 / 8 check-in, and EFC overdue payments. Call or text, then log what happened (saved as a family note) |
| Timetable | The 2027 timetable (84 classes, Mon–Sat), filter by Stars group or style; tap a class for the roll |
| Class roll | Here / Away per student. Away gives a free make-up (8 weeks by default); make-ups and pass visitors can be added |
| Families | Search, family card, children, membership, regular classes, make-ups owed, notes, to-dos, message history |
| Book a trial | Like AMA OS: find the family or add them, up to four children, then the trial type, class, day and time from the timetable (right age only, spots left, closed days left out) and an optional fact find saved as a family note. Pick a **free trial** (one class, stored as a pass that starts and ends that day) or the **7-day class pass** from the first class picked; either way the child is on that roll. Warns if they already have one. **Rebook** on a pass nobody has used yet moves it to a new class |
| Class passes | Book a 7-day Unlimited Class Pass, track visits, mark Joined (plan + classes) or Not joining (with reason). **From the website**: bookings from the public booking page, one tap to book the pass or put them on a class waitlist. **Referrals**: rewards earned when a friend joins |
| Waitlists | On each class page: add a student or a new family, Offer spot (they get a link to say yes or no within 48 hours), then Enrol. My Day shows open spots and accepted offers |
| Re-enrolment | Create a link for every current family; they confirm, ask for changes or say they're leaving. Changes and leavers become to-dos |
| Holds & cancels | Works like AMA OS. **Holds:** find the family, why, dates, notes, preview, save. Medical holds up to 6 weeks go straight to the parent to sign; anything else waits for the owner (Approve, Change dates and approve, Decline). Then the stages: family to sign, medical certificate (the parent can upload it on the signing page), put on hold in EFC, restart billing in EFC. Extend, Edit, Cancelling instead. **Cancels:** why, what to say, the offer, staying or cancelling (a save is just logged), then notice: emailed, not yet (30 days start when they sign) or in person; an early stop goes to the owner. Then Done in EFC. Count tiles, search, Forms sent and History. EFC is still changed by hand, as in AMA OS |
| Progress | Level pathway stars per class or per child (the starter skills list is a placeholder to replace) |
| Instructor hub | The studio's curriculum for staff: lesson plans, skills, routines and documents, with search. Copied from the GHL course on 29 Dec 2026 (the lessons are only in the database, never in this repository). Managers and owners edit, add video links, and hide a section until it's needed; hidden ones can't be read by teachers or front desk. Pictures are in the private `lessons` folder. Videos still in GHL open there: adding someone in Settings → Staff checks GHL for the tag `ada staff full access` (which opens the course) and adds it if it's missing |
| Shows & exams | Concerts, exams and competitions. Each routine (or exam level) has a class, costume and fee; "Add whole class" fills it in. Track sizes, costume order (a size tally to order from), handed out, paid and exam results. **Ready for an exam** lists students with every star in a level. No-photo and medical flags show next to each child |
| Incidents | Report an injury, illness or near miss (also from the class roll): who, when, what happened, first aid, parent told. Serious ones, or a parent not told yet, make a to-do; reports are kept on the family and can be printed |
| Cancel → save step | Built into the cancellation form: every reason has words to say and the offer to try first. Saves are logged and counted on the Dashboard |
| Dashboard | Owner and admins: students, weekly membership value, pass conversion, saves vs cancellations, check-ins, overdue, joining vs leaving by week, fullest and emptiest classes, why families leave, how new families found you |
| Keep-in-touch texts | We miss you (2 weeks away), new family week 1 and week 4, happy birthday, level complete (sent when the last star of a level is ticked), re-enrolment reminder after 5 days. All start as Record only. Every text can use `{app}`, the family's parent app link |
| Automatic messages | Every text and email the hub prepares: Ready to send, Record only, Sent, Skipped |
| Texts & emails | Every text and email the hub can send, by section, on Texts and Emails tabs. All start switched off. Tap one for the exact wording, a preview with a sample family and its links; an **owner** approves it and switches it on. One master **Sending** switch (owners only) covers automatic messages, family emails and the daily email. New wording or timing needs approving again. The database enforces all of this, so an unapproved message can only ever be recorded |
| Workflows | A GHL-style map: each section's messages in order with what starts them, plus workflows you build: pick a section and what starts it (class pass starts or ends, hold starts or ends, last class, make-up running out, family joins, child away from class, birthday, a show or exam), then add texts and emails with a wait before each. New steps start off until an owner approves them. They run in the hub's daily sweep, once per family per moment |
| Settings | Studio details, staff and roles, membership plans, classes, skills, call scripts, opening/closing checklists, EFC (owner and admin only) |
| Staff access | Settings → Staff access: one card per person. Switch them on or off, make them an owner, set how they sign in, and choose what they can use, group by group: the switch lets them see it, **Edit** lets them change it. Everyone starts with what their role has (Managers, Front desk, Teachers), and only what differs is saved (settings key `access`), with one button to undo it. Owners always have everything, and only owners change permissions, staff roles, card payments and daily limits. The list is `PERMS` in `site/app.js` and `perm_defaults()` in the database (0045) (a test keeps them the same); the database checks each one (`can_do`), and screens hide what a person can't use. Names, classes, medical notes and holds stay readable to all staff because rolls and My Day need them. Defaults: front desk takes holds and cancellations, managers see them and **Recommend to the owner**, owners approve; payroll is owners only |
| Mobile and PIN | Staff sign in with their mobile and a 4 or 6 digit PIN (email, passkey and link still work). An owner sets the PIN, or sends a link that works once within 3 days so the person chooses their own at `/pin/`. A manager can do this only for people who can't do more than they can. The PIN is kept as a slow hash with a key that stays in the database (0050); 5 wrong tries lock that mobile for 15 minutes, then longer each time. The `staff-pin` function checks it and must be deployed with **JWT checking off**, because people use it before they are signed in |
| Profile photos | Add photo on each child's card (family page) and on each staff member (Settings → Staff access). Shrunk on the device, kept in a private store only signed-in staff can open, and shown as the avatar on the family page, class roll, lists and the check-in kiosk tiles. Never public or in the parent app |
| Print requests | Managers ask (what, quantity, size, when, link to the design). Owners get a to-do and approve or decline; whoever asked gets a task to order it on Officeworks, then marks it ordered (order number, cost) and received. Every request kept on record; only owners approve (checked by the database) |
| Report cards | On each exam or grading in Shows & exams: a card per student, started from the result, their EFC level and the stars ticked; staff write what went well, what to work on and a comment (Draft with Claude: first name, level, result and stars only). Ready for the owner makes a to-do; only owners approve and share. Shared cards show in the family's parent app under My kids (nothing is texted or emailed), and print with the logo |
| Studio closures | Settings → Studio → Studio closures: breaks and holidays (name, first and last day). On closed days: no classes on My Day, the kiosk or the foyer TV (which says when classes are back), rolls say no class, the timetable warns two weeks ahead, the break doesn't count as anyone missing class (Keep in touch and workflows), the parent app shows no classes and make-ups can't be booked into it, and make-up credits can be extended by the closure's length |
| Teacher mode | Staff with the Teacher role get a simple hub: their classes today with medical and no-photo flags, one tap to the roll, their week, birthdays, the checklist, progress, shows and incidents. No money, messages or settings |
| Checklists | Opening and closing checklists on My Day (switches to Closing after 3pm). Ticks show who and when. Edit the items in Settings |
| Call scripts | "What to say" on Keep in touch and a Script button on class pass follow-ups: missed classes, new family check-ins, pass follow-up, overdue payment, phone enquiry, re-enrolment. Editable in Settings |
| Run sheet | On each show: put routines in stage order, and quick changes (a child in two routines close together) are flagged. Prints backstage lists per routine, a no-photo list for the photographer and a medical list |
| Settings → EFC | Pulls enrolled members from EFC Aquila (read only) and flags billing-not-training, possible ghosts, overdue, and members missing from the hub; family cards show their EFC row |
| Parent Hub (`/me/?t=…`) | Each family's own app, no login (same link as before, remembered on their phone). **Home**: notices, quick tiles, this week's classes, progress and latest stars. **Classes**: every upcoming class for 4 to 8 weeks; tap **Can't make it** (they're marked away with a "Parent told us" chip on the roll, a make-up credit is made, the desk gets a note, no "we missed you" text) and book the make-up straight away in another class (swap), undo until the class starts, cancel a booked make-up, and ask to move or add a regular class. **My kids**: classes, level progress, attendance, shows and fees, health and photos. **More**: plan, ask for a break, thinking of stopping, bring a friend, message us, contact details, studio info. Requests land as **Parent hub:** tasks (staff phones buzz). Link on the family page: copy, text, or make a new one |
| Star Stage (parent app game) | A dance rhythm game in the Parent Hub (gold **Play** button, or a link ending `#play`). Each child has their own stick-figure dancer and a world for each style they learn (dance, acro, circus, aerial). Tap the arrows in time to music the game makes itself; a full star meter does a star-power trick named after a real skill their teacher ticked off. **Real life opens the game:** 5 stages to start plus 3 more for every class attended; finishing a level at the studio opens the next chapter, and 8 stages done opens that chapter's Showcase (3 judges, 70% to pass); finishing every level opens an endless Encore. Coins are only for the game shop (outfits, hair, stages, sparkles) and the daily studio quiz; the database checks every save, caps coins per stage and blocks saves under 15 seconds apart. Saved in `game_state`. No chat, no public scores |
| Book a free trial (`/trial/`) | Public page for the website: up to three children, each with their school year, class, day and time from the timetable (right age, full classes and closed days left out, four weeks of open days ahead). Arrives under Class passes, **From the website**; **Book trial** opens the staff Book a trial screen filled in. The spot is held until staff book it or tap Not now. `?ref=CODE` credits the friend, `?style=ballet` pre-picks a class. Spam trap and rate limits built in |
| Booking page (`/book/`) | Public 7-day class pass booking for the website: school year shows only the right classes, full classes go to the waitlist, closed days are skipped (a break says when classes are back), `?ref=CODE` credits the friend. Spam trap and rate limits built in |
| Roster & hours | The week's shifts per staff member (owners and admins add, edit and copy last week). Staff clock in and out on My Day; Hours shows clocked against rostered hours, two weeks at a time, for pay runs. Admins can fix a forgotten clock-out |
| Birthday parties | Enquiry → booked → done, with package, guests, room, price, deposit and paid. Linked to a family when the mobile matches |
| Shop & stock | Uniform, merch, shoes and costume pieces with stock counts. Sold and Restock buttons, low-stock warnings (menu badge), sales this month, stock value and a history of every movement |
| Holiday workshops | A show of type Workshop: each day or session has its fee, and "Add a non-member" books children who aren't members (saved as lead families to invite to a class pass later) |
| Foyer TV (`#/tv`) | For a screen in the waiting area: classes on now and next, birthdays, level shout-outs, coming events and a message you set in Settings. First names and initials only. Locked like the kiosk |
| Phone alerts | Each staff member taps **Phone alerts** (sidebar, or More on a phone) to get a buzz for new Inbox replies, website class pass bookings, parent app messages, waitlist and re-enrolment answers, incidents and failed messages. Teachers get incidents only. iPhones need the hub on the Home Screen first. Sent by the `push` function every minute; its keys are made on first use and the private half never leaves the database |
| Daily email | Settings → Studio: a 7am summary for the owner (what needs you today, yesterday's numbers, today's classes, parties, events, low stock). Sent through GHL, so sending must be on. Preview and Send a test buttons |
| EFC attendance sync | Every 10 minutes, children checked in on EFC are marked present in the right hub class (tagged "Checked in on EFC"). Optional, in Settings → EFC: hub roll and kiosk check-ins are checked in on EFC too (booking the class there first if needed). Sync now button and last result shown |
| Check-in kiosk | A tablet screen: pick the class, tap your name. Not enrolled? It counts as a make-up or a pass visit. Locked: leaving needs the staff PIN set in Settings → Studio |

Parents sign at `/sign/?t=…` (no login; the link works once).

## How it is built
- `site/`: the whole app, plain HTML/CSS/JS, no build step. Served by Cloudflare Pages.
  - `site/config.js`: Supabase URL and the **publishable** key (safe to publish: every table is locked by RLS).
  - `site/db.js`: one small data layer over Supabase, or this browser's storage in demo mode.
  - `site/app.js`: the staff app. `site/sign/`: the parent signing page.
  - `site/demo/seed.json`: demo data, made by `python3 scripts/make_demo.py`.
- `supabase/migrations/`: the database (Supabase project "ADA HUB"). Already applied.
  - Only active staff can read or write anything. Owners/admins alone change staff, settings and message wording.
  - Parents reach exactly one form through `sign_get` / `sign_submit`, by its random token.
- `supabase/functions/observations/`: a child's observations, read from EFC when staff open their profile (never stored). The EFC key needs the role `observationsRead`
- `supabase/functions/efc/`: read-only bridge to EFC Aquila. The key is the Supabase secret `EFC_KEY`
  (Edge Functions → Secrets); it never appears in the site or this repo. Only staff can call it; only owners/admins can pull.
- Timed jobs (hold starts, back-soon texts, send-offs, exit surveys, pass check-ins, make-up reminders, status changes)
  run from whichever staff device has the hub open, every 5 minutes. Each message has a unique key, so it is
  only ever created once.

## Rules carried over from AMA OS
- One owner per message: until a flow is switched to **Send**, the hub only records what it would send.
- Wording is approved before anything goes to families; changing it clears the approval.
- No emoji in texts. Nothing is deleted that matters: holds and cancellations are withdrawn, classes turned off.
- No secrets in this repository.

## Set-up checklist
1. **Cloudflare Pages:** framework None, build command empty, output directory `site`.
2. **Supabase → Authentication → URL configuration:** set Site URL to the Hub address (`https://hub.ascendance-online.com`; also add `https://hub-4k3.pages.dev` to Redirect URLs)
   and add it to Redirect URLs, so the "email me a link" sign-in comes back to the hub.
3. Sign in with the owner email, then add staff in **Settings → Staff access** with their mobile, and send each a link to choose a PIN (or they sign in with their email).
4. Check **Settings → Membership plans**: only "1 class a week, $35" is known from the website; add the others.
5. Replace the starter skills in **Settings → Skills** with the studio's level pathway.
6. Read every message in **Automations**, approve the wording, and switch flows to Send one at a time.
   There is no SMS/email provider connected yet: "Send" puts messages in Messages → Ready to send,
   where staff open them on the studio phone or email and tap Mark sent.

7. **EFC:** add the `EFC_KEY` secret in Supabase, then Settings → EFC → Check connection, then Pull members.

## Not built yet
- Automatic SMS/email sending (connect a provider such as Twilio/Postmark through a Supabase edge function).
- Payments and billing (the hub records plans and dates; it does not charge cards).
- Birthday parties, uniform shop, demonstration (concert) planning, parent portal.

8. **GoHighLevel (optional).** Create a private integration in GHL with the scopes *View Contacts*, *Edit Contacts* and *Edit Conversation Messages*. In Supabase go to **Edge Functions → Secrets** and add `GHL_TOKEN`. Then in the hub go to **Settings → GHL**, check the location ID, click *Check connection*, then *Pull contacts from GHL*. New enquiries that aren't in the hub yet get a *Book pass* button. To send through GHL: staff can text a family from its page, any ready message can be sent with *Send through GHL*, and with *Send messages through GHL* switched on, approved flows set to Send go out by themselves between 8am and 8pm. Messages GHL refuses land in Messages → Failed with the reason.
9. **Inbox and family emails (GHL).** Once `GHL_TOKEN` works, a timer in Supabase (every 2 minutes) copies every GHL conversation into the **Inbox**: texts, emails, Facebook, Instagram and calls, with Open / Unread / Reply needed / Mine / Done boxes, team notes and replies sent through GHL (5-second undo, no emoji in texts). The same timer sends approved automatic messages (8am to 8pm, only with sending switched on) and works through **Family emails**: branded emails to chosen families, with a test send, scheduling, opens, clicks, unsubscribes (`/unsub/`) and resend to non-openers. Only the owner or an admin can send a family email.

   **Branded email template.** New family emails start from a ready-made Ascendance email (newsletter, holiday workshops, showcase, welcome, closure) or a blank one. Each has the logo, a purple header, optional photo, star highlights, a key dates table, a pink button, a gold notice box and the studio footer with socials. Anything still in `[check: …]` blocks sending. **Copy HTML for GHL** copies the finished email with `{{contact.first_name}}`, ready to paste into a GHL email's code editor. A ready-to-paste copy is also in `site/email/ascendance-template.html`, with a picture in `site/email/preview.png`.
10. **Install it.** The hub is an installable app (PWA). On a computer or Android phone, use *Install app* (bottom of the sidebar, or the card on My Day). On iPhone or iPad: Safari, Share, *Add to Home Screen*. It opens full screen, loads instantly, shows an offline notice without internet, offers updates when a new version is out, and shows unread Inbox conversations on the app icon where the device supports it. Bump `VERSION` in `site/sw.js` with each release.
