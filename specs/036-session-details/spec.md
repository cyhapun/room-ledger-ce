# 036 Recognize active sessions

As the account owner I want to recognize my current session and review other
active sessions before signing them out, from either a phone or a computer.

## Acceptance criteria

1. List only the signed-in user's unexpired sessions. Mark the current one
   first. Preserve two-factor settings, logout and revocation.
2. Identify platform and browser with friendly Vietnamese labels. Never infer
   a specific Mac model or expose raw agent strings, tokens or addresses.
3. Show the latest approximate city and country available from Vercel. Explain
   IP and VPN limitations. Show an unavailable state without trusted metadata.
4. Show login time and recent activity in Vietnam time, with minute precision.
   A hidden tab or an idle timer must not generate activity. Never extend expiry.
5. Avoid GPS, third-party location requests, new dependencies and paid services.
   Do not back up session details. Support existing sessions and restores.

## Clarifications

A session represents a browser login, not a physical device. Activity is
sampled when the app becomes visible and on interaction, at most once per
minute per session. Only the latest location is retained on the session.
An earlier login without a sample has unknown activity until it returns.
