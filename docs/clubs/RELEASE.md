# Going live

Nothing below has been done. Each step needs the owner's yes.

## Before

- [ ] Try one real export from each provider: [IMPORTS.md](IMPORTS.md).
- [ ] Put the app on a phone and walk through the list at the end of this page.
- [ ] Read the new Privacy, Terms and Support pages. Terms moves to version 2026-12-31, so **everyone is asked to agree again**, in the app too.
- [ ] Merge with `feat/free-flyovers` (072) and `feat/trail-photos` (073) in number order.

## 1. Database, in this order

069 (website step counts), 074, 075, 076, 077, 078. Skip 066 to 068: 074 refuses to run if 067 is there. Each can be run twice safely.

Run them on a copy first. 075 changes one thing for people already using Apex: a group's favorite trail now needs three members besides you to have ranked it, where it needed two people in all. That's already the rule for the group's Top trails. Everything else is new and off.

Check after: `select public.clubs_enabled();` says `false`.

## 2. Supabase sign-in settings

- [ ] Redirect addresses include `https://hikeapex.com/auth/callback`.
- [ ] The sign-in email shows the code (`{{ .Token }}`) as well as the link, in both the "Magic link" and "Confirm signup" templates.
- [ ] Sending limits on the email provider suit a club meeting, where many people sign in at once.
- [ ] Google: nothing new beyond the redirect address. Try it once.
- [ ] Apple on the web needs a Services ID with `hikeapex.com`, and a key that's renewed. Until then leave `NEXT_PUBLIC_APPLE_SIGN_IN` unset and the button stays hidden. Someone who hid their email with Apple would make a second, empty account by typing another address. So **do this before inviting anyone who uses Apple in the app**, and register the sending address for Apple's private relay.

## 3. Website (Vercel)

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Already there |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Already there. The public key, never the service key |
| `CLUBS_ENABLED` | `1` to show clubs. Anything else hides them |
| `NEXT_PUBLIC_APPLE_SIGN_IN` | `1` once Apple is set up |

Deploy with `CLUBS_ENABLED` unset first and check the rest of the site.

## 4. Turn it on

```sql
update apex_private.features set enabled = true, changed_at = now() where name = 'clubs';
```

Then set `CLUBS_ENABLED=1` and deploy. Start with one club whose leaders asked for it.

## 5. App

JavaScript only, so it can go out as an update to 1.0.5. Do it after the database: until the switch is on, the Clubs tab stays hidden. The ranking filters on friends and groups need 075.

**Clear the bundler's cache when publishing** (add `--clear` to the `expo export` step). It keeps the server address it last saw, so an export made for a test can end up in the next one. It happened here with a test address. Those entries were removed, and the demo now has a cache of its own.

## Turning it off

```sql
update apex_private.features set enabled = false, changed_at = now() where name = 'clubs';
```

This takes effect at once for the website and the app. Nothing is deleted. Unsetting `CLUBS_ENABLED` hides only the website's pages and needs a deploy.

While the database switch is off, calling the functions directly still lets people do what's theirs: withdraw a request, leave, take back an answer, delete imports, save their own search defaults and download their data. No club's pages, routes, outings or people are returned. The ranking filters aren't part of the switch and keep working.

**Going back:** turn it off, roll the website back in Vercel, and republish the last app update. Leave the tables. To undo 075's group change, run `group_summary` from 012 again. Don't drop tables: people's imports and answers are in them.

## Links that open the app

"Open in Apex" uses `apex://clubs/...`, which needs nothing new. An ordinary `https://hikeapex.com/clubs/...` link opens the website, by design for now. To make it open the app:

1. Add `"associatedDomains": ["applinks:hikeapex.com"]` under `ios` in `app.json`, and turn on Associated Domains for `com.apex.trails` at Apple.
2. Serve `https://hikeapex.com/.well-known/apple-app-site-association` as JSON, with the team ID and the paths `/clubs/*`. Leave out `/clubs/join`, `/clubs/new` and `/auth/*`, which only the website handles.
3. Make a new build. An update can't add this.

Links never carry a session. Each side asks people to sign in and keeps their place.

## On a phone

- [ ] Social shows Clubs; Friends, Groups and Leaderboard work as before.
- [ ] Open `apex://clubs/<club>` with Apex closed, then open, then signed out.
- [ ] Answer an outing, edit it, take it back. Close one as the leader.
- [ ] Turn on airplane mode with a club open, and come back to the app: it comes down and says why.
- [ ] Get removed while it's open, come back: nothing to see.
- [ ] Sign out and in as someone else: none of the first person's clubs.
- [ ] Largest text size, VoiceOver and dark mode on the club home, an answer and the filters.
- [ ] Rank a hike, open "#2 of 14 moderate hikes" on the last step, then Done still saves.
- [ ] In My hikes, rank an import whose trail you picked: one hike, in the right place, nothing on the feed. Doing it again isn't offered.
- [ ] Record a hike with no signal: it still uploads later.
