import type { Metadata } from "next";

import { LegalPage, Section } from "@/components/landing/legal";
import { SUPPORT_EMAIL } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Terms · Apex",
  description: "The rules for using Apex and sharing hikes with friends and clubs.",
};

export default function TermsPage() {
  return (
    <LegalPage
      intro="By creating an account in Apex you agree to these terms. They’re short: share your hikes, be decent to other hikers, and stay safe outside."
      title="Terms of Use"
      updated="December 31, 2026"
    >
      <Section title="What you can’t post">
        <p>Apex has zero tolerance for objectionable content or abusive users. Don’t post or send:</p>
        <ul>
          <li>Hateful, harassing, threatening or bullying content.</li>
          <li>Sexual content, or anything that involves minors inappropriately.</li>
          <li>Violent or graphic content, or content that encourages self-harm.</li>
          <li>Spam, scams, or impersonation of another person.</li>
          <li>Other people’s private information, or photos you don’t have the right to share.</li>
        </ul>
        <p>This covers everything you write or upload, including a club’s name, description and pictures.</p>
      </Section>

      <Section title="Reports and blocks">
        <p>
          You can report any post, comment or account, and block anyone, from the app. We review reports
          within 24 hours. Content that breaks these rules is removed, and the people who post it can lose
          their account. To report a club, email{" "}
          <a className="link-draw font-medium" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </Section>

      <Section title="Your content">
        <p>
          Your hikes, photos and notes are yours. You give Apex permission to store them and show them to the
          people you choose (see the <a className="link-draw font-medium" href="/privacy">Privacy Policy</a>).
          Delete them, or your whole account, at any time.
        </p>
      </Section>

      <Section title="Hikes from other apps">
        <p>
          Import only hikes you did yourself, from files you’re allowed to use. Some exports include tracks
          other people shared with you: leave those out. You’re responsible for following the other app’s
          terms. Apex isn’t connected to or endorsed by the apps it names on the import page.
        </p>
      </Section>

      <Section title="Clubs">
        <ul>
          <li>
            Clubs on Apex are run by their leaders, not by Apex. We don’t organize, check or supervise club
            hikes, and joining a club here doesn’t make you a member of any organization outside Apex.
          </li>
          <li>
            Make a club for a real organization, or use its name or logo, only if you have its permission.
          </li>
          <li>
            If you help run a club, say only what you know about a route or outing, invite only people who&rsquo;d
            expect it, and use what you see about members only to run the club.
          </li>
          <li>
            The club&rsquo;s own sign-up, waiver, calendar and safety rules still apply. Apex doesn&rsquo;t sign
            you up for an outing, and an answer here isn&rsquo;t an attendance record.
          </li>
          <li>
            Leaders can turn down or remove members. We can remove a club, or anything in it, that breaks these
            terms.
          </li>
        </ul>
      </Section>

      <Section title="Leaderboards and verification">
        <p>
          Weekly, group, school and company boards count recorded hikes only, with limits on what one hike can
          add. Hikes you import or say you did with a club never count on them. Don’t fake recordings or files, say you were on a hike
          you weren’t, or use someone else’s school or work email. We may remove anyone who does.
        </p>
      </Section>

      <Section title="Safety outside">
        <p>
          Trail data, difficulty ratings, weather and routes are guides, not guarantees. Conditions change.
          You’re responsible for your own safety: check conditions, carry what you need, and turn back when
          it’s right to. That includes hikes with a club. Apex isn’t an emergency service.
        </p>
      </Section>

      <Section title="The service">
        <p>
          Apex is provided as is. We work to keep it running and your data safe, but can’t promise it will
          always be available or free of errors. We may change these terms; if a change matters, we’ll ask
          you to agree again in the app or on the website.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about these terms? Email{" "}
          <a className="link-draw font-medium" href={`mailto:${SUPPORT_EMAIL}`}>
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </Section>
    </LegalPage>
  );
}
