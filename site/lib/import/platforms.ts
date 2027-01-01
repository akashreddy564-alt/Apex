export type PlatformId = "alltrails" | "garmin" | "gaia" | "hiiker" | "strava" | "apple" | "other";

/** How to get your own files out of each app. What was checked, and where: docs/clubs/IMPORTS.md. */
export const PLATFORMS: { id: PlatformId; name: string; short: string; steps: string[]; note?: string; help?: string }[] = [
  {
    id: "alltrails",
    name: "AllTrails",
    short: "One hike at a time",
    steps: ["Sign in at alltrails.com on a computer.", "Open one of your recorded hikes.", "Open the menu with three dots and download it as GPX.", "Do the same for each hike you want, then choose all the files here at once."],
    note: "AllTrails has no button to download every hike together. A route you only planned starts unticked, and never counts as a hike.",
  },
  {
    id: "garmin",
    name: "Garmin",
    short: "One hike at a time",
    steps: ["Sign in at connect.garmin.com on a computer.", "Open an activity, then the gear menu.", "Choose Export to GPX.", "Choose all the files here at once."],
    note: "Garmin’s download of your whole account uses FIT files, which Apex can’t read yet.",
  },
  {
    id: "gaia",
    name: "Gaia GPS",
    short: "Everything in one file",
    steps: ["Sign in at gaiagps.com on a computer.", "Open your saved items and select your tracks.", "Export them as GPX.", "Choose that file here."],
    note: "If other people shared tracks with you, they may be in the file too. Untick any that aren’t yours before you import.",
    help: "https://help.gaiagps.com/hc/en-us/articles/115003524687-Export-Data-as-GPX-KML-or-GeoJSON-from-gaiagps-com",
  },
  {
    id: "strava",
    name: "Strava",
    short: "Everything in one ZIP",
    steps: ["On strava.com, open Settings, then My Account.", "Under Download or Delete Your Account, choose Get Started, then Request Your Archive. This doesn’t delete anything.", "Strava emails you a ZIP. It can take a few hours.", "Choose the whole ZIP here. You don’t need to unpack it."],
    note: "Hikes from some watches are FIT files inside the ZIP. Apex can’t read those yet and tells you how many there were. Runs and rides start unticked.",
    help: "https://support.strava.com/hc/en-us/articles/216918437-Exporting-your-Data-and-Bulk-Export",
  },
  {
    id: "hiiker",
    name: "HiiKER",
    short: "GPX files",
    steps: ["Open a hike you recorded in HiiKER.", "Tap More, then Export GPX.", "Choose the files here."],
    help: "https://support.hiiker.app/article/download-trail-gpx-files/",
  },
  {
    id: "other",
    name: "Another app or watch",
    short: "GPX or TCX files",
    steps: ["Most hiking apps and watches can export a recorded hike as GPX or TCX. Look for Export or Share on the hike.", "Choose the files here, or a ZIP of them."],
  },
];
