# Find friends from contacts (055, build 1.0.5)

How it works: "Find contacts" in People you may know asks for Contacts only on tap. The phone reads emails and phone numbers, normalizes them, and SHA-256 hashes each one. It sends only the hashes to `match_contacts`. The server compares them with hashes of confirmed emails and phones in `auth.users`. It keeps only who matched (`contact_matches`), never the hashes, and returns a count. Matches show as "In your contacts", ranked below "Invited you" and above "Follows you".

## Status (Dec 20)

054, 055 and 056 are applied. 057 switched matching off: no account can call `match_contacts` until there is an opt-out for being found by email or phone. To switch it back on, run `grant execute on function public.match_contacts(text[], boolean) to authenticated;`. The app hides the "Find contacts" row too (`CONTACT_MATCHING_ON = false` in `lib/findContacts.ts`). 1.0.5 still carries the contacts module and the permission text, so an app update can turn the row on later without a new store build. Until it's on, nothing is collected, so the privacy-label change can wait.

## Needs the owner's yes

1. **Apply `055_find_friends_from_contacts.sql`.** Apply it after 054, because it redefines `discover_people`. Until 055 is live, the button gets an error ("Couldn't check your contacts").
2. **Ship only in a store build (1.0.5).** `expo-contacts` is native and can't go out by OTA. The row hides itself on builds without the module, so an OTA of this code to build 20 is safe but shows nothing.
3. **App Store privacy label (App Store Connect → App Privacy).** Add the data type **Contacts**:
   - Used for: **App Functionality**.
   - Linked to the user: **Yes**. Apple doesn't treat hashing as anonymizing, and the matches are stored against your account.
   - Used for tracking: **No**.
   - The existing Email Address entry is unchanged. Other people's emails and numbers count as "Contacts", not "Email Address".
4. **Privacy policy and site page.** Add a line like this:
   - "If you tap Find contacts, Apex hashes the emails and phone numbers in your contacts on your phone and checks them against Apex accounts. We store only which Apex accounts matched, never your contacts. You can turn off Contacts access in Settings at any time."
5. **App Review notes.** Contacts are asked for only after the reviewer taps Find contacts (Social → People you may know). The demo account's contacts won't match anyone, so the result is "None of your contacts are on Apex yet".
6. **Usage string (`NSContactsUsageDescription`, in app.json):** "Apex checks your contacts' emails and phone numbers to find friends already on Apex. They're scrambled on your phone first, and Apex doesn't keep your contacts."

## Worth knowing

- **Emails matter most.** All 45 accounts have a confirmed email. 8 of them are Apple "Hide My Email" relay addresses, which never match a real email. No account has a phone number (0 of 45), so phone matches start only once phone sign-in exists.
- **Lookup limits.** These stop the RPC being used as a "whose number is this" lookup:
  - 2000 hashes per call.
  - 10000 per account per 24 hours.
  - Phone hashes can be reversed by brute force, so these limits are the real guard.
- **`forget_contacts()`** exists on the server but has no button yet. Add a button if you want people to remove matches without revoking access.
- **No opt-out yet.** Anyone who has your email in their contacts can see your Apex account in their suggestions. There is no "don't let people find me" setting.
- **Hitting the daily cap partway.** A second "Check again" on the same day with a very large address book can hit the 10k cap partway through. Because that run already cleared the old matches, some matches are lost until the next day.
- **Google Play.** If Android ships, add Contacts to the Data safety form.
- **Checks so far.**
  - 055 was run in PGlite (Postgres 17) against stub tables. It matched by email and by phone, skipped unconfirmed accounts and the person searching, and ranked a contact above a follower. It rejected a 2001-hash call, the daily cap, and signed-out calls.
  - The phone's hashes match Postgres's `sha256` output.
  - 055 has not been applied to the live project.
  - The row hasn't been seen on a phone yet: it is hidden on web, so check it in the phone pass.
- **Android.** `READ_CONTACTS` is added by the plugin. `WRITE_CONTACTS` is blocked in app.json.
