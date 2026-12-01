# Peak Line

Peak Line is Apex's daily game. One ridgeline a day, the same one on every phone, seeded from the local date. It replaces Summit (the photo-guess) and the Switchback and Pace prototypes.

You set six bars that form the ridge. Each reading comes back higher, lower, or right on that bar: it lifts, it drops, or it locks with a sage mark and a small flag. The hidden line is a single summit. The score is how many readings it took. A miss of a day breaks the streak. An in-progress sketch is kept on the phone.

When the ridge is right, the face fills in, the flag plants on the high point, snow falls, and a light sweeps the face. Reduce Motion fades the flag and the fill into place and skips the snow and the sweep. Haptics fire once per bar on a native phone and stay quiet on the web.

Today's average comes from everyone who finished. The phone shows your readings, the average, how you sit in the field, and a small histogram. Signed out, or with no server, that crowd is a deterministic mock for the date, so the card still has a number. Signed in, `peakline_submit` stores your first score and `peakline_day` returns the aggregate. Migration `036_peakline.sql` has to be applied before live averages replace the mock.

The share card is a mountain, Peak Line's number, one peak mark per reading, and the streak. The image goes out through the system share sheet. A browser copies the same words.

Home carries one card: a small moving silhouette, the day's number, the streak, and how many hikers have played. After you finish, it shows your score against the average.
