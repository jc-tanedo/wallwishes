# Verify Kiosk PINs on the server and authenticate organizer streams with a cookie

Verify Kiosk Lock PINs on the server so public Session responses can disclose only whether a PIN is configured. PIN unlock requires connectivity, while the Kiosk can still queue Pledges offline. A per-Session HttpOnly cookie signed with the Organizer Key hash lets native EventSource authenticate without putting the key in a URL and expires when the key rotates.
