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
      updated="December 31, 2026"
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
            <b>Hikes you import on the website:</b> your files are read in your browser and are never
            uploaded. For each hike you choose, we keep its name, day, distance and climb, which app you told
            us it came from, the trail if you picked one, and a code that stops the same hike being added
            twice. We don&rsquo;t get the route, the times of day, or any hike you left out.
          </li>
          <li>
            <b>Clubs:</b> the clubs you&rsquo;re in or asked to join, your role and the dates, the outings you
            answered about and what you said, notes to leaders, and the routes and searches you saved. If you
            help run a club: its routes, outings, notes and shortlists, the invites you made, and a short
            record of who changed what.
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
            <b>Hikes you import</b> are private to you. They don&rsquo;t post to anyone&rsquo;s feed, and never
            count on any board or in any club&rsquo;s totals. If you choose to rank one in the app, it becomes
            one of your logged hikes, and your followers can see it in your rankings.
          </li>
          <li>
            <b>Combined numbers:</b> your hikes and your rankings count toward totals and averages, such as how
            many hikers have done a trail. These don&rsquo;t show names. Hikes you import aren&rsquo;t in them unless you rank them.
          </li>
          <li>Blocking someone hides your hikes and rankings from each other.</li>
        </ul>
      </Section>

      <Section title="Clubs">
        <p>Clubs are private. There&rsquo;s no public page for one and no list of them.</p>
        <ul>
          <li>
            <b>Invite links</b> only let you ask. Before someone in the club says yes, the link doesn&rsquo;t
            show you which club it is, and you can take the request back.
          </li>
          <li>
            <b>The owner and admins</b> see who is in the club or asked to join: name, username, role and
            dates. Other members don&rsquo;t see a list of members.
          </li>
          <li>
            <b>Your answers about an outing</b> never show with your name. Members see totals, added up once a
            week, and only when at least five people answered. Small numbers can still let someone who knows
            the group guess. If you change your mind or leave, the totals you were part of are hidden until
            they&rsquo;re next added up.
          </li>
          <li>
            <b>A note to the leader</b> goes, with your name, to the person who led that outing and nobody else
            in the club. If they report it to us, we read it.
          </li>
          <li>
            <b>Your own hikes, rankings and imports</b> aren&rsquo;t shown to a club. When you look for a
            route, Apex can tell you that it&rsquo;s already in your log, or how many people you follow rank it
            high. Only you see that.
          </li>
          <li>
            <b>Searching near a place:</b> the town or ZIP you type is used for that search and isn&rsquo;t
            saved. The website never asks for your location.
          </li>
          <li>
            <b>Official signup</b> opens the club&rsquo;s own website. What you enter there is between you and
            the club.
          </li>
          <li>
            <b>If you leave or are removed,</b> you lose sight of the club at once. Your answers stop counting
            but stay yours to see, download or take back on the website. If you were removed, we keep a note of that, so asking again needs an admin to allow
            it.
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
          <li>Download your hikes as GPX and CSV from Settings &rarr; Delete account in the app, before or without deleting. Download your clubs, answers and imports from Settings on the website.</li>
          <li>Delete one imported hike, or all of them, from My hikes on the website.</li>
          <li>Take back an answer about a club outing, or leave a club, whenever you like.</li>
          <li>
            Delete your account from Settings &rarr; Delete account in the app, or from Settings on the
            website. If you signed up with Apple, use the app. Your profile, hikes, imports, photos, rankings,
            posts, comments, club answers and memberships are removed from our servers. A trail you added
            stays if someone else has hiked or ranked it, and passes to them. A club you own closes for
            everyone, so hand it over first if it should go on. Routes and outings you added to a club stay
            with it, without your name.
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
