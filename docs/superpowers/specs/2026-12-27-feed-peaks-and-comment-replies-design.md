# Feed peaks, and likes and replies on comments

Owner asked Dec 27, 2026 for a feed that looks like Apex, and for comments you can like and answer. They picked "1. Between the buttons" after four rounds of mockups, and approved the comment design in round 1.

## Peaks
- Every feed post is a box: `cardStyle` (white, thin border, round corners). Hike and Switchback posts, on Home. A person's page keeps its plain rows: they already sit in a card.
- Two small neighboring peaks stand on the box's bottom edge, in the empty space between comment and save (or Play). Same shape as the welcome screen, flat and pale. 29 and 21 points tall.
- They never touch a button. If long counts or a narrow phone leave too little room, the box has no peaks.
- Not on the full post page or the setup example: those aren't feed boxes.

## Comments
- Each comment has a heart with a count, and Reply. Replies sit indented under the comment they answer, one level deep.
- Works on hikes and Switchback posts. Likes and replies show at once; on hikes they wait for signal like other writes.
- Deleting a comment deletes its replies. Replies to someone hidden by a block are hidden too.
- The bell says "replied" and "liked your comment" for hikes. Switchback comments have never reached the bell, and still don't.

## Approaches
- Peaks: layered ridges, topo line, mountains cut from the photo, bigger peaks behind the post, peaks only on some posts, once at the top. The owner chose small ones between the buttons.
- Replies: endless nesting reads badly on a phone; one level is what Instagram does. Chosen.
- Older apps: new bell functions for the new app, so older ones never show a dot they can't explain.

## Constraints
- Migration 070 goes live before the app update, each with the owner's yes. 066 to 069 belong to Clubs and aren't needed.
