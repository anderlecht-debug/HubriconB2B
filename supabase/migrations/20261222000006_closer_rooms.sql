-- Each closer's own Google Meet link (lib/closers.js roomOf), so two demos at the same hour are never in one room. The
-- owner is sent hubricon.com/join/<their demo>, which opens the room of whoever runs it when it is pressed.
-- meet_link: null until the closer adds one; their demos then use the link kept on the demo, as before.
-- Nothing that is there now changes.

alter table public.closers add column if not exists meet_link text;
