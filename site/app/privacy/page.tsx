import type { Metadata } from "next";

import { LegalPage, Section } from "@/components/landing/legal";
import { SUPPORT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Privacy Policy · Apex",
  description: "What Apex keeps, who sees it, and how to delete it.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      intro="Apex records your hikes so you can rank them and share them with friends and clubs. This page says what we keep, who can see it, and how to take it back."
      title="Privacy Policy"
      updated="December 26, 2026"
    >
      <Section title="What Apex keeps">
        <ul>
          <li>
            <b>Your account:</b> your email address (to sign in), and the name, username and profile photo
            you pick.
          </li>
          <li>
            <b>Signing in with Google or Apple:</b> they send us your name, email address and, from Google,
            your profile photo, only to set up and sign in to your account. We don&rsquo;t get your password
            or anything else in your Google or Apple account.
          </li>
          <li>
            <b>Your hikes:</b> the route, distance, climb and time of hikes you record, plus the notes,
            photos, gear, trail conditions and hiking companions you add, and how you rank them. Photos are
            saved without the location hidden inside the file.
          </li>
          <li>
            <b>Hikes you import on the website:</b> your files are read on your own device and are never
            uploaded. To find the trails, the website sends our server a simplified line of every hike in
            them, including ones you then leave out. We don’t save those lines. For each hike you do import,
            we keep its name, distance, climb and moving time, when it started and ended if the file says,
            which app you told us it came from, a simplified line of the route (160 points at most), and a
            code that stops the same hike being added twice.
          </li>
          <li>
            <b>Clubs:</b> the clubs you’re in or asked to join, when you joined and by which invite link, any
            note you wrote to the leaders, what you chose to share, and the club hikes you said you were on.
            If you run a club: its name, description, area, website and pictures, and the club hikes you add.
          </li>
          <li>
            <b>Social activity:</b> who you follow, friends, invites, groups and challenges you join, likes,
            comments, reports and blocks.
          </li>
          <li>
            <b>Switchback times:</b> how long each daily puzzle took you, used for that day’s average. The
            average never shows names, but on a day with very few players someone could work out a time from
            it. Your name appears with your time only if you share it.
          </li>
          <li>
            <b>First steps in the app:</b> on a new install, which of five steps you reach: opening Apex,
            finishing setup, starting a log, saving a hike and ranking it. We use it to see where people get
            stuck. Each step is kept once, with the day and a random number made on your phone, never with
            your name, account, hikes or location.
          </li>
          <li>
            <b>Steps on the website:</b> how many times a day people open a club link, start signing in, make
            an account, join or ask to join, start, finish or fail an import, and come back a week or a month
            later. We keep one number per step, day and kind of page. It never includes who you are, which
            club it was, your hikes, or anything that tells one visitor from another.
          </li>
          <li>
            <b>The Georgia ranking on the website:</b> the hikes you put in order, the day, and which kind of
            link brought you, under a random code made in your browser. No name, email or location. If
            you bring the list into the app, we note which account did. To stop cheating, we count new lists by a scrambled form of your internet address, kept apart from them.
          </li>
          <li>
            <b>School or work:</b> if you verify a school or work email, we keep only the part after the @
            (for example uw.edu) and when you verified. We never store the full address.
          </li>
        </ul>
        <p>
          Your birth year, asked once to check you’re old enough, stays on your phone. On the website it’s
          checked in your browser and never sent to us. Without an account, your hikes stay on your phone
          too. Apex has no ads, sells nothing about you, and uses no
          third-party tracking or advertising SDKs.
        </p>
      </Section>

      <Section title="Location">
        <p>If you allow it, Apex uses your location for two things:</p>
        <ul>
          <li>
            <b>Recording a hike:</b> to draw your route and measure your climb, including with the screen
            off, until you end the hike. On a trail you picked, also to show where you are on the map and warn
            you when you leave the trail. You can turn that off in Settings.
          </li>
          <li>
            <b>Finding trails near you:</b> while the app is open, to show nearby trails and put closer ones
            first when you search. For this, your location is sent to our server, with or without an
            account. It isn’t saved to your account.
          </li>
        </ul>
        <p>
          Apex doesn’t use your location in the background unless you’re recording. You can say no and still
          log hikes by hand, and change location access in iOS Settings at any time. The website never asks
          for your location.
        </p>
      </Section>

      <Section title="Who sees what">
        <ul>
          <li>
            <b>People who follow you</b> see the hikes you post, with their routes, photos, notes and other
            details, and your rankings, climb totals and any Switchback times you share. Anyone with an
            account can follow you without asking first. Hiding a hike from the feed takes its post down.
          </li>
          <li>
            <b>Friends</b> (people you’re connected with through an invite or an accepted friend request)
            also see your verified school or company and your place in monthly challenges.
          </li>
          <li>
            <b>Routes:</b> posts leave out the first and last 300 m of a recorded route, so where you parked
            or live isn’t shown. The exception is a new trail you add from a recording: friends can see that
            trail’s full line, including where it starts.
          </li>
          <li>
            <b>Group and school or company members</b> see your name, your climb, distance and hike totals,
            and your place on the board. They don’t see your hikes, routes or photos unless they also follow
            you or are your friend.
          </li>
          <li>
            <b>Anyone signed in</b> can find you by username and see your name, profile photo, and who you
            follow and who follows you. Profile photos can be opened by anyone who has the link.
          </li>
          <li>
            <b>Hikes you import</b> are private. They don’t post to anyone’s feed or count on weekly, group,
            school or company boards. A club counts them only if you say so.
          </li>
          <li>
            <b>Combined numbers:</b> your hikes, imported ones too, and your rankings count toward totals and averages, such as how
            many hikers have done a trail. These don’t show names.
          </li>
          <li>Blocking someone hides your hikes and rankings from each other.</li>
        </ul>
      </Section>

      <Section title="Clubs">
        <p>
          When you join a club, you choose what it gets: your hikes with your name, your hikes without it, or
          nothing. You choose for each club, and can change it any time in Settings on the website.
        </p>
        <ul>
          <li>
            <b>A club never gets</b> your routes, where you started, the time of day you were out, your photos
            or notes, or the name of a trail only you have. Hikes from before you joined, and imported ones,
            count only if you say so.
          </li>
          <li>
            <b>Whatever you choose,</b> other members can see you’re in the club: your name, username, photo
            and when you joined.
          </li>
          <li>
            <b>With your name:</b> members see your totals and place on the club’s board, and for each recent
            hike on a trail Apex lists, the trail, day, distance and climb. Your rankings count toward the
            club’s favorite trails, which never show names.
          </li>
          <li>
            <b>Without your name:</b> your distance and climb join the club’s totals, only in months when at
            least three people sharing this way recorded or imported a hike. Your trails aren’t shown. People
            who know you may still guess.
          </li>
          <li>
            <b>Never live:</b> a hike shows up in a club the next day at the earliest. You can make that 3 or
            7 days.
          </li>
          <li>
            <b>Club hikes:</b> a leader can add a hike the club did. When you say you were there, members see
            your name on it right away if you share your name. Otherwise you’re only part of how many came.
            Anyone with the hike’s link sees the club’s name and the hike’s name, day, trail, distance and
            climb, but not who came.
          </li>
          <li>
            <b>Visitors to a public club</b>, with or without an account, see its name, description, area,
            website, pictures and number of members. They also see rounded totals once at least five people who
            share their name make them up, and trails that at least three people hiked. They never see
            members’ names or single hikes. A private club’s page shows visitors only its name and area.
          </li>
          <li>
            <b>Invite links:</b> anyone with a club’s invite link sees its name, description, area, pictures
            and number of members, even if the club is private. Club pictures can be opened by anyone who has
            the picture’s own link.
          </li>
          <li>
            <b>Leaders</b> also see who asked to join, with their name and note, and how many people each
            invite link brought. They see every member, including someone who blocked them.
          </li>
          <li>
            <b>If you leave,</b> your hikes leave the club’s totals at once. Club hikes you said you were on
            stay in your own list until you take them back in My hikes. If a leader removes you, we keep a note of that so
            you can’t rejoin that club.
          </li>
        </ul>
      </Section>

      <Section title="What the website keeps in your browser">
        <p>
          Your sign-in, whether you use miles or kilometers, whether sound is on, and your Georgia ranking if
          you made one. For the step counts above, it also keeps which steps it counted today and the day you
          first joined a club here. Those two stay in your browser and are never sent. There are no
          advertising or tracking cookies. Clearing your browser’s data for this site removes all of it.
        </p>
      </Section>

      <Section title="Services we use">
        <p>Apex relies on a few providers to run the app:</p>
        <ul>
          <li>Supabase: account sign-in, database, and photo and picture storage.</li>
          <li>Apple and Google: sign-in, if you choose to use them.</li>
          <li>Resend: sending sign-in and verification emails.</li>
          <li>Fontshare: the lettering on this website. Loading it shows Fontshare your internet address, as with any website you open.</li>
          <li>
            Mapbox: maps, the 3D flyover and place search. When you search for a place, Apex sends Mapbox
            what you type and a point so nearby places come first: in trail search, your rough area, to
            about a kilometer, if you’ve allowed location; when you name where a hike was, that hike’s
            starting point. A map of search results loads the map for the area it shows. To draw a map of a
            route, Apex sends Mapbox the route’s line, without your name. For your own hikes, that’s the full
            route. The live map while you follow a trail loads the map for the area around you.
          </li>
          <li>
            U.S. Geological Survey: maps that work with no signal. Your phone downloads the map around a trail
            when you save it, or when you start hiking it. That shows them which area’s map was asked for, not who
            you are or where your phone is.
          </li>
          <li>
            Open-Meteo: weather. Apex sends the rough area of a trail or of your last hike, to about a
            kilometer, never your phone’s location.
          </li>
          <li>
            National Weather Service: weather alerts in the US. When you open a trail, Apex asks for alerts at
            its trailhead and highest point, never your phone’s location.
          </li>
          <li>Google Fonts and jsDelivr: files the 3D flyover needs.</li>
          <li>Expo: delivering app updates.</li>
          <li>Vercel: hosting this website.</li>
        </ul>
        <p>
          As with any app or website, the services your phone or browser connects to see its internet (IP)
          address.
        </p>
      </Section>

      <Section title="Your choices">
        <ul>
          <li>Download your hikes as GPX and CSV from Settings → Delete account, before or without deleting. Hikes you imported on the website aren’t in it yet, so keep your original files.</li>
          <li>Take back an import on the website’s Import page. Its hikes are deleted.</li>
          <li>Keep any single hike out of every club from My hikes on the website, or leave a club in Settings.</li>
          <li>
            Delete your account from Settings → Delete account in the app, or from Settings on the website. If
            you signed up with Apple, use the app. Your profile, hikes, imports, photos, rankings, posts,
            comments and memberships are removed from our servers. A trail you added stays if someone else has
            hiked or ranked it, and passes to them. A club you own passes to another member, or is deleted if
            you’re the only one. Club hikes you added stay with the club, without your name.
          </li>
          <li>Leave a group or a school or company board whenever you like.</li>
        </ul>
      </Section>

      <Section title="Children">
        <p>Apex isn’t meant for children under 13, and we don’t knowingly collect their data.</p>
      </Section>

      <Section title="Changes">
        <p>
          If this policy changes in a way that matters, we’ll update the date above and tell you in
          the app or on the website.
          Questions? Email{" "}
          <a className="link-draw font-medium" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>{" "}
          or see the <a className="link-draw font-medium" href="/support">support page</a>.
        </p>
      </Section>
    </LegalPage>
  );
}
